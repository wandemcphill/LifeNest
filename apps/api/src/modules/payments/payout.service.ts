import { Injectable, Optional } from '@nestjs/common';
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
@Injectable()
export class PayoutService {
  private readonly processedWebhooks = new Set<string>();

  constructor(
    private readonly wallet: WalletService,
    @Optional() private readonly registry: PaymentProviderRegistry = new PaymentProviderRegistry(),
    @Optional() private readonly paystackProvider: PaystackProvider = new PaystackProvider(),
    @Optional() private readonly korapayProvider: KorapayProvider = new KorapayProvider(),
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly audit?: AuditService,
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

  /** Finalize a payout from a provider transfer webhook. Idempotent per eventId. */
  async handlePayoutWebhook(input: PayoutWebhookInput): Promise<{ applied: boolean; payout?: WalletPayout }> {
    const dedupeKey = `${input.provider}:${input.eventId || input.providerReference || input.reference || input.payoutId}`;
    if (this.processedWebhooks.has(dedupeKey)) {
      return { applied: false };
    }
    this.processedWebhooks.add(dedupeKey);

    const payout = this.resolvePayout(input);
    if (!payout) {
      return { applied: false };
    }
    if (payout.status === 'paid' || payout.status === 'failed' || payout.status === 'cancelled') {
      return { applied: false, payout };
    }

    const normalized = `${input.status}`.toLowerCase();
    if (normalized === 'success' || normalized === 'completed') {
      const paid = await this.wallet.transitionPayout({
        payoutId: payout.id,
        status: 'paid',
        providerReference: input.providerReference || payout.providerReference || `${input.provider}-webhook`,
      });
      await this.notify(paid, 'paid');
      return { applied: true, payout: paid };
    }

    const failed = await this.wallet.transitionPayout({
      payoutId: payout.id,
      status: 'failed',
      failureReason: input.failureReason || 'provider_failed',
    });
    await this.notify(failed, 'failed');
    return { applied: true, payout: failed };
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
