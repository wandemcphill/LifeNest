import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import type { OnModuleInit } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/notification.service';
import { ProtectedTransactionEntityType } from '../protected-transactions/protected-transactions.service';

export type VisitSafetySessionStatus =
  | 'scheduled'
  | 'checked_in'
  | 'checked_out'
  | 'no_checkout'
  | 'suspicious'
  | 'escalated'
  | 'cancelled';
export type VisitSafetyEventType =
  | 'scheduled'
  | 'arrival_check_in'
  | 'gps_ping'
  | 'departure_check_out'
  | 'suspicious_duration'
  | 'no_checkout_detected'
  | 'admin_note';

export interface VisitSafetyLocationInput {
  readonly latitude?: number;
  readonly longitude?: number;
  readonly accuracyMeters?: number;
}

export interface VisitSafetySessionRecord {
  readonly id: string;
  readonly participantId: string;
  readonly providerId?: string;
  readonly entityType?: ProtectedTransactionEntityType;
  readonly entityId?: string;
  readonly status: VisitSafetySessionStatus;
  readonly expectedStartedAt?: string;
  readonly expectedDurationMinutes?: number;
  readonly checkedInAt?: string;
  readonly checkedOutAt?: string;
  readonly durationSeconds?: number;
  readonly suspicious: boolean;
  readonly suspiciousReasons: readonly string[];
  readonly noCheckoutDetectedAt?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface VisitSafetyLogRecord {
  readonly id: string;
  readonly sessionId: string;
  readonly eventType: VisitSafetyEventType;
  readonly latitude?: number;
  readonly longitude?: number;
  readonly accuracyMeters?: number;
  readonly actorId?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

const VISIT_SAFETY_SESSION_STATUSES: readonly VisitSafetySessionStatus[] = Object.freeze([
  'scheduled',
  'checked_in',
  'checked_out',
  'no_checkout',
  'suspicious',
  'escalated',
  'cancelled',
]);
const ACTIVE_VISIT_SAFETY_SESSION_STATUSES: readonly VisitSafetySessionStatus[] = Object.freeze([
  'scheduled',
  'checked_in',
  'no_checkout',
  'suspicious',
  'escalated',
]);
const VISIT_SAFETY_EVENT_TYPES: readonly VisitSafetyEventType[] = Object.freeze([
  'scheduled',
  'arrival_check_in',
  'gps_ping',
  'departure_check_out',
  'suspicious_duration',
  'no_checkout_detected',
  'admin_note',
]);
const MIN_EXPECTED_DURATION_SECONDS = Number(
  process.env.VISIT_SAFETY_MIN_DURATION_SECONDS ?? 180,
);
const MAX_EXPECTED_DURATION_SECONDS = Number(
  process.env.VISIT_SAFETY_MAX_DURATION_SECONDS ?? 21_600,
);
const NO_CHECKOUT_GRACE_SECONDS = Number(
  process.env.VISIT_SAFETY_NO_CHECKOUT_GRACE_SECONDS ?? 7_200,
);
const ABSOLUTE_NO_CHECKOUT_SECONDS = Number(
  process.env.VISIT_SAFETY_ABSOLUTE_NO_CHECKOUT_SECONDS ?? 28_800,
);
const VISIT_SAFETY_HYDRATE_SESSION_LIMIT = Math.max(
  1,
  Number(process.env.VISIT_SAFETY_HYDRATE_SESSION_LIMIT ?? 1_000) || 1_000,
);
const VISIT_SAFETY_HYDRATE_LOG_LIMIT = Math.max(
  1,
  Number(process.env.VISIT_SAFETY_HYDRATE_LOG_LIMIT ?? 5_000) || 5_000,
);

@Injectable()
export class VisitSafetyService implements OnModuleInit {
  private readonly sessions = new Map<string, VisitSafetySessionRecord>();
  private readonly logs = new Map<string, VisitSafetyLogRecord>();

  constructor(
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly analytics?: AnalyticsService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async onModuleInit() {
    await this.hydrateFromPrisma().catch(() => undefined);
  }

  createSession(input: {
    participantId?: string;
    providerId?: string;
    entityType?: ProtectedTransactionEntityType;
    entityId?: string;
    expectedStartedAt?: string;
    expectedDurationMinutes?: number;
    metadata?: Record<string, unknown>;
  }) {
    const participantId = this.requiredString(input.participantId, 'participantId');
    const now = new Date().toISOString();
    const session = this.rememberSession({
      id: this.createId('visit_safety'),
      participantId,
      providerId: this.optionalString(input.providerId),
      entityType: input.entityType,
      entityId: this.optionalString(input.entityId),
      status: 'scheduled',
      expectedStartedAt: input.expectedStartedAt,
      expectedDurationMinutes:
        input.expectedDurationMinutes === undefined
          ? undefined
          : Math.max(1, Math.floor(Number(input.expectedDurationMinutes))),
      suspicious: false,
      suspiciousReasons: Object.freeze([]),
      metadata: input.metadata ? Object.freeze(this.sanitizeMetadata(input.metadata)) : undefined,
      createdAt: now,
      updatedAt: now,
    });

    this.logEvent(session.id, 'scheduled', {
      actorId: participantId,
      metadata: { expectedStartedAt: session.expectedStartedAt },
    });
    void this.persistSession(session).catch(() => undefined);
    this.emit('visit_safety.session_created', session);

    return this.cloneSession(session);
  }

  checkIn(
    sessionId: string,
    input: VisitSafetyLocationInput & { actorId?: string; metadata?: Record<string, unknown> } = {},
  ) {
    const session = this.requireSession(sessionId);
    const actorId = this.requiredString(input.actorId, 'actorId');
    this.assertSessionActor(session, actorId);

    if (session.status === 'checked_in') {
      return Object.freeze({ session: this.cloneSession(session), log: undefined });
    }

    if (session.status !== 'scheduled') {
      throw new BadRequestException('Visit safety session cannot be checked in from its current state.');
    }

    const now = new Date().toISOString();
    const updated = this.saveSession({
      ...session,
      status: 'checked_in',
      checkedInAt: session.checkedInAt || now,
      updatedAt: now,
    });
    const log = this.logEvent(updated.id, 'arrival_check_in', {
      actorId,
      location: input,
      metadata: input.metadata,
    });

    this.emit('visit_safety.arrival_check_in', updated, log);
    return Object.freeze({ session: updated, log });
  }

  logGps(
    sessionId: string,
    input: VisitSafetyLocationInput & { actorId?: string; metadata?: Record<string, unknown> } = {},
  ) {
    const session = this.requireSession(sessionId);
    const actorId = this.requiredString(input.actorId, 'actorId');
    this.assertSessionActor(session, actorId);

    if (session.status !== 'checked_in' && session.status !== 'suspicious') {
      throw new BadRequestException('GPS logging requires an active checked-in visit.');
    }

    const log = this.logEvent(session.id, 'gps_ping', {
      actorId,
      location: input,
      metadata: input.metadata,
    });
    this.emit('visit_safety.gps_ping', session, log);

    return Object.freeze({ session: this.cloneSession(session), log });
  }

  checkOut(
    sessionId: string,
    input: VisitSafetyLocationInput & { actorId?: string; metadata?: Record<string, unknown> } = {},
  ) {
    const session = this.requireSession(sessionId);
    const actorId = this.requiredString(input.actorId, 'actorId');
    this.assertSessionActor(session, actorId);

    if (!session.checkedInAt) {
      throw new BadRequestException('Cannot check out before arrival check-in.');
    }

    if (session.status === 'checked_out') {
      return Object.freeze({ session: this.cloneSession(session), log: undefined });
    }

    if (session.status === 'cancelled' || session.status === 'escalated') {
      throw new BadRequestException('Visit safety session cannot be checked out from its current state.');
    }

    const now = new Date().toISOString();
    const durationSeconds = Math.max(0, Math.round((Date.parse(now) - Date.parse(session.checkedInAt)) / 1000));
    const suspiciousReasons = [
      ...session.suspiciousReasons,
      ...this.suspiciousDurationReasons(durationSeconds),
    ].filter((reason, index, all) => all.indexOf(reason) === index);
    const nextStatus: VisitSafetySessionStatus =
      suspiciousReasons.length > 0 ? 'suspicious' : 'checked_out';
    const updated = this.saveSession({
      ...session,
      status: nextStatus,
      checkedOutAt: now,
      durationSeconds,
      suspicious: suspiciousReasons.length > 0,
      suspiciousReasons: Object.freeze(suspiciousReasons),
      updatedAt: now,
    });
    const log = this.logEvent(updated.id, 'departure_check_out', {
      actorId,
      location: input,
      metadata: {
        ...(input.metadata || {}),
        durationSeconds,
        suspiciousReasons,
      },
    });

    if (suspiciousReasons.length > 0) {
      this.logEvent(updated.id, 'suspicious_duration', {
        actorId,
        metadata: { durationSeconds, suspiciousReasons },
      });
    }

    this.emit('visit_safety.departure_check_out', updated, log);
    return Object.freeze({ session: updated, log });
  }

  detectNoCheckouts(nowInput?: string) {
    const now = nowInput ? Date.parse(nowInput) : Date.now();
    const flagged: VisitSafetySessionRecord[] = [];

    for (const session of this.sessions.values()) {
      if (session.status !== 'checked_in' || !session.checkedInAt) {
        continue;
      }

      const checkoutDeadline = this.checkoutDeadline(session);
      if (checkoutDeadline > now) {
        continue;
      }

      const updated = this.saveSession({
        ...session,
        status: 'no_checkout',
        suspicious: true,
        suspiciousReasons: Object.freeze([
          ...session.suspiciousReasons,
          'no_checkout_detected',
        ]),
        noCheckoutDetectedAt: new Date(now).toISOString(),
        updatedAt: new Date(now).toISOString(),
      });
      this.logEvent(updated.id, 'no_checkout_detected', {
        actorId: updated.participantId,
        metadata: { checkoutDeadline: new Date(checkoutDeadline).toISOString() },
      });
      this.emit('visit_safety.no_checkout_detected', updated);
      flagged.push(updated);
    }

    return Object.freeze({
      checkedAt: new Date(now).toISOString(),
      flagged,
    });
  }

  addAdminNote(
    sessionId: string,
    input: { actorId?: string; note?: string; escalate?: boolean; metadata?: Record<string, unknown> },
  ) {
    const session = this.requireSession(sessionId);
    const updated = input.escalate
      ? this.saveSession({
          ...session,
          status: 'escalated',
          suspicious: true,
          suspiciousReasons: Object.freeze([
            ...session.suspiciousReasons,
            'admin_escalated',
          ]),
          updatedAt: new Date().toISOString(),
        })
      : session;
    const log = this.logEvent(updated.id, 'admin_note', {
      actorId: input.actorId,
      metadata: { ...(input.metadata || {}), note: input.note, escalate: input.escalate === true },
    });

    return Object.freeze({ session: this.cloneSession(updated), log });
  }

  getSession(sessionId: string, actorId?: string, actorRole?: string) {
    const session = this.requireSession(sessionId);
    this.assertSessionVisible(session, actorId, actorRole);
    return this.cloneSession(session);
  }

  listSessions(status?: VisitSafetySessionStatus, actorId?: string, actorRole?: string) {
    const privileged = this.isPrivilegedRole(actorRole);
    // Fail closed: unsigned callers must not receive the full session catalog.
    if (!privileged && !`${actorId || ''}`.trim()) {
      return Object.freeze([]);
    }
    return Object.freeze(
      Array.from(this.sessions.values())
        .filter((session) => !status || session.status === status)
        .filter((session) => privileged || this.isSessionParticipant(session, actorId))
        .map((session) => this.cloneSession(session)),
    );
  }

  listLogs(sessionId?: string) {
    return Object.freeze(
      Array.from(this.logs.values())
        .filter((log) => !sessionId || log.sessionId === sessionId)
        .map((log) => this.cloneLog(log)),
    );
  }

  private logEvent(
    sessionId: string,
    eventType: VisitSafetyEventType,
    input: {
      actorId?: string;
      location?: VisitSafetyLocationInput;
      metadata?: Record<string, unknown>;
    } = {},
  ) {
    const location = input.location || {};
    const log = this.rememberLog({
      id: this.createId('visit_log'),
      sessionId,
      eventType,
      latitude: this.validCoordinate(location.latitude, 90),
      longitude: this.validCoordinate(location.longitude, 180),
      accuracyMeters:
        location.accuracyMeters === undefined
          ? undefined
          : Math.max(0, Number(location.accuracyMeters)),
      actorId: input.actorId,
      metadata: input.metadata ? Object.freeze(this.sanitizeMetadata(input.metadata)) : undefined,
      createdAt: new Date().toISOString(),
    });

    void this.persistLog(log).catch(() => undefined);
    this.audit?.log({
      actorId: input.actorId,
      action: `visit_safety.${eventType}`,
      entityType: 'visit_safety_session',
      entityId: sessionId,
      metadata: {
        eventType,
        hasLocation: log.latitude !== undefined && log.longitude !== undefined,
        locationPrecision: this.redactedLocation(log),
        ...this.sanitizeMetadata(input.metadata || {}),
      },
    });
    return this.cloneLog(log);
  }

  private saveSession(session: VisitSafetySessionRecord) {
    const updated = this.rememberSession(session);
    void this.persistSession(updated).catch(() => undefined);
    return this.cloneSession(updated);
  }

  private async hydrateFromPrisma() {
    const prisma = this.prisma as any;
    if (!prisma?.visitSafetySession?.findMany) {
      return;
    }

    const rows = await prisma.visitSafetySession.findMany({
      where: { status: { in: [...ACTIVE_VISIT_SAFETY_SESSION_STATUSES] } },
      orderBy: { updatedAt: 'desc' },
      take: VISIT_SAFETY_HYDRATE_SESSION_LIMIT,
    });
    const sessionIds: string[] = [];

    for (const row of Array.isArray(rows) ? rows : []) {
      const session = this.sessionFromPrisma(row);
      if (!session) {
        continue;
      }
      const stored = this.rememberSession(session);
      sessionIds.push(stored.id);
    }

    if (sessionIds.length === 0 || !prisma?.visitSafetyLog?.findMany) {
      return;
    }

    const logRows = await prisma.visitSafetyLog.findMany({
      where: { sessionId: { in: sessionIds } },
      orderBy: { createdAt: 'asc' },
      take: VISIT_SAFETY_HYDRATE_LOG_LIMIT,
    });

    for (const row of Array.isArray(logRows) ? logRows : []) {
      const log = this.logFromPrisma(row);
      if (log) {
        this.rememberLog(log);
      }
    }
  }

  private rememberSession(session: VisitSafetySessionRecord) {
    const stored = this.cloneSession(session);
    this.sessions.set(stored.id, stored);
    return stored;
  }

  private rememberLog(log: VisitSafetyLogRecord) {
    const stored = this.cloneLog(log);
    this.logs.set(stored.id, stored);
    return stored;
  }

  private emit(eventName: string, session: VisitSafetySessionRecord, log?: VisitSafetyLogRecord) {
    this.analytics?.trackEvent({
      eventName,
      userId: session.participantId,
      entityId: session.id,
      entityType: 'user' as any,
      durationSeconds: session.durationSeconds,
      metadata: {
        sessionId: session.id,
        providerId: session.providerId,
        entityType: session.entityType,
        entityId: session.entityId,
        status: session.status,
        suspicious: session.suspicious,
        suspiciousReasons: [...session.suspiciousReasons],
        locationPrecision: log ? this.redactedLocation(log) : undefined,
      },
    });

    if (session.status === 'no_checkout' || session.status === 'suspicious' || session.status === 'escalated') {
      void this.notifications?.enqueueDurable({
        userId: session.participantId,
        type: 'moderation_alert',
        title: 'Visit safety check',
        body: 'A visit safety session needs attention.',
        priority: 'urgent',
        safetyCritical: true,
        tags: ['medical_safety', 'moderation'],
        metadata: {
          sessionId: session.id,
          status: session.status,
          suspiciousReasons: [...session.suspiciousReasons],
        },
      })?.catch(() => undefined);
    }
  }

  private checkoutDeadline(session: VisitSafetySessionRecord) {
    const checkInAt = Date.parse(session.checkedInAt || session.createdAt);
    const expectedEnd =
      session.expectedDurationMinutes === undefined
        ? checkInAt + ABSOLUTE_NO_CHECKOUT_SECONDS * 1000
        : checkInAt + session.expectedDurationMinutes * 60_000 + NO_CHECKOUT_GRACE_SECONDS * 1000;

    return Math.min(expectedEnd, checkInAt + ABSOLUTE_NO_CHECKOUT_SECONDS * 1000);
  }

  private suspiciousDurationReasons(durationSeconds: number) {
    const reasons: string[] = [];

    if (durationSeconds < MIN_EXPECTED_DURATION_SECONDS) {
      reasons.push('duration_too_short');
    }

    if (durationSeconds > MAX_EXPECTED_DURATION_SECONDS) {
      reasons.push('duration_too_long');
    }

    return reasons;
  }

  private requireSession(id: string) {
    const session = this.sessions.get(id);
    if (!session) {
      throw new NotFoundException('Visit safety session was not found.');
    }
    return session;
  }

  private assertSessionActor(session: VisitSafetySessionRecord, actorId?: string): void {
    if (this.isSessionParticipant(session, actorId)) {
      return;
    }

    // Same NotFound as a missing session so strangers cannot probe visit existence.
    throw new NotFoundException('Visit safety session was not found.');
  }

  private assertSessionVisible(
    session: VisitSafetySessionRecord,
    actorId?: string,
    actorRole?: string,
  ): void {
    if (this.isPrivilegedRole(actorRole) || this.isSessionParticipant(session, actorId)) {
      return;
    }

    throw new NotFoundException('Visit safety session was not found.');
  }

  private isSessionParticipant(session: VisitSafetySessionRecord, actorId?: string): boolean {
    return Boolean(actorId && (actorId === session.participantId || actorId === session.providerId));
  }

  private isPrivilegedRole(role?: string): boolean {
    return role === 'admin' || role === 'moderator';
  }

  private sanitizeMetadata(metadata: Readonly<Record<string, unknown>>): Record<string, unknown> {
    const blocked = new Set([
      'lat',
      'latitude',
      'lng',
      'long',
      'longitude',
      'gps',
      'coordinates',
      'coordinate',
      'address',
      'homeVisitAddress',
      'preciseLocation',
    ]);
    return Object.fromEntries(
      Object.entries(metadata).filter(([key]) => !blocked.has(key)),
    );
  }

  private redactedLocation(log: VisitSafetyLogRecord) {
    if (log.latitude === undefined || log.longitude === undefined) {
      return undefined;
    }

    return {
      latitude: Math.round(log.latitude * 100) / 100,
      longitude: Math.round(log.longitude * 100) / 100,
      precision: 'city_block',
    };
  }

  private validCoordinate(value: unknown, maxAbs: number): number | undefined {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed) || Math.abs(parsed) > maxAbs) {
      throw new BadRequestException('GPS coordinate is invalid.');
    }

    return parsed;
  }

  private requiredString(value: unknown, label: string): string {
    const stringValue = typeof value === 'string' ? value.trim() : '';
    if (!stringValue) {
      throw new BadRequestException(`${label} is required.`);
    }
    return stringValue;
  }

  private optionalString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private sessionFromPrisma(row: any): VisitSafetySessionRecord | undefined {
    const id = this.optionalString(row?.id);
    const participantId = this.optionalString(row?.participantId);
    if (!id || !participantId) {
      return undefined;
    }

    return {
      id,
      participantId,
      providerId: this.optionalString(row.providerId),
      entityType: this.entityTypeFromPrisma(row.entityType),
      entityId: this.optionalString(row.entityId),
      status: this.sessionStatusFromPrisma(row.status),
      expectedStartedAt: this.isoFromPrisma(row.expectedStartedAt),
      expectedDurationMinutes: this.positiveIntegerFromPrisma(row.expectedDurationMinutes),
      checkedInAt: this.isoFromPrisma(row.checkedInAt),
      checkedOutAt: this.isoFromPrisma(row.checkedOutAt),
      durationSeconds: this.nonNegativeIntegerFromPrisma(row.durationSeconds),
      suspicious: row.suspicious === true,
      suspiciousReasons: Object.freeze(
        Array.isArray(row.suspiciousReasons)
          ? row.suspiciousReasons.filter((reason: unknown): reason is string => typeof reason === 'string')
          : [],
      ),
      noCheckoutDetectedAt: this.isoFromPrisma(row.noCheckoutDetectedAt),
      metadata: this.metadataFromPrisma(row.metadata),
      createdAt: this.isoFromPrisma(row.createdAt) || new Date().toISOString(),
      updatedAt: this.isoFromPrisma(row.updatedAt) || new Date().toISOString(),
    };
  }

  private logFromPrisma(row: any): VisitSafetyLogRecord | undefined {
    const id = this.optionalString(row?.id);
    const sessionId = this.optionalString(row?.sessionId);
    if (!id || !sessionId) {
      return undefined;
    }

    return {
      id,
      sessionId,
      eventType: this.eventTypeFromPrisma(row.eventType),
      latitude: this.numberFromPrisma(row.latitude),
      longitude: this.numberFromPrisma(row.longitude),
      accuracyMeters: this.numberFromPrisma(row.accuracyMeters),
      actorId: this.optionalString(row.actorId),
      metadata: this.metadataFromPrisma(row.metadata),
      createdAt: this.isoFromPrisma(row.createdAt) || new Date().toISOString(),
    };
  }

  private sessionStatusFromPrisma(value: unknown): VisitSafetySessionStatus {
    return VISIT_SAFETY_SESSION_STATUSES.includes(value as VisitSafetySessionStatus)
      ? (value as VisitSafetySessionStatus)
      : 'scheduled';
  }

  private eventTypeFromPrisma(value: unknown): VisitSafetyEventType {
    return VISIT_SAFETY_EVENT_TYPES.includes(value as VisitSafetyEventType)
      ? (value as VisitSafetyEventType)
      : 'admin_note';
  }

  private entityTypeFromPrisma(value: unknown): ProtectedTransactionEntityType | undefined {
    return typeof value === 'string' ? (value as ProtectedTransactionEntityType) : undefined;
  }

  private isoFromPrisma(value: unknown): string | undefined {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }

    const date = value instanceof Date ? value : new Date(value as string | number);
    return Number.isFinite(date.getTime()) ? date.toISOString() : undefined;
  }

