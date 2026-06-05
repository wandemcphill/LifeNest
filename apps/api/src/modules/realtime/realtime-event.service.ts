import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import Redis from 'ioredis';
import { randomUUID } from 'crypto';

export interface RealtimeEnvelope {
  readonly id: string;
  readonly sequence: number;
  readonly domain: string;
  readonly event: string;
  readonly payload: Record<string, unknown>;
  readonly scopes: readonly string[];
  readonly userIds: readonly string[];
  readonly roomId?: string;
  readonly aggregateType?: string;
  readonly aggregateId?: string;
  readonly idempotencyKey?: string;
  readonly correlationId?: string;
  readonly causationId?: string;
  readonly occurredAt: string;
  readonly nodeId: string;
}

export interface RealtimePublishInput {
  readonly domain: string;
  readonly event: string;
  readonly payload?: Record<string, unknown>;
  readonly userIds?: readonly string[];
  readonly roomId?: string;
  readonly aggregateType?: string;
  readonly aggregateId?: string;
  readonly idempotencyKey?: string;
  readonly correlationId?: string;
  readonly causationId?: string;
  readonly occurredAt?: string;
}

export interface RealtimeRecoveryQuery {
  readonly userId?: string;
  readonly roomIds?: readonly string[];
  readonly domains?: readonly string[];
  readonly sinceSequence?: number;
  readonly lastEventId?: string;
  readonly limit?: number;
}

export interface RealtimeRecoveryResult {
  readonly recoveredAt: string;
  readonly lastSequence: number;
  readonly events: readonly RealtimeEnvelope[];
  readonly authoritativeRefresh: readonly RealtimeRefreshTarget[];
}

export interface RealtimeRefreshTarget {
  readonly domain: string;
  readonly path: string;
  readonly reason: string;
}

type RealtimeListener = (event: RealtimeEnvelope) => void;

const REALTIME_REDIS_CHANNEL = 'lifenest:realtime:events';

@Injectable()
export class RealtimeEventService implements OnModuleInit, OnModuleDestroy {
  private readonly maxEventsPerScope = positiveInteger(
    process.env.REALTIME_SCOPE_EVENT_LIMIT,
    500,
  );
  private readonly nodeId =
    process.env.RENDER_INSTANCE_ID ||
    process.env.WEB_CONCURRENCY_INSTANCE ||
    process.env.HOSTNAME ||
    `node-${randomUUID()}`;
  private readonly listeners = new Set<RealtimeListener>();
  private readonly eventsById = new Map<string, RealtimeEnvelope>();
  private readonly eventIdByIdempotencyKey = new Map<string, string>();
  private readonly scopeEvents = new Map<string, RealtimeEnvelope[]>();
  private readonly ackByUser = new Map<string, number>();
  private sequence = 0;
  private publisher?: Redis;
  private subscriber?: Redis;

