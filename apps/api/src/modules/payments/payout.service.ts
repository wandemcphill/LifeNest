import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/notification.service';
import {
  WalletService,
  type WalletPayout,
  type WalletPayoutRejection,
} from '../wallet/wallet.service';
import { KorapayProvider } from './providers/korapay.provider';
import { PaystackProvider } from './providers/paystack.provider';
import { PaymentProviderRegistry } from './providers/provider-registry';
import type {
  ProviderDisbursementInput,
  ProviderDisbursementResult,
} from './providers/disbursement.types';
import type { PaymentProviderName } from './payment.service';

export interface ExecutePayoutInput {
  readonly accountId: string;
  readonly accountType?: 'creator' | 'professional' | 'customer' | 'store' | 'storefront' | 'platform';
  readonly amount: number;
  readonly currency?: string;
  readonly reference?: string;
  readonly provider?: PaymentProviderName;
  readonly actorId?: string;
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

export interface PayoutExecutionResult {
  readonly payout?: WalletPayout;
  readonly rejection?: WalletPayoutRejection;
  readonly disbursement?: ProviderDisbursementResult;
  readonly attemptError?: string;
}

export interface PayoutWebhookInput {
  readonly provider: PaymentProviderName;
  readonly eventId?: string;
  readonly payoutId?: string;
  readonly reference?: string;
  readonly status: 'success' | 'failed' | string;
  readonly providerReference?: string;
  readonly failureReason?: string;
}

/**
 * Orchestrates automated bank withdrawals end-to-end:
 *   validate balance → atomic debit (wallet.requestPayout) → provider transfer
 *   (with cross-provider failover) → webhook finalization → user notification.
 *
 * Invariants:
 *  - The wallet debit is the single authoritative reservation; we never debit twice.
 *  - The provider idempotency key is `payout:${payoutId}` so retries and duplicate
 *    webhooks cannot double-send funds.
 *  - A thrown/transient provider error leaves the payout in `processing` (debit
 *    intact) so it can be retried without reversal. Only a definitive provider
 *    `failed` (or a failed webhook) reverses the debit.
 */
const PAYOUT_WEBHOOK_INBOX_LEASE_MS = Number(
  process.env.PAYOUT_WEBHOOK_INBOX_LEASE_MS ?? 5 * 60_000,
);

@Injectable()
export class PayoutService {
  // In-memory fallback dedup ONLY used when no durable inbox table is available
  // (e.g. unit tests without Prisma). The durable PayoutWebhookInbox is the
  // single authority whenever Prisma is wired.
  private readonly processedWebhooks = new Set<string>();
  // Stable-per-process lease owner so an expired lease from a crashed worker
  // can be distinguished and reclaimed.
  private readonly instanceId = `payout-${process.pid}-${process.env.HOSTNAME ?? 'local'}`;