  private numberFromPrisma(value: unknown): number | undefined {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }

    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }

  private positiveIntegerFromPrisma(value: unknown): number | undefined {
    const parsed = this.numberFromPrisma(value);
    return parsed === undefined ? undefined : Math.max(1, Math.floor(parsed));
  }

  private nonNegativeIntegerFromPrisma(value: unknown): number | undefined {
    const parsed = this.numberFromPrisma(value);
    return parsed === undefined ? undefined : Math.max(0, Math.floor(parsed));
  }

  private metadataFromPrisma(value: unknown): Readonly<Record<string, unknown>> | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    return Object.freeze(this.sanitizeMetadata(value as Record<string, unknown>));
  }

  private cloneSession(session: VisitSafetySessionRecord): VisitSafetySessionRecord {
    return Object.freeze({
      ...session,
      suspiciousReasons: Object.freeze([...session.suspiciousReasons]),
      metadata: session.metadata ? Object.freeze(this.sanitizeMetadata(session.metadata)) : undefined,
    });
  }

  private cloneLog(log: VisitSafetyLogRecord): VisitSafetyLogRecord {
    return Object.freeze({
      ...log,
      metadata: log.metadata ? Object.freeze(this.sanitizeMetadata(log.metadata)) : undefined,
    });
  }

  private createId(prefix: string) {
    return `${prefix}_${Date.now()}_${randomBytes(5).toString('hex')}`;
  }

  private async persistSession(session: VisitSafetySessionRecord) {
    const prisma = this.prisma as any;
    if (!prisma?.visitSafetySession) {
      return;
    }
    await prisma.visitSafetySession.upsert({
      where: { id: session.id },
      update: this.prismaSessionData(session),
      create: this.prismaSessionData(session),
    });
  }

  private prismaSessionData(session: VisitSafetySessionRecord) {
    return {
      id: session.id,
      participantId: session.participantId,
      providerId: session.providerId,
      entityType: session.entityType,
      entityId: session.entityId,
      status: session.status,
      expectedStartedAt: session.expectedStartedAt ? new Date(session.expectedStartedAt) : undefined,
      expectedDurationMinutes: session.expectedDurationMinutes,
      checkedInAt: session.checkedInAt ? new Date(session.checkedInAt) : undefined,
      checkedOutAt: session.checkedOutAt ? new Date(session.checkedOutAt) : undefined,
      durationSeconds: session.durationSeconds,
      suspicious: session.suspicious,
      suspiciousReasons: [...session.suspiciousReasons],
      noCheckoutDetectedAt: session.noCheckoutDetectedAt
        ? new Date(session.noCheckoutDetectedAt)
        : undefined,
      metadata: session.metadata
        ? JSON.parse(JSON.stringify(this.sanitizeMetadata(session.metadata)))
        : undefined,
      createdAt: new Date(session.createdAt),
      updatedAt: new Date(session.updatedAt),
    };
  }

  private async persistLog(log: VisitSafetyLogRecord) {
    const prisma = this.prisma as any;
    if (!prisma?.visitSafetyLog) {
      return;
    }
    await prisma.visitSafetyLog.upsert({
      where: { id: log.id },
      update: this.prismaLogData(log),
      create: this.prismaLogData(log),
    });
  }

  private prismaLogData(log: VisitSafetyLogRecord) {
    return {
      id: log.id,
      sessionId: log.sessionId,
      eventType: log.eventType,
      latitude: log.latitude,
      longitude: log.longitude,
      accuracyMeters: log.accuracyMeters,
      actorId: log.actorId,
      metadata: log.metadata ? JSON.parse(JSON.stringify(this.sanitizeMetadata(log.metadata))) : undefined,
      createdAt: new Date(log.createdAt),
    };
  }
}