  onModuleInit(): void {
    const redisUrl = `${process.env.REDIS_URL || ''}`.trim();
    if (!redisUrl) {
      return;
    }

    try {
      this.publisher = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
      });
      this.subscriber = new Redis(redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 2,
      });
      void this.publisher.connect().catch(() => undefined);
      void this.subscriber.connect().then(() =>
        this.subscriber?.subscribe(REALTIME_REDIS_CHANNEL).catch(() => undefined),
      ).catch(() => undefined);
      this.subscriber.on('message', (_channel, raw) => this.handleRedisEvent(raw));
    } catch {
      this.publisher = undefined;
      this.subscriber = undefined;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([
      this.publisher?.quit().catch(() => undefined),
      this.subscriber?.quit().catch(() => undefined),
    ]);
    this.publisher = undefined;
    this.subscriber = undefined;
  }

  subscribe(listener: RealtimeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  publish(input: RealtimePublishInput): RealtimeEnvelope {
    const idempotencyKey = optionalString(input.idempotencyKey);
    if (idempotencyKey) {
      const existingId = this.eventIdByIdempotencyKey.get(idempotencyKey);
      const existing = existingId ? this.eventsById.get(existingId) : undefined;
      if (existing) {
        return existing;
      }
    }

    const payload = jsonObject(input.payload);
    const userIds = uniqueStrings([
      ...(input.userIds || []),
      ...userIdsFromPayload(payload),
    ]);
    const roomId = optionalString(input.roomId) || roomIdFromPayload(payload);
    const domain = normalizeToken(input.domain, 'system');
    const event = normalizeEvent(input.event, `${domain}:updated`);
    const scopes = scopesFor({
      domain,
      userIds,
      roomId,
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
    });
    const envelope: RealtimeEnvelope = Object.freeze({
      id: `rt-${Date.now()}-${++this.sequence}`,
      sequence: this.sequence,
      domain,
      event,
      payload,
      scopes,
      userIds,
      roomId,
      aggregateType: optionalString(input.aggregateType),
      aggregateId: optionalString(input.aggregateId),
      idempotencyKey,
      correlationId: optionalString(input.correlationId),
      causationId: optionalString(input.causationId),
      occurredAt: input.occurredAt || new Date().toISOString(),
      nodeId: this.nodeId,
    });

    this.remember(envelope);
    this.notify(envelope);
    void this.publishRedis(envelope).catch(() => undefined);
    return envelope;
  }

  publishOutboxEvent(event: any): RealtimeEnvelope | undefined {
    const eventType = optionalString(event?.eventType);
    if (!eventType) {
      return undefined;
    }

    const payload = jsonObject(recordFromJson(event?.payload));
    const [domainPart] = eventType.split('.');
    const domain = domainFromOutboxDomain(domainPart);
    if (!domain) {
      return undefined;
    }

    return this.publish({
      domain,
      event: eventType,
      payload: {
        ...payload,
        outboxEventId: event?.id,
        aggregateType: event?.aggregateType,
        aggregateId: event?.aggregateId,
      },
      aggregateType: optionalString(event?.aggregateType) || domain,
      aggregateId: optionalString(event?.aggregateId),
      idempotencyKey: optionalString(event?.idempotencyKey) || optionalString(event?.id),
      correlationId:
        optionalString(payload.correlationId) ||
        optionalString((payload.lineage as any)?.correlationId) ||
        optionalString(event?.id),
      causationId:
        optionalString(payload.causationId) ||
        optionalString((payload.lineage as any)?.causationId),
      occurredAt:
        optionalString(payload.emittedAt) ||
        optionalString(event?.createdAt) ||
        optionalString(event?.availableAt),
    });
  }

  recover(query: RealtimeRecoveryQuery = {}): RealtimeRecoveryResult {
    const sinceSequence =
      normalizeSequence(query.sinceSequence) ??
      this.sequenceForEventId(query.lastEventId) ??
      0;
    const scopes = recoveryScopes(query);
    const events = new Map<string, RealtimeEnvelope>();

    for (const scope of scopes) {
      for (const event of this.scopeEvents.get(scope) || []) {
        if (event.sequence > sinceSequence) {
          events.set(event.id, event);
        }
      }
    }

    const limit = Math.max(1, Math.min(positiveInteger(query.limit, 100), 500));
    const ordered = Array.from(events.values())
      .sort((left, right) => left.sequence - right.sequence)
      .slice(-limit);

    return Object.freeze({
      recoveredAt: new Date().toISOString(),
      lastSequence: this.sequence,
      events: Object.freeze(ordered),
      authoritativeRefresh: Object.freeze(refreshTargetsFor(query, ordered)),
    });
  }

  ack(userId: string | undefined, sequence: unknown): void {
    const normalizedUserId = optionalString(userId);
    const normalizedSequence = normalizeSequence(sequence);
    if (!normalizedUserId || normalizedSequence === undefined) {
      return;
    }

    const current = this.ackByUser.get(normalizedUserId) || 0;
    if (normalizedSequence > current) {
      this.ackByUser.set(normalizedUserId, normalizedSequence);
    }
  }

  lastAck(userId: string | undefined): number {
    return this.ackByUser.get(optionalString(userId) || '') || 0;
  }

  private remember(envelope: RealtimeEnvelope): void {
    if (this.eventsById.has(envelope.id)) {
      return;
    }

    this.eventsById.set(envelope.id, envelope);
    if (envelope.idempotencyKey) {
      this.eventIdByIdempotencyKey.set(envelope.idempotencyKey, envelope.id);
    }

    for (const scope of envelope.scopes) {
      const events = this.scopeEvents.get(scope) || [];
      events.push(envelope);
      if (events.length > this.maxEventsPerScope) {
        events.splice(0, events.length - this.maxEventsPerScope);
      }
      this.scopeEvents.set(scope, events);
    }
  }

  private notify(envelope: RealtimeEnvelope): void {
    for (const listener of this.listeners) {
      try {
        listener(envelope);
      } catch {
        // A broken websocket listener must not block durable event recording.
      }
    }
  }

  private async publishRedis(envelope: RealtimeEnvelope): Promise<void> {
    if (!this.publisher) {
      return;
    }

    await this.publisher.publish(REALTIME_REDIS_CHANNEL, JSON.stringify(envelope));
  }

  private handleRedisEvent(raw: string): void {
    const envelope = realtimeEnvelopeFromJson(recordFromJson(raw));
    if (!envelope || envelope.nodeId === this.nodeId || this.eventsById.has(envelope.id)) {
      return;
    }

    this.sequence = Math.max(this.sequence, envelope.sequence);
    this.remember(envelope);
    this.notify(envelope);
  }

  private sequenceForEventId(eventId?: string): number | undefined {
    const event = this.eventsById.get(optionalString(eventId) || '');
    return event?.sequence;
  }
}

