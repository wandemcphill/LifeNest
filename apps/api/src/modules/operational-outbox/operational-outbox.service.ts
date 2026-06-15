import type { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Injectable, Optional } from '@nestjs/common';
import { createHash, randomUUID } from 'crypto';
import {
  correlationFromRecord,
  logRuntimeEvent,
  mergeCorrelationIds,
} from '../../common/observability/runtime-logger';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RealtimeEventService } from '../realtime/realtime-event.service';

export type OperationalOutboxStatus = 'pending' | 'processing' | 'processed' | 'failed';

export interface OperationalOutboxEventInput {
  readonly aggregateType: string;
  readonly aggregateId: string;
  readonly eventType: string;
  readonly idempotencyKey?: string;
  readonly payload?: Record<string, unknown>;
  readonly availableAt?: Date | string;
  readonly correlationId?: string;
  readonly causationId?: string;
}

export interface OperationalOutboxDispatchOptions {
  readonly limit?: number;
  readonly now?: Date;
  readonly retryDelayMs?: number;
  readonly maxAttempts?: number;
  readonly staleProcessingMs?: number;
}

export interface OperationalOutboxDispatchReport {
  readonly checkedAt: string;
  readonly recovered: number;
  readonly claimed: number;
  readonly processed: number;
  readonly failed: number;
  readonly skipped: number;
}

