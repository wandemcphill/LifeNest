import { randomUUID } from 'crypto';
import { Injectable, Optional } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PayoutService } from './payout.service';
import type { PaymentProviderName } from './payment.service';

export const PLATFORM_FEES_ACCOUNT = 'platform:fees';

export interface PlatformWithdrawalInput {
  readonly amount: number;
  readonly currency?: string;
  readonly provider?: PaymentProviderName;
  readonly reference?: string;
  readonly adminId: string;
  readonly destination: {
    readonly accountNumber: string;
    readonly bankCode: string;
    readonly accountName?: string;
    readonly recipientCode?: string;
    readonly email?: string;
    readonly narration?: string;
  };
  readonly metadata?: Record<string, unknown>;
}

type PlatformPayoutStatus = 'pending' | 'processing' | 'succeeded' | 'failed';

export interface PlatformPayoutRecord {
  id: string;
  amount: number;
  currency: string;
  provider: PaymentProviderName;
  reference: string;
  status: PlatformPayoutStatus;
  sourceAccount: string;
  initiatedBy: string;
  providerReference?: string;
  walletPayoutId?: string;
  destination?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

/**
 * Admin-only platform fee withdrawals. The money movement runs through the same
 * authoritative {@link PayoutService} (atomic debit of the platform:fees wallet +
 * provider transfer), so wallet integrity/idempotency are reused unchanged. This
 * service adds a durable, fully-audited PlatformPayout record on top.
 */
@Injectable()
export class PlatformPayoutService {
  private readonly memory = new Map<string, PlatformPayoutRecord>();

  constructor(
    private readonly payouts: PayoutService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  async withdraw(input: PlatformWithdrawalInput): Promise<{ platformPayout: PlatformPayoutRecord; rejection?: unknown }> {
    if (!input.adminId) {
      throw new Error('Platform withdrawals require an authenticated admin actor');
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error('Platform withdrawal amount must be positive');
    }

    const id = randomUUID();
    const provider = input.provider ?? 'paystack';
    const reference = input.reference?.trim() || `platform-payout:${id}`;
    const currency = (input.currency || 'NGN').trim().toUpperCase();
    const now = new Date().toISOString();

    const existing = await this.findByReference(reference);
    if (existing) {
      return { platformPayout: existing };
    }

    const record: PlatformPayoutRecord = {
      id,
      amount: input.amount,
      currency,
      provider,
      reference,
      status: 'pending',
      sourceAccount: PLATFORM_FEES_ACCOUNT,
      initiatedBy: input.adminId,
      destination: { ...input.destination },
      metadata: input.metadata,
      createdAt: now,
      updatedAt: now,
    };
    await this.persist(record);
    this.audit?.log({
      actorId: input.adminId,
      action: 'platform.payout.initiated',
      entityType: 'platform_payout',
      entityId: id,
      metadata: { reference, amount: input.amount, currency, provider },
    });

    const result = await this.payouts.executePayout({
      accountId: PLATFORM_FEES_ACCOUNT,
      accountType: 'platform',
      amount: input.amount,
      currency,
      reference,
      provider,
      actorId: input.adminId,
      destination: input.destination,
      metadata: { ...(input.metadata || {}), platformPayoutId: id },
    });

    if (result.rejection) {
      const failed = await this.update(reference, { status: 'failed' });
      this.audit?.log({
        actorId: input.adminId,
        action: 'platform.payout.rejected',
        entityType: 'platform_payout',
        entityId: id,
        metadata: { reference, reason: (result.rejection as any)?.reason },
      });
      return { platformPayout: failed, rejection: result.rejection };
    }

    const walletStatus = result.payout?.status;
    const status: PlatformPayoutStatus =
      walletStatus === 'paid' ? 'succeeded' : walletStatus === 'failed' ? 'failed' : 'processing';
    const updated = await this.update(reference, {
      status,
      walletPayoutId: result.payout?.id,
      providerReference: result.payout?.providerReference,
    });
    this.audit?.log({
      actorId: input.adminId,
      action: `platform.payout.${status}`,
      entityType: 'platform_payout',
      entityId: id,
      metadata: {
        reference,
        walletPayoutId: result.payout?.id,
        providerReference: result.payout?.providerReference,
        attemptError: result.attemptError,
      },
    });
    return { platformPayout: updated };
  }

  async listPlatformPayouts(): Promise<PlatformPayoutRecord[]> {
    const client: any = this.prisma;
    if (client?.platformPayout) {
      const rows = await client.platformPayout.findMany({ orderBy: { createdAt: 'desc' } });
      return rows.map((row: any) => this.fromRow(row));
    }
    return Array.from(this.memory.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private async persist(record: PlatformPayoutRecord): Promise<void> {
    this.memory.set(record.reference, record);
    const client: any = this.prisma;
    if (client?.platformPayout) {
      await client.platformPayout
        .create({
          data: {
            id: record.id,
            amount: record.amount,
            currency: record.currency,
            provider: record.provider,
            reference: record.reference,
            status: this.toPrismaStatus(record.status),
            sourceAccount: record.sourceAccount,
            initiatedBy: record.initiatedBy,
            destination: record.destination ?? undefined,
            metadata: record.metadata ?? undefined,
          },
        })
        .catch(() => undefined);
    }
  }

  private async update(reference: string, patch: Partial<PlatformPayoutRecord>): Promise<PlatformPayoutRecord> {
    const current = this.memory.get(reference);
    const merged: PlatformPayoutRecord = {
      ...(current as PlatformPayoutRecord),
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.memory.set(reference, merged);
    const client: any = this.prisma;
    if (client?.platformPayout) {
      await client.platformPayout
        .update({
          where: { reference },
          data: {
            status: this.toPrismaStatus(merged.status),
            providerReference: merged.providerReference ?? null,
            walletPayoutId: merged.walletPayoutId ?? null,
          },
        })
        .catch(() => undefined);
    }
    return merged;
  }

  private async findByReference(reference: string): Promise<PlatformPayoutRecord | undefined> {
    const local = this.memory.get(reference);
    if (local) {
      return local;
    }
    const client: any = this.prisma;
    if (client?.platformPayout) {
      const row = await client.platformPayout.findUnique({ where: { reference } }).catch(() => null);
      return row ? this.fromRow(row) : undefined;
    }
    return undefined;
  }

  private fromRow(row: any): PlatformPayoutRecord {
    return {
      id: row.id,
      amount: Number(row.amount),
      currency: row.currency,
      provider: row.provider,
      reference: row.reference,
      status: this.fromPrismaStatus(row.status),
      sourceAccount: row.sourceAccount,
      initiatedBy: row.initiatedBy,
      providerReference: row.providerReference ?? undefined,
      walletPayoutId: row.walletPayoutId ?? undefined,
      destination: row.destination ?? undefined,
      metadata: row.metadata ?? undefined,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    };
  }

  private toPrismaStatus(status: PlatformPayoutStatus): string {
    return status === 'succeeded' ? 'succeeded' : status;
  }

  private fromPrismaStatus(status: string): PlatformPayoutStatus {
    if (status === 'succeeded' || status === 'completed') {
      return 'succeeded';
    }
    if (status === 'failed' || status === 'reversed' || status === 'refunded') {
      return 'failed';
    }
    if (status === 'processing') {
      return 'processing';
    }
    return 'pending';
  }
}