function scopesFor(input: {
  readonly domain: string;
  readonly userIds: readonly string[];
  readonly roomId?: string;
  readonly aggregateType?: string;
  readonly aggregateId?: string;
}): readonly string[] {
  return Object.freeze(uniqueStrings([
    `domain:${input.domain}`,
    ...input.userIds.map((userId) => `user:${userId}`),
    input.roomId ? `room:${input.roomId}` : undefined,
    input.aggregateType && input.aggregateId
      ? `aggregate:${normalizeToken(input.aggregateType)}:${input.aggregateId}`
      : undefined,
  ]));
}

function recoveryScopes(query: RealtimeRecoveryQuery): readonly string[] {
  return Object.freeze(uniqueStrings([
    optionalString(query.userId) ? `user:${optionalString(query.userId)}` : undefined,
    ...(query.roomIds || []).map((roomId) => optionalString(roomId))
      .filter((roomId): roomId is string => Boolean(roomId))
      .map((roomId) => `room:${roomId}`),
    ...(query.domains || []).map((domain) => normalizeToken(domain))
      .filter(Boolean)
      .map((domain) => `domain:${domain}`),
  ]));
}

function refreshTargetsFor(
  query: RealtimeRecoveryQuery,
  events: readonly RealtimeEnvelope[],
): readonly RealtimeRefreshTarget[] {
  const targets: RealtimeRefreshTarget[] = [];
  const domains = new Set([
    ...(query.domains || []).map((domain) => normalizeToken(domain)),
    ...events.map((event) => event.domain),
  ]);
  const roomIds = uniqueStrings([
    ...(query.roomIds || []),
    ...events.map((event) => event.roomId),
  ]);

  for (const roomId of roomIds) {
    targets.push({
      domain: 'room',
      path: `/rooms/${encodeURIComponent(roomId)}`,
      reason: 'reconnect_room_snapshot',
    });
  }

  if (domains.has('notification') && query.userId) {
    targets.push({
      domain: 'notification',
      path: `/notifications/users/${encodeURIComponent(query.userId)}/unread-count`,
      reason: 'reconnect_unread_badge_refresh',
    });
  }

  if (domains.has('wallet')) {
    targets.push({
      domain: 'wallet',
      path: '/wallets/ledger-reconciliation',
      reason: 'reconnect_wallet_authoritative_reconciliation',
    });
  }

  if (domains.has('provider_marketplace')) {
    targets.push({
      domain: 'provider_marketplace',
      path: '/medical/professionals',
      reason: 'reconnect_provider_marketplace_refresh',
    });
  }

  if (domains.has('nestreel')) {
    targets.push({
      domain: 'nestreel',
      path: '/nestreel/feed',
      reason: 'reconnect_feed_authoritative_refresh',
    });
  }

  return Object.freeze(targets);
}