@Injectable()
export class OperationalOutboxService implements OnModuleInit, OnModuleDestroy {
  private readonly defaultLimit = 50;
  private readonly defaultRetryDelayMs = 30_000;
  private readonly defaultMaxAttempts = 12;
  private readonly defaultStaleProcessingMs = 5 * 60_000;
  private dispatchTimer?: NodeJS.Timeout;
  private dispatchRunning = false;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly realtime?: RealtimeEventService,
  ) {}

  onModuleInit(): void {
    if (this.dispatchDisabled()) {
      return;
    }

    const intervalMs = this.positiveEnvNumber('OPERATIONAL_OUTBOX_DISPATCH_INTERVAL_MS', 5_000);
    this.dispatchTimer = setInterval(() => {
      void this.dispatchTick().catch((error) => {
        console.error(
          JSON.stringify({
            service: 'lifenest-api',
            event: 'operational_outbox_dispatch_tick_failed',
            error: this.errorMessage(error),
          }),
        );
      });
    }, intervalMs);
    this.dispatchTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.dispatchTimer) {
      clearInterval(this.dispatchTimer);
      this.dispatchTimer = undefined;
    }
  }

  async enqueue(
    input: OperationalOutboxEventInput,
    client: any = this.prisma,
  ): Promise<any | undefined> {
    const delegate = this.outboxDelegate(client);
    if (!delegate) {
      return undefined;
    }

    const eventId = randomUUID();
    const idempotencyKey = input.idempotencyKey || this.stableIdempotencyKey(input);
    const availableAt = this.dateFromInput(input.availableAt) || new Date();
    const payload = this.outboxPayload(input, idempotencyKey, eventId);
    const existing = delegate.findUnique
      ? await delegate.findUnique({ where: { idempotencyKey } })
      : undefined;

    if (existing?.status === 'processed') {
      return existing;
    }

    const data = {
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId,
      eventType: input.eventType,
      idempotencyKey,
      payload,
      availableAt,
    };

    if (existing && delegate.update) {
      return delegate.update({
        where: { idempotencyKey },
        data: {
          ...data,
          status: existing.status === 'processing' ? 'processing' : 'pending',
          lastError: null,
        },
      });
    }

    if (delegate.upsert) {
      return delegate.upsert({
        where: { idempotencyKey },
        update: {
          ...data,
          status: 'pending',
          lastError: null,
        },
        create: {
          ...data,
          status: 'pending',
          attempts: 0,
        },
      });
    }

    if (delegate.create) {
      return delegate.create({
        data: {
          ...data,
          status: 'pending',
          attempts: 0,
        },
      });
    }

    return undefined;
  }

  async enqueueMany(
    events: ReadonlyArray<OperationalOutboxEventInput>,
    client: any = this.prisma,
  ): Promise<ReadonlyArray<any>> {
    const rows: any[] = [];
    for (const event of events) {
      const row = await this.enqueue(event, client);
      if (row) {
        rows.push(row);
      }
    }

    return Object.freeze(rows);
  }

  async enqueueDomainEvent(
    subsystem: string,
    action: string,
    aggregateId: string,
    payload: Record<string, unknown> = {},
    options: {
      readonly aggregateType?: string;
      readonly idempotencyKey?: string;
      readonly correlationId?: string;
      readonly causationId?: string;
      readonly availableAt?: Date | string;
      readonly client?: any;
    } = {},
  ): Promise<any | undefined> {
    return this.enqueue(
      {
        aggregateType: options.aggregateType || subsystem,
        aggregateId,
        eventType: `${subsystem}.${action}`,
        idempotencyKey: options.idempotencyKey,
        correlationId: options.correlationId,
        causationId: options.causationId,
        availableAt: options.availableAt,
        payload: {
          ...payload,
          subsystem,
          action,
        },
      },
      options.client,
    );
  }

  async enqueueAuditEvent(
    auditEvent: {
      readonly id: string;
      readonly actorId?: string;
      readonly action: string;
      readonly entityType?: string;
      readonly entityId?: string;
      readonly metadata?: Record<string, unknown>;
      readonly createdAt: string;
    },
    client: any = this.prisma,
  ): Promise<any | undefined> {
    return this.enqueue(
      {
        aggregateType: auditEvent.entityType || 'audit',
        aggregateId: auditEvent.entityId || auditEvent.id,
        eventType: `audit.${auditEvent.action}`,
        idempotencyKey: `audit:${auditEvent.id}`,
        correlationId: this.optionalString(auditEvent.metadata?.correlationId)
          || this.optionalString(auditEvent.metadata?.requestId)
          || auditEvent.id,
        payload: {
          auditEvent: this.jsonObject(auditEvent),
        },
      },
      client,
    );
  }

  async dispatchPending(
    options: OperationalOutboxDispatchOptions = {},
  ): Promise<OperationalOutboxDispatchReport> {
    const delegate = this.outboxDelegate(this.prisma);
    const now = options.now || new Date();
    const report = {
      checkedAt: now.toISOString(),
      recovered: 0,
      claimed: 0,
      processed: 0,
      failed: 0,
      skipped: 0,
    };

    if (!delegate?.findMany || !delegate.updateMany) {
      return Object.freeze(report);
    }

    report.recovered = await this.recoverStaleProcessing(delegate, now, options);
    const maxAttempts = Math.max(1, options.maxAttempts || this.defaultMaxAttempts);
    const rows = await delegate.findMany({
      where: {
        availableAt: { lte: now },
        OR: [
          { status: 'pending' },
          { status: 'failed', attempts: { lt: maxAttempts } },
        ],
      },
      orderBy: [{ availableAt: 'asc' }, { createdAt: 'asc' }],
      take: Math.max(1, options.limit || this.defaultLimit),
    });

    for (const row of Array.isArray(rows) ? rows : []) {
      const claimed = await this.claimEvent(delegate, row);
      if (!claimed) {
        report.skipped += 1;
        continue;
      }

      report.claimed += 1;
      try {
        await this.dispatchClaimedEvent(claimed);
        await this.markProcessed(delegate, claimed);
        report.processed += 1;
      } catch (error) {
        await this.markFailed(delegate, claimed, error, now, options);
        report.failed += 1;
      }
    }

    return Object.freeze(report);
  }

  private async dispatchTick(): Promise<void> {
    if (this.dispatchRunning) {
      return;
    }

    this.dispatchRunning = true;
    try {
      const report = await this.dispatchPending({
        limit: this.positiveEnvNumber('OPERATIONAL_OUTBOX_DISPATCH_LIMIT', this.defaultLimit),
        retryDelayMs: this.positiveEnvNumber('OPERATIONAL_OUTBOX_RETRY_DELAY_MS', this.defaultRetryDelayMs),
        maxAttempts: this.positiveEnvNumber('OPERATIONAL_OUTBOX_MAX_ATTEMPTS', this.defaultMaxAttempts),
        staleProcessingMs: this.positiveEnvNumber(
          'OPERATIONAL_OUTBOX_STALE_PROCESSING_MS',
          this.defaultStaleProcessingMs,
        ),
      });

      if (report.claimed > 0 || report.recovered > 0 || report.failed > 0) {
        logRuntimeEvent({
          event: 'operational_outbox_dispatch_tick',
          metadata: { ...report },
        });
      }
    } finally {
      this.dispatchRunning = false;
    }
  }

  private async recoverStaleProcessing(
    delegate: any,
    now: Date,
    options: OperationalOutboxDispatchOptions,
  ): Promise<number> {
    if (!delegate.updateMany) {
      return 0;
    }

    const staleMs = Math.max(1, options.staleProcessingMs || this.defaultStaleProcessingMs);
    const staleBefore = new Date(now.getTime() - staleMs);
    const result = await delegate.updateMany({
      where: {
        status: 'processing',
        updatedAt: { lt: staleBefore },
      },
      data: {
        status: 'pending',
        availableAt: now,
        lastError: 'Recovered stale processing claim for retry.',
      },
    });

    return Number(result?.count || 0);
  }

  private async claimEvent(delegate: any, row: any): Promise<any | undefined> {
    const expectedStatus = String(row.status || '');
    if (expectedStatus !== 'pending' && expectedStatus !== 'failed') {
      return undefined;
    }

    const result = await delegate.updateMany({
      where: {
        id: row.id,
        status: expectedStatus,
      },
      data: {
        status: 'processing',
        attempts: { increment: 1 },
        lastError: null,
      },
    });

    if (Number(result?.count || 0) !== 1) {
      return undefined;
    }

    return delegate.findUnique
      ? delegate.findUnique({ where: { id: row.id } })
      : {
          ...row,
          status: 'processing',
          attempts: Number(row.attempts || 0) + 1,
        };
  }

  private async dispatchClaimedEvent(event: any): Promise<void> {
    if (String(event.eventType || '').startsWith('audit.')) {
      await this.dispatchAuditEvent(event);
      return;
    }

    await this.traceDispatch(event);
  }

  private async dispatchAuditEvent(event: any): Promise<void> {
    const auditLog = (this.prisma as any)?.auditLog;
    const auditEvent = this.recordFromJson(event.payload)?.auditEvent as any;
    if (!auditEvent || !auditLog?.create) {
      await this.traceDispatch(event);
      return;
    }

    const id = this.optionalString(auditEvent.id) || event.aggregateId || event.id;
    const existing = auditLog.findUnique
      ? await auditLog.findUnique({ where: { id } }).catch(() => undefined)
      : undefined;
    if (existing) {
      await this.traceDispatch(event);
      return;
    }

    try {
      await auditLog.create({
        data: {
          id,
          actorId: this.optionalString(auditEvent.actorId),
          action: String(auditEvent.action || event.eventType),
          entityType: this.optionalString(auditEvent.entityType),
          entityId: this.optionalString(auditEvent.entityId),
          metadata: this.jsonObject(auditEvent.metadata),
          createdAt: this.dateFromInput(auditEvent.createdAt) || new Date(),
        },
      });
    } catch (error) {
      if (!this.isUniqueError(error)) {
        throw error;
      }
    }

    await this.traceDispatch(event);
  }

  private async traceDispatch(event: any): Promise<void> {
    const lineage = this.recordFromJson(event.payload)?.lineage || {};
    this.publishRealtimeDispatch(event);
    logRuntimeEvent({
      event: 'operational_outbox_dispatched',
      correlation: {
        ...correlationFromRecord(lineage),
        outboxEventId: event.id,
      },
      metadata: {
        eventType: event.eventType,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        idempotencyKey: event.idempotencyKey,
        attempts: event.attempts,
        causationId: this.optionalString((lineage as any).causationId),
      },
    });
  }

  private publishRealtimeDispatch(event: any): void {
    try {
      this.realtime?.publishOutboxEvent(event);
    } catch {
      // Realtime delivery is recoverable and must not poison outbox dispatch.
    }
  }

  private async markProcessed(delegate: any, event: any): Promise<void> {
    if (!delegate.updateMany) {
      return;
    }

    await delegate.updateMany({
      where: {
        id: event.id,
        status: 'processing',
      },
      data: {
        status: 'processed',
        processedAt: new Date(),
        lastError: null,
      },
    });
  }

  private async markFailed(
    delegate: any,
    event: any,
    error: unknown,
    now: Date,
    options: OperationalOutboxDispatchOptions,
  ): Promise<void> {
    if (!delegate.updateMany) {
      return;
    }

    const retryDelayMs = Math.max(1, options.retryDelayMs || this.defaultRetryDelayMs);
    const maxAttempts = Math.max(1, options.maxAttempts || this.defaultMaxAttempts);
    const attempts = Number(event.attempts || 0);
    await delegate.updateMany({
      where: {
        id: event.id,
        status: 'processing',
      },
      data: {
        status: 'failed',
        availableAt: attempts >= maxAttempts
          ? new Date(now.getTime() + retryDelayMs * maxAttempts)
          : new Date(now.getTime() + retryDelayMs),
        lastError: this.errorMessage(error),
      },
    });
    logRuntimeEvent({
      level: attempts >= maxAttempts ? 'error' : 'warn',
      event: 'operational_outbox_retry_scheduled',
      correlation: {
        ...correlationFromRecord(this.recordFromJson(event.payload)?.lineage),
        outboxEventId: event.id,
      },
      metadata: {
        eventType: event.eventType,
        aggregateType: event.aggregateType,
        aggregateId: event.aggregateId,
        attempts,
        maxAttempts,
        retryDelayMs,
        lastError: this.errorMessage(error),
      },
    });
  }

  private outboxDelegate(client: any): any | undefined {
    const delegate = client?.operationalOutboxEvent;
    if (!delegate) {
      return undefined;
    }

    return delegate;
  }

  private outboxPayload(
    input: OperationalOutboxEventInput,
    idempotencyKey: string,
    eventId: string,
  ): Record<string, unknown> {
    const payload = this.recordFromJson(input.payload) || {};
    const now = new Date().toISOString();
    const existingLineage = this.recordFromJson((payload as any).lineage) || {};
    const correlation = mergeCorrelationIds(
      existingLineage,
      payload,
      {
        correlationId: input.correlationId,
        outboxEventId: eventId,
      },
    );

    return this.jsonObject({
      ...payload,
      lineage: {
        ...existingLineage,
        ...correlation,
        eventId,
        schemaVersion: 1,
        idempotencyKey,
        aggregateType: input.aggregateType,
        aggregateId: input.aggregateId,
        eventType: input.eventType,
        correlationId: correlation.correlationId || idempotencyKey,
        causationId:
          input.causationId ||
          this.optionalString((payload as any).causationId) ||
          this.optionalString((payload as any).sourceEventId),
        enqueuedAt: now,
      },
    });
  }

  private stableIdempotencyKey(input: OperationalOutboxEventInput): string {
    const digest = createHash('sha256')
      .update(this.stableStringify({
        aggregateType: input.aggregateType,
        aggregateId: input.aggregateId,
        eventType: input.eventType,
        payload: input.payload || {},
      }))
      .digest('hex')
      .slice(0, 24);

    return `${input.aggregateType}:${input.aggregateId}:${input.eventType}:${digest}`;
  }

  private stableStringify(value: unknown): string {
    if (Array.isArray(value)) {
      return `[${value.map((item) => this.stableStringify(item)).join(',')}]`;
    }

    if (value && typeof value === 'object') {
      return `{${Object.keys(value as Record<string, unknown>)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${this.stableStringify((value as any)[key])}`)
        .join(',')}}`;
    }

    return JSON.stringify(value);
  }

  private jsonObject(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return {};
    }

    return JSON.parse(JSON.stringify(value));
  }

  private recordFromJson(value: unknown): Record<string, any> | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    return JSON.parse(JSON.stringify(value));
  }

  private dateFromInput(value?: Date | string): Date | undefined {
    if (!value) {
      return undefined;
    }

    return value instanceof Date ? value : new Date(value);
  }

  private optionalString(value: unknown): string | undefined {
    if (value === undefined || value === null) {
      return undefined;
    }

    const normalized = String(value).trim();
    return normalized || undefined;
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  private isUniqueError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }

    const code = 'code' in error ? (error as { code?: unknown }).code : undefined;
    if (code === 'P2002') {
      return true;
    }

    const message = 'message' in error ? String((error as { message?: unknown }).message) : '';
    return /unique|duplicate/i.test(message);
  }

  private dispatchDisabled(): boolean {
    const value = this.optionalString(process.env.OPERATIONAL_OUTBOX_AUTORUN);
    return value === '0' || value === 'false' || value === 'disabled';
  }

  private positiveEnvNumber(name: string, fallback: number): number {
    const parsed = Number(process.env[name]);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
  }
}