  constructor(
    private readonly wallet: WalletService,
    @Optional() private readonly registry: PaymentProviderRegistry = new PaymentProviderRegistry(),
    @Optional() private readonly paystackProvider: PaystackProvider = new PaystackProvider(),
    @Optional() private readonly korapayProvider: KorapayProvider = new KorapayProvider(),
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  async executePayout(input: ExecutePayoutInput): Promise<PayoutExecutionResult> {
    const requested = await this.wallet.requestPayout({
      accountId: input.accountId,
      accountType: input.accountType,
      amount: input.amount,
      currency: input.currency,
      reference: input.reference,
      provider: input.provider,
      actorId: input.actorId,
      destination: { ...input.destination },
      metadata: input.metadata,
    });

    if ('success' in requested && requested.success === false) {
      return { rejection: requested };
    }

    const payout = requested as WalletPayout;
    const processing = await this.wallet.transitionPayout({
      payoutId: payout.id,
      status: 'processing',
      actorId: input.actorId,
    });

    return this.attemptDisbursement(processing, input.provider, input.actorId);
  }

  /** Re-attempt a payout still in `processing` without re-debiting the wallet. */
  async retryPayout(payoutId: string, actorId?: string): Promise<PayoutExecutionResult> {
    const payout = this.wallet.getPayout(payoutId);
    if (!payout) {
      throw new Error('Payout not found');
    }
    if (payout.status !== 'processing') {
      throw new Error(`Only processing payouts can be retried (status=${payout.status})`);
    }
    const provider = payout.provider as PaymentProviderName | undefined;
    return this.attemptDisbursement(payout, provider, actorId);
  }

  private async attemptDisbursement(
    payout: WalletPayout,
    requestedProvider: PaymentProviderName | undefined,
    actorId?: string,
  ): Promise<PayoutExecutionResult> {
    const disbursementInput: Omit<ProviderDisbursementInput, never> = {
      amount: payout.amount,
      currency: payout.currency,
      reference: `payout:${payout.id}`,
      narration: this.destinationText(payout, 'narration') || `Payout ${payout.reference}`,
      email: this.destinationText(payout, 'email'),
      recipientCode: this.destinationText(payout, 'recipientCode'),
      accountNumber: this.destinationText(payout, 'accountNumber'),
      bankCode: this.destinationText(payout, 'bankCode'),
      accountName: this.destinationText(payout, 'accountName'),
    };

    let disbursement: ProviderDisbursementResult;
    let usedProvider: PaymentProviderName;
    try {
      const out = await this.registry.executeWithFailover(requestedProvider, (candidate) =>
        this.providerFor(candidate).disburse(disbursementInput),
      );
      disbursement = out.result;
      usedProvider = out.provider;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.audit?.log({
        actorId,
        action: 'wallet.payout.transfer_error',
        entityType: 'wallet_payout',
        entityId: payout.id,
        metadata: { reference: payout.reference, error: message },
      });
      // Transient/total provider failure: keep funds reserved in `processing` for retry.
      return { payout, attemptError: message };
    }

    if (disbursement.status === 'failed') {
      const failed = await this.wallet.transitionPayout({
        payoutId: payout.id,
        status: 'failed',
        failureReason: 'provider_rejected',
        actorId,
      });
      await this.notify(failed, 'failed');
      return { payout: failed, disbursement };
    }

    if (disbursement.status === 'success') {
      const paid = await this.wallet.transitionPayout({
        payoutId: payout.id,
        status: 'paid',
        providerReference: disbursement.providerReference,
        actorId,
      });
      await this.notify(paid, 'paid');
      this.audit?.log({
        actorId,
        action: 'wallet.payout.paid',
        entityType: 'wallet_payout',
        entityId: paid.id,
        metadata: { provider: usedProvider, providerReference: disbursement.providerReference },
      });
      return { payout: paid, disbursement };
    }

    // pending → await provider webhook
    await this.notify(payout, 'processing');
    return { payout, disbursement };
  }

  /**
   * Finalize a payout from a provider transfer webhook. Idempotent per
   * providerEventId via the durable PayoutWebhookInbox (survives restarts and
   * is shared across instances). The lease is claimed before any wallet
   * mutation and only marked `processed` once finalization commits — a thrown
   * error releases the lease so a retry can resume (fail open for retriability,
   * fail closed against double-finalization).
   */
  async handlePayoutWebhook(input: PayoutWebhookInput): Promise<{ applied: boolean; payout?: WalletPayout }> {
    const eventId = input.eventId || input.providerReference || input.reference || input.payoutId;
    if (!eventId) {
      return { applied: false };
    }

    const claim = await this.claimPayoutWebhook({
      provider: input.provider,
      eventId,
      reference: input.reference,
      providerStatus: input.status,
    });
    if (!claim.shouldProcess) {
      return { applied: false };
    }

    try {
      const payout = this.resolvePayout(input);
      if (!payout) {
        await this.markPayoutWebhookProcessed(input.provider, eventId);
        return { applied: false };
      }
      if (payout.status === 'paid' || payout.status === 'failed' || payout.status === 'cancelled') {
        await this.markPayoutWebhookProcessed(input.provider, eventId);
        return { applied: false, payout };
      }

      const normalized = `${input.status}`.toLowerCase();
      if (normalized === 'success' || normalized === 'completed') {
        const paid = await this.wallet.transitionPayout({
          payoutId: payout.id,
          status: 'paid',
          providerReference: input.providerReference || payout.providerReference || `${input.provider}-webhook`,
        });
        await this.markPayoutWebhookProcessed(input.provider, eventId);
        await this.notify(paid, 'paid');
        return { applied: true, payout: paid };
      }

      const failed = await this.wallet.transitionPayout({
        payoutId: payout.id,
        status: 'failed',
        failureReason: input.failureReason || 'provider_failed',
      });
      await this.markPayoutWebhookProcessed(input.provider, eventId);
      await this.notify(failed, 'failed');
      return { applied: true, payout: failed };
    } catch (error) {
      // Finalization failed mid-flight; release the lease so a provider retry
      // can resume rather than the event being silently consumed.
      await this.releasePayoutWebhookLease(input.provider, eventId).catch(() => undefined);
      throw error;
    }
  }

  private payoutInboxModel(): any | undefined {
    const model = (this.prisma as any)?.payoutWebhookInbox;
    if (model?.findUnique && model?.create && model?.updateMany) {
      return model;
    }
    return undefined;
  }

  /**
   * Claim a payout webhook event for processing. Returns shouldProcess=true for
   * exactly one caller per providerEventId until it is marked processed (or its
   * lease expires after a crash). Falls back to the in-memory Set only when no
   * durable inbox is available.
   */
  private async claimPayoutWebhook(input: {
    readonly provider: PaymentProviderName;
    readonly eventId: string;
    readonly reference?: string;
    readonly providerStatus?: string;
  }): Promise<{ readonly shouldProcess: boolean }> {
    const key = `${input.provider}:${input.eventId}`;
    const model = this.payoutInboxModel();

    if (!model) {
      if (this.processedWebhooks.has(key)) {
        return { shouldProcess: false };
      }
      this.processedWebhooks.add(key);
      return { shouldProcess: true };
    }

    const now = new Date();
    const leaseUntil = new Date(now.getTime() + PAYOUT_WEBHOOK_INBOX_LEASE_MS);
    const existing = await model.findUnique({ where: { key } });

    if (!existing) {
      try {
        await model.create({
          data: {
            provider: input.provider as any,
            providerEventId: input.eventId,
            key,
            status: 'processing',
            reference: input.reference,
            providerStatus: input.providerStatus,
            leaseOwner: this.instanceId,
            leaseUntil,
            receivedCount: 1,
            receivedAt: now,
          },
        });
        return { shouldProcess: true };
      } catch (error) {
        if (!this.isUniqueConstraintError(error)) {
          throw error;
        }
        // Lost the create race to a concurrent instance — fall through to the
        // duplicate path below.
      }
    }

    const row = existing ?? (await model.findUnique({ where: { key } }));
    if (row?.status === 'processed') {
      await model.updateMany({ where: { key }, data: { receivedCount: { increment: 1 } } });
      return { shouldProcess: false };
    }

    // status === 'processing': only reclaim if no live lease (crashed worker).
    const reclaimed = await model.updateMany({
      where: {
        key,
        status: 'processing',
        OR: [{ leaseUntil: null }, { leaseUntil: { lte: now } }],
      },
      data: {
        leaseOwner: this.instanceId,
        leaseUntil,
        receivedCount: { increment: 1 },
      },
    });
    if (Number(reclaimed?.count ?? 0) === 1) {
      return { shouldProcess: true };
    }

    // A live lease is held by another worker — record the duplicate and skip.
    await model.updateMany({ where: { key }, data: { receivedCount: { increment: 1 } } });
    return { shouldProcess: false };
  }

  private async markPayoutWebhookProcessed(
    provider: PaymentProviderName,
    eventId: string,
  ): Promise<void> {
    const model = this.payoutInboxModel();
    if (!model) {
      return;
    }
    await model.updateMany({
      where: { key: `${provider}:${eventId}` },
      data: { status: 'processed', processedAt: new Date(), leaseUntil: null, leaseOwner: null },
    });
  }

  private async releasePayoutWebhookLease(
    provider: PaymentProviderName,
    eventId: string,
  ): Promise<void> {
    const model = this.payoutInboxModel();
    if (!model) {
      // In-memory fallback: allow a retry to re-process this event.
      this.processedWebhooks.delete(`${provider}:${eventId}`);
      return;
    }
    await model.updateMany({
      where: { key: `${provider}:${eventId}`, status: 'processing' },
      data: { leaseUntil: null, leaseOwner: null },
    });
  }

  private isUniqueConstraintError(error: unknown): boolean {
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

  private resolvePayout(input: PayoutWebhookInput): WalletPayout | undefined {
    if (input.payoutId) {
      const direct = this.wallet.getPayout(input.payoutId);
      if (direct) {
        return direct;
      }
    }
    const ref = input.reference || '';
    const id = ref.startsWith('payout:') ? ref.slice('payout:'.length) : ref;
    return this.wallet.getPayout(id);
  }

  private providerFor(provider: PaymentProviderName): PaystackProvider | KorapayProvider {
    return provider === 'paystack' ? this.paystackProvider : this.korapayProvider;
  }

  private destinationText(payout: WalletPayout, key: string): string | undefined {
    const value = payout.destination?.[key];
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private async notify(payout: WalletPayout, phase: 'paid' | 'failed' | 'processing'): Promise<void> {
    if (!this.notifications) {
      return;
    }
    const title =
      phase === 'paid' ? 'Withdrawal sent' : phase === 'failed' ? 'Withdrawal failed' : 'Withdrawal processing';
    const body =
      phase === 'paid'
        ? `Your withdrawal of ${payout.amount} ${payout.currency} has been sent to your bank.`
        : phase === 'failed'
          ? `Your withdrawal of ${payout.amount} ${payout.currency} failed and has been refunded to your wallet.`
          : `Your withdrawal of ${payout.amount} ${payout.currency} is processing.`;
    await this.notifications
      .enqueueDurable({
        userId: payout.accountId,
        title,
        body,
        dedupeKey: `payout:${payout.id}:${phase}`,
        payload: { payoutId: payout.id, reference: payout.reference, status: payout.status },
      })
      .catch(() => undefined);
  }
}