function userIdsFromPayload(payload: Record<string, unknown>): readonly string[] {
  const users: Array<string | undefined> = [
    optionalString(payload.userId),
    optionalString(payload.actorId),
    optionalString(payload.patientId),
    optionalString(payload.providerId),
    optionalString(payload.professionalId),
    optionalString(payload.creatorId),
    optionalString(payload.recipientId),
  ];

  const notification = jsonObject(payload.notification);
  users.push(optionalString(notification.userId));

  const room = jsonObject(payload.room);
  users.push(optionalString(room.patientId), optionalString(room.providerId));
  for (const participant of arrayOfObjects(room.participants)) {
    users.push(optionalString(participant.userId));
  }

  const participant = jsonObject(payload.participant);
  users.push(optionalString(participant.userId));

  const message = jsonObject(payload.message);
  users.push(optionalString(message.authorId));

  return Object.freeze(uniqueStrings(users));
}

function roomIdFromPayload(payload: Record<string, unknown>): string | undefined {
  return (
    optionalString(payload.roomId) ||
    optionalString(jsonObject(payload.room).id) ||
    optionalString(jsonObject(payload.message).roomId) ||
    optionalString(jsonObject(payload.recording).roomId)
  );
}

function domainFromOutboxDomain(value?: string): string | undefined {
  switch (normalizeToken(value)) {
    case 'notification':
      return 'notification';
    case 'wallet':
      return 'wallet';
    case 'payment':
      return 'payment';
    case 'nestreel':
    case 'nestpulse':
      return 'nestreel';
    case 'medical':
    case 'discovery':
      return 'provider_marketplace';
    case 'room':
    case 'rooms':
      return 'room';
    case 'consultation':
    case 'consultations':
      return 'consultation';
    default:
      return undefined;
  }
}

function realtimeEnvelopeFromJson(value: Record<string, unknown>): RealtimeEnvelope | undefined {
  const id = optionalString(value.id);
  const sequence = normalizeSequence(value.sequence);
  const domain = optionalString(value.domain);
  const event = optionalString(value.event);
  if (!id || sequence === undefined || !domain || !event) {
    return undefined;
  }

  return Object.freeze({
    id,
    sequence,
    domain,
    event,
    payload: jsonObject(value.payload),
    scopes: uniqueStrings(Array.isArray(value.scopes) ? value.scopes : []),
    userIds: uniqueStrings(Array.isArray(value.userIds) ? value.userIds : []),
    roomId: optionalString(value.roomId),
    aggregateType: optionalString(value.aggregateType),
    aggregateId: optionalString(value.aggregateId),
    idempotencyKey: optionalString(value.idempotencyKey),
    correlationId: optionalString(value.correlationId),
    causationId: optionalString(value.causationId),
    occurredAt: optionalString(value.occurredAt) || new Date().toISOString(),
    nodeId: optionalString(value.nodeId) || 'unknown',
  });
}

function recordFromJson(value: unknown): Record<string, unknown> {
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return recordFromJson(parsed);
    } catch {
      return {};
    }
  }

  return jsonObject(value);
}

function jsonObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return { ...(value as Record<string, unknown>) };
}

function arrayOfObjects(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item) => item && typeof item === 'object' && !Array.isArray(item))
    .map((item) => item as Record<string, unknown>);
}

function optionalString(value: unknown): string | undefined {
  const text = `${value ?? ''}`.trim();
  return text || undefined;
}

function normalizeToken(value: unknown, fallback = ''): string {
  return `${value ?? fallback}`.trim().toLowerCase().replace(/[^a-z0-9:_-]+/g, '_') || fallback;
}

function normalizeEvent(value: unknown, fallback: string): string {
  return `${value ?? fallback}`.trim() || fallback;
}

function uniqueStrings(values: Iterable<unknown>): string[] {
  const seen = new Set<string>();
  for (const value of values) {
    const text = optionalString(value);
    if (text) {
      seen.add(text);
    }
  }

  return [...seen];
}

function normalizeSequence(value: unknown): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.floor(number) : undefined;
}

function positiveInteger(value: unknown, fallback: number): number {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : fallback;
}
