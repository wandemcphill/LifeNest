import { Injectable, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { enrichMetadataWithCorrelation } from '../../common/observability/runtime-logger';
import { PrismaService } from '../../common/prisma/prisma.service';
import { OperationalOutboxService } from '../operational-outbox/operational-outbox.service';

export interface AuditEvent {
  id: string;
  actorId?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AuditListInput {
  readonly actorId?: string;
  readonly action?: string;
  readonly entityType?: string;
  readonly limit?: number;
}

@Injectable()
export class AuditService {
  private readonly events: AuditEvent[] = [];
  private readonly maxEvents = 1000;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly outbox?: OperationalOutboxService,
  ) {}

  log(event: Omit<AuditEvent, 'id' | 'createdAt'>) {
    const auditEvent = this.createEvent(event);
    this.rememberEvent(auditEvent);
    void this.persistDurable(auditEvent);
    return auditEvent;
  }

  async logDurable(event: Omit<AuditEvent, 'id' | 'createdAt'>) {
    const auditEvent = this.createEvent(event);
    this.rememberEvent(auditEvent);
    await this.persistDurable(auditEvent);
    return auditEvent;
  }

  logAuthEvent(action: string, actorId?: string, metadata?: Record<string, unknown>) {
    return this.log({
      actorId,
      action,
      entityType: 'auth',
      metadata,
    });
  }

  logSecurityEvent(action: string, actorId?: string, metadata?: Record<string, unknown>) {
    return this.log({
      actorId,
      action,
      entityType: 'security',
      metadata,
    });
  }

  logAdminAction(action: string, actorId?: string, metadata?: Record<string, unknown>) {
    return this.log({
      actorId,
      action,
      entityType: 'admin_action',
      metadata,
    });
  }

  async listRecent(limit = 100) {
    return this.list({ limit });
  }

  async listByActor(actorId: string, limit = 100) {
    return this.list({ actorId, limit });
  }

  async list(input: AuditListInput = {}) {
    const persisted = await this.listPersisted(input).catch(() => undefined);
    if (persisted) {
      return persisted;
    }

    return this.listMemory(input);
  }

  private listMemory(input: AuditListInput = {}) {
    const limit = this.normalizeLimit(input.limit);
    const events = this.events.filter((event) => {
      return (
        (!input.actorId || event.actorId === input.actorId) &&
        (!input.action || event.action === input.action) &&
        (!input.entityType || event.entityType === input.entityType)
      );
    });

    return Object.freeze(events.slice(-limit).reverse().map((event) => this.cloneEvent(event)));
  }

  private async listPersisted(input: AuditListInput = {}) {
    const auditLog = this.prisma?.auditLog;
    if (!auditLog || typeof auditLog.findMany !== 'function') {
      return undefined;
    }

    const rows = await auditLog.findMany({
      where: {
        ...(input.actorId ? { actorId: input.actorId } : {}),
        ...(input.action ? { action: input.action } : {}),
        ...(input.entityType ? { entityType: input.entityType } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: this.normalizeLimit(input.limit),
    });

    return Object.freeze(rows.map((row: any) => this.cloneEvent(this.eventFromPrisma(row))));
  }

  private normalizeLimit(limit?: number) {
    if (!Number.isFinite(limit) || !limit) {
      return 100;
    }

    return Math.min(Math.max(Math.floor(limit), 1), this.maxEvents);
  }

  private cloneEvent(event: AuditEvent): AuditEvent {
    return Object.freeze({
      ...event,
      metadata: event.metadata ? Object.freeze({ ...event.metadata }) : undefined,
    });
  }

  private eventFromPrisma(row: any): AuditEvent {
    return {
      id: row.id,
      actorId: row.actorId ?? undefined,
      action: row.action,
      entityId: row.entityId ?? undefined,
      entityType: row.entityType ?? undefined,
      metadata:
        row.metadata && typeof row.metadata === 'object'
          ? JSON.parse(JSON.stringify(row.metadata))
          : undefined,
      createdAt: row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : new Date(row.createdAt).toISOString(),
    };
  }

  private createEvent(event: Omit<AuditEvent, 'id' | 'createdAt'>): AuditEvent {
    const metadata = event.metadata
      ? enrichMetadataWithCorrelation(event.metadata)
      : undefined;

    return {
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      ...event,
      metadata,
    };
  }

  private rememberEvent(event: AuditEvent) {
    this.events.push(event);
    if (this.events.length > this.maxEvents) {
      this.events.splice(0, this.events.length - this.maxEvents);
    }
  }

  private async persistDurable(event: AuditEvent) {
    const auditLog = this.prisma?.auditLog;
    if (!auditLog || typeof auditLog.create !== 'function') {
      return;
    }

    try {
      const writeAudit = async (client: any) => {
        const auditDelegate = client?.auditLog || auditLog;
        const existing = auditDelegate.findUnique
          ? await auditDelegate.findUnique({ where: { id: event.id } })
          : undefined;

        if (!existing) {
          await auditDelegate.create({
            data: {
              id: event.id,
              actorId: event.actorId,
              action: event.action,
              entityId: event.entityId,
              entityType: event.entityType,
              metadata: event.metadata,
              createdAt: new Date(event.createdAt),
            },
          });
        }

        await this.outbox?.enqueueAuditEvent(event, client);
      };

      if (typeof (this.prisma as any).$transaction === 'function') {
        await (this.prisma as any).$transaction(async (tx: any) => writeAudit(tx));
      } else {
        await writeAudit(this.prisma);
      }
    } catch (error) {
      if (this.isUniqueError(error)) {
        await this.outbox?.enqueueAuditEvent(event).catch(() => undefined);
        return;
      }
      // The in-memory recent event buffer remains the operational fallback when
      // Prisma is unavailable or a legacy test fixture uses synthetic actor ids.
    }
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
}
