import type { OnModuleInit } from '@nestjs/common';
import { Injectable, Optional, ServiceUnavailableException } from '@nestjs/common';
import {
  compactCorrelation,
  logRuntimeEvent,
  type CorrelationIds,
} from '../../common/observability/runtime-logger';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OperationalOutboxService } from '../operational-outbox/operational-outbox.service';
import { RealtimeEventService } from '../realtime';
import {
  WalletAccountType,
  WalletLedgerEntry,
  WalletReversalResult,
  WalletService,
  WalletSettlementReversalResult,
  WalletSettlementResult,
} from '../wallet/wallet.service';
import { KorapayProvider } from './providers/korapay.provider';
import { PaystackProvider } from './providers/paystack.provider';

export type PaymentProviderName = 'paystack' | 'korapay';

export type PaymentPurpose =
  | 'order'
  | 'consultation'
  | 'subscription'
  | 'room_rental'
  | 'tip'
  | 'wallet_topup'
  | 'other';

export type PaymentRecipientType =
  | 'creator'
  | 'professional'
  | 'store'
  | 'storefront'
  | 'customer'
  | 'platform';

export type PaymentStatus =
  | 'initialized'
  | 'paid'
  | 'failed'
  | 'abandoned'
  | 'refunded'
  | 'reversed';

export type WebhookProcessingStatus =
  | 'received'
  | 'processing'
  | 'applied'
  | 'failed'
  | 'retryable';

export interface InitializePaymentInput {
  readonly amount: number;
  readonly provider?: PaymentProviderName;
  readonly currency?: string;
  readonly email?: string;
  readonly callbackUrl?: string;
  readonly webhookUrl?: string;
  readonly purpose?: PaymentPurpose;
  readonly recipientType?: PaymentRecipientType;
  readonly recipientId?: string;
  readonly reference?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface PaymentSplit {
  readonly grossAmount: number;
  readonly platformAmount: number;
  readonly recipientAmount: number;
  readonly platformPercentage: 40;
  readonly recipientPercentage: 60;
}

export interface PaymentReconciliationSettlementBreakdown {
  readonly providerGrossAmount: number;
  readonly principalAmount: number;
  readonly escrowFeeAmount: number;
  readonly platformCommissionAmount: number;
  readonly recipientSettlementAmount: number;
}

export interface PaymentTransaction {
  readonly id: string;
  readonly reference: string;
  readonly provider: PaymentProviderName;
  readonly amount: number;
  readonly currency: string;
  readonly status: PaymentStatus;
  readonly purpose: PaymentPurpose;
  readonly recipientType?: PaymentRecipientType;
  readonly recipientId?: string;
  readonly split: PaymentSplit;
  readonly providerPayload: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface WebhookReceipt {
  readonly key: string;
  readonly provider: PaymentProviderName;
  readonly eventId: string;
  readonly processingStatus: WebhookProcessingStatus;
  readonly firstSeen: boolean;
  readonly duplicate: boolean;
  readonly receivedCount: number;
  readonly duplicateCount: number;
  readonly processingAttempts: number;
  readonly signatureVerified: boolean;
  readonly receivedAt: string;
  readonly lastReceivedAt: string;
  readonly transactionReference?: string;
  readonly providerEvent?: string;
  readonly providerStatus?: string;
  readonly lastError?: string;
  readonly claimedAt?: string;
  readonly leaseUntil?: string;
  readonly appliedAt?: string;
  readonly failedAt?: string;
  readonly payload?: Readonly<Record<string, unknown>>;
}

export interface PaymentWebhookInput {
  readonly provider: PaymentProviderName;
  readonly requestId?: string;
  readonly eventId?: string;
  readonly event?: string;
  readonly reference?: string;
  readonly status?: string;
  readonly payload?: Record<string, unknown>;
  readonly rawPayload?: Buffer | string;
  readonly headers?: Record<string, string | string[] | undefined>;
  readonly signature?: string | string[];
  readonly secret?: string;
}

export interface WebhookSignatureVerification {
  readonly provider: PaymentProviderName;
  readonly required: boolean;
  readonly verified: boolean;
  readonly signatureHeader: string;
  readonly algorithm: 'hmac-sha512' | 'hmac-sha256';
  readonly payloadScope: 'body' | 'data';
  readonly checkedAt: string;
  readonly reason?: 'secret_not_configured' | 'signature_missing' | 'invalid_signature';
}

export interface PaymentWebhookResult {
  readonly accepted: boolean;
  readonly duplicate: boolean;
  readonly reason?:
    | 'invalid_signature'
    | 'provider_payload_invalid'
    | 'provider_reference_missing'
    | 'provider_reference_mismatch'
    | 'provider_currency_missing'
    | 'provider_currency_mismatch'
    | 'provider_amount_missing'
    | 'provider_amount_mismatch'
    | 'provider_identity_mismatch'
    | 'refund_unknown'
    | 'refund_provider_mismatch'
    | 'refund_payment_mismatch'
    | 'refund_amount_mismatch'
    | 'refund_currency_mismatch'
    | string;
  readonly signature: WebhookSignatureVerification;
  readonly receipt?: WebhookReceipt;
  readonly transaction?: PaymentTransaction;
  readonly settlement?: WalletSettlementResult | WalletLedgerEntry;
  readonly reversal?: PaymentReversalAccountingResult;
  readonly refund?: PaymentRefundRecord;
}

export type RefundWebhookOutcome = 'succeeded' | 'failed' | 'processing';

export type ProtectedPaymentSettlementHandler = (
  transaction: PaymentTransaction,
) => Promise<WalletSettlementResult | undefined>;

export type PaymentReversalAccountingResult =
  | WalletReversalResult
  | WalletSettlementReversalResult
  | Readonly<Record<string, unknown>>;

export type ProtectedPaymentReversalHandler = (
  transaction: PaymentTransaction,
  reversalStatus: Extract<PaymentStatus, 'refunded' | 'reversed'>,
) => Promise<PaymentReversalAccountingResult | undefined>;

export interface WebhookReceiptIdempotencyStatus {
  readonly provider: PaymentProviderName;
  readonly eventId: string;
  readonly key: string;
  readonly processed: boolean;
  readonly duplicateWouldBeIgnored: boolean;
  readonly receipt?: WebhookReceipt;
}

export interface WebhookReceiptProviderSummary {
  readonly receiptCount: number;
  readonly duplicateCount: number;
  readonly verifiedSignatureCount: number;
  readonly unverifiedSignatureCount: number;
  readonly retryableCount: number;
  readonly failedCount: number;
}

export interface WebhookReceiptSummary {
  readonly generatedAt: string;
  readonly provider?: PaymentProviderName;
  readonly receiptCount: number;
  readonly duplicateCount: number;
  readonly verifiedSignatureCount: number;
  readonly unverifiedSignatureCount: number;
  readonly retryableCount: number;
  readonly failedCount: number;
  readonly byProvider: Readonly<Record<PaymentProviderName, WebhookReceiptProviderSummary>>;
}

export interface PaymentReconciliationProviderRecord {
  readonly reference: string;
  readonly provider?: PaymentProviderName;
  readonly amount?: number;
  readonly providerGrossAmount?: number;
  readonly principalAmount?: number;
  readonly escrowFeeAmount?: number;
  readonly platformCommissionAmount?: number;
  readonly recipientSettlementAmount?: number;
  readonly currency?: string;
  readonly status?: string;
  readonly fee?: number;
  readonly settledAmount?: number;
  readonly observedAt?: string;
  readonly raw?: Record<string, unknown>;
}

export interface PaymentReconciliationInput {
  readonly provider?: PaymentProviderName;
  readonly status?: PaymentStatus;
  readonly from?: string;
  readonly to?: string;
  readonly providerRecords?: PaymentReconciliationProviderRecord[];
}

export interface PaymentReconciliationReportRecord {
  readonly reference: string;
  readonly provider: PaymentProviderName;
  readonly amount: number;
  readonly currency: string;
  readonly status: PaymentStatus;
  readonly split: PaymentSplit;
  readonly settlementBreakdown?: PaymentReconciliationSettlementBreakdown;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface PaymentReconciliationMismatch {
  readonly reference: string;
  readonly field: 'provider' | 'amount' | 'currency' | 'status';
  readonly local?: string | number;
  readonly provider?: string | number;
}

export interface PaymentReconciliationReport {
  readonly id: string;
  readonly generatedAt: string;
  readonly filters: {
    readonly provider?: PaymentProviderName;
    readonly status?: PaymentStatus;
    readonly from?: string;
    readonly to?: string;
  };
  readonly transactionCount: number;
  readonly providerRecordCount: number;
  readonly totals: {
    readonly grossAmount: number;
    readonly platformAmount: number;
    readonly recipientAmount: number;
  };
  readonly settlementTotals?: PaymentReconciliationSettlementBreakdown;
  readonly byStatus: Readonly<Record<PaymentStatus, number>>;
  readonly byProvider: Readonly<
    Record<
      PaymentProviderName,
      {
        readonly count: number;
        readonly grossAmount: number;
        readonly platformAmount: number;
        readonly recipientAmount: number;
        readonly settlementTotals?: PaymentReconciliationSettlementBreakdown;
      }
    >
  >;
  readonly missingProviderRecords: ReadonlyArray<string>;
  readonly unmatchedProviderRecords: ReadonlyArray<PaymentReconciliationProviderRecord>;
  readonly mismatches: ReadonlyArray<PaymentReconciliationMismatch>;
  readonly records: ReadonlyArray<PaymentReconciliationReportRecord>;
}

interface ProviderClient {
  initializeTransaction(input: {
    readonly amount: number;
    readonly currency: string;
    readonly reference: string;
    readonly email?: string;
    readonly callbackUrl?: string;
    readonly webhookUrl?: string;
    readonly metadata?: Record<string, unknown>;
  }): Readonly<Record<string, unknown>>;
  initializeTransactionLive?(input: {
    readonly amount: number;
    readonly currency: string;
    readonly reference: string;
    readonly email?: string;
    readonly callbackUrl?: string;
    readonly webhookUrl?: string;
    readonly metadata?: Record<string, unknown>;
  }): Promise<Readonly<Record<string, unknown>>>;
  createRefund?(input: {
    readonly transaction: string;
    readonly amount?: number;
    readonly currency?: string;
    readonly reason?: string;
    readonly reference?: string;
    readonly customerNote?: string;
    readonly merchantNote?: string;
  }): Promise<Readonly<Record<string, unknown>>>;
  fetchRefund?(input: {
    readonly reference?: string;
    readonly id?: string | number;
  }): Promise<Readonly<Record<string, unknown>>>;
  verifyTransaction?(reference: string): Promise<unknown>;
}

export type RefundStatus = 'pending' | 'processing' | 'succeeded' | 'failed';

export interface InitiateRefundInput {
  readonly paymentReference: string;
  readonly idempotencyKey: string;
  readonly amount?: number;
  readonly reason?: string;
  readonly requestedByUserId?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface PaymentRefundRecord {
  readonly id: string;
  readonly refundReference: string;
  readonly idempotencyKey: string;
  readonly paymentReference: string;
  readonly paymentTransactionId?: string;
  readonly provider: PaymentProviderName;
  readonly amount: number;
  readonly currency: string;
  readonly status: RefundStatus;
  readonly reason?: string;
  readonly providerRefundId?: string;
  readonly providerPayload?: Readonly<Record<string, unknown>>;
  readonly requestedByUserId?: string;
  readonly failureReason?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface PaymentRefundAccounting {
  readonly paymentReference: string;
  readonly paymentAmount: number;
  readonly currency: string;
  readonly committedAmount: number;
  readonly succeededAmount: number;
  readonly pendingAmount: number;
  readonly remainingAmount: number;
  readonly refunds: ReadonlyArray<PaymentRefundRecord>;
}

const ALLOWED_PROVIDERS: PaymentProviderName[] = ['paystack', 'korapay'];
const PAYMENT_STATUSES: PaymentStatus[] = [
  'initialized',
  'paid',
  'failed',
  'abandoned',
  'refunded',
  'reversed',
];
const WEBHOOK_INBOX_LEASE_MS = Number(process.env.PAYMENT_WEBHOOK_INBOX_LEASE_MS ?? 5 * 60_000);

@Injectable()
export class PaymentService implements OnModuleInit {
  private readonly paystackProvider = new PaystackProvider();
  private readonly korapayProvider = new KorapayProvider();
  private readonly transactions = new Map<string, PaymentTransaction>();
  private readonly webhookReceipts = new Map<string, WebhookReceipt>();
  private readonly reconciliationReports = new Map<string, PaymentReconciliationReport>();
  private readonly refundsByReference = new Map<string, PaymentRefundRecord>();
  private readonly refundsByIdempotency = new Map<string, PaymentRefundRecord>();
  private protectedSettlementHandler?: ProtectedPaymentSettlementHandler;
  private protectedReversalHandler?: ProtectedPaymentReversalHandler;
  private consultationPaidHandler?: (consultationId: string) => void | Promise<void>;
  private storefrontPaidHandler?: (proof: {
    readonly orderId?: string;
    readonly paymentReference: string;
    readonly settled: true;
    readonly amount: number;
    readonly currency: string;
    readonly recipientId?: string;
    readonly customerId?: string;
  }) => void | Promise<void>;

  constructor(
    private readonly wallet?: WalletService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly outbox?: OperationalOutboxService,
    @Optional() private readonly realtime?: RealtimeEventService,
  ) {}

  async onModuleInit() {
    await this.hydrateFromPrisma().catch(() => undefined);
  }

  calculatePlatformCommission(amount: number): number {
    this.assertPositiveAmount(amount);
    return this.roundMoney(amount * 0.4);
  }

  registerProtectedSettlementHandler(handler: ProtectedPaymentSettlementHandler): void {
    this.protectedSettlementHandler = handler;
  }

  registerProtectedReversalHandler(handler: ProtectedPaymentReversalHandler): void {
    this.protectedReversalHandler = handler;
  }

  registerConsultationPaidHandler(handler: (consultationId: string) => void | Promise<void>): void {
    this.consultationPaidHandler = handler;
  }

  registerStorefrontPaidHandler(
    handler: (proof: {
      readonly orderId?: string;
      readonly paymentReference: string;
      readonly settled: true;
      readonly amount: number;
      readonly currency: string;
      readonly recipientId?: string;
      readonly customerId?: string;
    }) => void | Promise<void>,
  ): void {
    this.storefrontPaidHandler = handler;
  }

  calculateHostRevenue(amount: number): number {
    this.assertPositiveAmount(amount);
    return this.roundMoney(amount * 0.6);
  }

  calculateSplit(amount: number): PaymentSplit {
    this.assertPositiveAmount(amount);

    const grossAmount = this.roundMoney(amount);
    const platformAmount = this.calculatePlatformCommission(grossAmount);
    const recipientAmount = this.roundMoney(grossAmount - platformAmount);
    const split = Object.freeze({
      grossAmount,
      platformAmount,
      recipientAmount,
      platformPercentage: 40 as const,
      recipientPercentage: 60 as const,
    });

    this.assertFortySixtySplit(split);

    return split;
  }

  initializeTransaction(amount: number): PaymentTransaction;
  initializeTransaction(input: InitializePaymentInput): PaymentTransaction;
  initializeTransaction(input: number | InitializePaymentInput): PaymentTransaction {
    const request = this.normalizeInitializeInput(input);

    this.assertStoresCannotReceiveTips(request.purpose, request.recipientType);

    const provider = this.assertAllowedProvider(request.provider || 'paystack');
    const reference = this.normalizeReference(request.reference || this.generateTransactionReference());
    const currency = this.normalizeCurrency(request.currency);
    const amount = this.roundMoney(request.amount);
    const purpose = request.purpose || 'other';
    const existing = this.transactions.get(reference);

    if (existing) {
      this.assertSameTransactionIntent(existing, {
        amount,
        provider,
        currency,
        purpose,
        recipientType: request.recipientType,
        recipientId: request.recipientId,
      });

      return this.cloneTransaction(existing);
    }

    const split = this.calculateSplit(amount);
    const providerPayload = this.providerFor(provider).initializeTransaction({
      amount,
      currency,
      reference,
      email: request.email,
      callbackUrl: request.callbackUrl,
      metadata: request.metadata,
    });
    const now = new Date().toISOString();
    const transaction = Object.freeze({
      id: this.createId('payment'),
      reference,
      provider,
      amount,
      currency,
      status: 'initialized' as const,
      purpose,
      recipientType: request.recipientType,
      recipientId: request.recipientId,
      split,
      providerPayload,
      createdAt: now,
      updatedAt: now,
      metadata: request.metadata ? Object.freeze({ ...request.metadata }) : undefined,
    });

    this.transactions.set(reference, transaction);
    void this.persistPaymentTransaction(transaction).catch(() => undefined);
    void this.emitPaymentOutbox('intent.created', transaction.id, {
      reference: transaction.reference,
      provider: transaction.provider,
      amount: transaction.amount,
      currency: transaction.currency,
      purpose: transaction.purpose,
      recipientType: transaction.recipientType,
      recipientId: transaction.recipientId,
      status: transaction.status,
    }, `payment:${transaction.reference}:intent_created`).catch(() => undefined);
    this.audit?.log({
      actorId: this.metadataString(transaction.metadata?.userId),
      action: 'payment.intent.created',
      entityType: 'payment',
      entityId: transaction.id,
      metadata: {
        reference: transaction.reference,
        provider: transaction.provider,
        amount: transaction.amount,
        currency: transaction.currency,
        purpose: transaction.purpose,
        recipientType: transaction.recipientType,
        recipientId: transaction.recipientId,
        status: transaction.status,
      },
    });

    return this.cloneTransaction(transaction);
  }

  initializePayment(input: InitializePaymentInput): PaymentTransaction {
    return this.initializeTransaction(input);
  }

  async initializePaymentProviderBacked(input: InitializePaymentInput): Promise<PaymentTransaction> {
    const request = this.normalizeInitializeInput(input);

    this.assertStoresCannotReceiveTips(request.purpose, request.recipientType);

    const provider = this.assertAllowedProvider(request.provider || 'paystack');
    const reference = this.normalizeReference(request.reference || this.generateTransactionReference());
    const currency = this.normalizeCurrency(request.currency);
    const amount = this.roundMoney(request.amount);
    const purpose = request.purpose || 'other';
    const existingInMemory = this.transactions.get(reference);
    const existingPersisted = existingInMemory
      ? undefined
      : await this.findPersistedPaymentTransaction(reference);
    const existing = existingInMemory || (existingPersisted
      ? this.transactionFromPrisma(existingPersisted)
      : undefined);

    if (existing) {
      this.assertSameTransactionIntent(existing, {
        amount,
        provider,
        currency,
        purpose,
        recipientType: request.recipientType,
        recipientId: request.recipientId,
      });

      this.transactions.set(existing.reference, existing);
      return this.cloneTransaction(existing);
    }

    const providerClient = this.providerFor(provider);
    if (!providerClient.initializeTransactionLive) {
      throw this.paymentProviderUnavailable(
        new Error('Live payment initialization is not available'),
      );
    }
    let providerPayload: Readonly<Record<string, unknown>>;
    try {
      providerPayload = await providerClient.initializeTransactionLive({
        amount,
        currency,
        reference,
        email: request.email,
        callbackUrl: request.callbackUrl,
        webhookUrl: request.webhookUrl || this.defaultWebhookUrl(provider),
        metadata: request.metadata,
      });
    } catch (error) {
      if (error instanceof ServiceUnavailableException) {
        throw error;
      }
      throw this.paymentProviderUnavailable(error);
    }
    const transaction = this.createInitializedTransaction({
      provider,
      reference,
      amount,
      currency,
      purpose,
      recipientType: request.recipientType,
      recipientId: request.recipientId,
      split: this.calculateSplit(amount),
      providerPayload,
      metadata: request.metadata,
    });

    this.transactions.set(reference, transaction);
    await this.persistPaymentTransaction(transaction);
    await this.emitPaymentOutbox('intent.created', transaction.id, {
      reference: transaction.reference,
      provider: transaction.provider,
      amount: transaction.amount,
      currency: transaction.currency,
      purpose: transaction.purpose,
      recipientType: transaction.recipientType,
      recipientId: transaction.recipientId,
      status: transaction.status,
      providerExecution: transaction.providerPayload.providerExecution,
    }, `payment:${transaction.reference}:intent_created`);
    this.audit?.log({
      actorId: this.metadataString(transaction.metadata?.userId),
      action: 'payment.intent.created',
      entityType: 'payment',
      entityId: transaction.id,
      metadata: {
        reference: transaction.reference,
        provider: transaction.provider,
        amount: transaction.amount,
        currency: transaction.currency,
        purpose: transaction.purpose,
        recipientType: transaction.recipientType,
        recipientId: transaction.recipientId,
        status: transaction.status,
        providerExecution: transaction.providerPayload.providerExecution,
      },
    });

    return this.cloneTransaction(transaction);
  }

  getTransaction(reference: string): PaymentTransaction | undefined {
    const transaction = this.transactions.get(this.normalizeReference(reference));
    return transaction ? this.cloneTransaction(transaction) : undefined;
  }

  async getTransactionResolved(reference: string): Promise<PaymentTransaction | undefined> {
    const existing = this.getTransaction(reference);
    if (existing) {
      return existing;
    }

    await this.hydrateTransactionFromPrisma(reference).catch(() => undefined);
    return this.getTransaction(reference);
  }

  /**
   * Ask the provider whether an existing intent is paid.
   * Missing secrets leave the stored status unchanged and do not credit a wallet.
   */
  async refreshPaymentStatus(reference: string): Promise<{
    readonly transaction?: PaymentTransaction;
    readonly providerCheck: 'live' | 'unavailable' | 'not_confirmed';
    readonly walletCredited: boolean;
    readonly reason?: string;
  }> {
    const existing = await this.getTransactionResolved(reference);
    if (!existing) {
      return {
        providerCheck: 'not_confirmed',
        walletCredited: false,
        reason: 'not_found',
      };
    }

    let verified: unknown;
    try {
      const client = this.providerFor(existing.provider);
      if (!client.verifyTransaction) {
        return {
          transaction: existing,
          providerCheck: 'unavailable',
          walletCredited: false,
          reason: 'verify_unavailable',
        };
      }
      verified = await client.verifyTransaction(existing.reference);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const secretMissing = /SECRET_KEY is required|required for live/i.test(message);
      return {
        transaction: existing,
        providerCheck: 'unavailable',
        walletCredited: false,
        reason: secretMissing ? 'provider_secret_missing' : 'provider_unavailable',
      };
    }

    const nextStatus = this.statusFromProviderVerify(verified);
    if (!nextStatus) {
      return {
        transaction: existing,
        providerCheck: 'not_confirmed',
        walletCredited: false,
        reason: 'provider_status_unconfirmed',
      };
    }

    const mismatch = this.providerVerifyMismatch(existing, verified);
    if (mismatch) {
      return {
        transaction: existing,
        providerCheck: 'not_confirmed',
        walletCredited: false,
        reason: mismatch,
      };
    }

    const transaction =
      nextStatus === existing.status
        ? existing
        : (await this.applyWebhookStatus(existing.reference, nextStatus)) || existing;
    if (transaction.status !== 'paid') {
      return {
        transaction,
        providerCheck: 'live',
        walletCredited: false,
        reason: transaction.status,
      };
    }

    const settlement = await this.settlePaidTransaction(transaction);
    return {
      transaction,
      providerCheck: 'live',
      walletCredited: this.isCustomerWalletCredit(settlement),
      reason: nextStatus === existing.status ? 'unchanged' : 'paid',
    };
  }

  listTransactions(input: PaymentReconciliationInput = {}): ReadonlyArray<PaymentTransaction> {
    const provider = input.provider ? this.assertAllowedProvider(input.provider) : undefined;
    const transactions = Array.from(this.transactions.values()).filter((transaction) => {
      return (
        (!provider || transaction.provider === provider) &&
        (!input.status || transaction.status === input.status) &&
        this.isWithinDateRange(transaction.createdAt, input.from, input.to)
      );
    });

    return Object.freeze(transactions.map((transaction) => this.cloneTransaction(transaction)));
  }

  async listTransactionsResolved(
    input: PaymentReconciliationInput = {},
  ): Promise<ReadonlyArray<PaymentTransaction>> {
    await this.hydrateMissingTransactionsFromPrisma().catch(() => undefined);
    return this.listTransactions(input);
  }

  async processWebhook(input: PaymentWebhookInput): Promise<PaymentWebhookResult> {
    const provider = this.assertAllowedProvider(input.provider);
    const payload = input.payload || {};
    const event = input.event || this.extractWebhookEvent(payload);
    const reference = input.reference || this.extractWebhookReference(payload, event);
    const eventId = this.resolveWebhookEventId(input.eventId, payload, reference, event);
    const signature = this.verifyWebhookSignature({
      provider,
      payload: input.rawPayload ?? payload,
      headers: input.headers,
      signature: input.signature,
      secret: input.secret,
    });
    const correlation = compactCorrelation({
      requestId: input.requestId,
      webhookEventId: eventId,
      transactionId: reference,
    });

    logRuntimeEvent({
      event: 'payment.webhook.received',
      correlation,
      metadata: {
        provider,
        eventId,
        event,
        reference,
        status: input.status || this.extractWebhookStatus(payload),
        signatureRequired: signature.required,
        signatureVerified: signature.verified,
      },
    });

    if (signature.required && !signature.verified) {
      logRuntimeEvent({
        level: 'warn',
        event: 'payment.webhook.invalid_signature',
        correlation,
        metadata: {
          provider,
          eventId,
          event,
          reference,
          reason: signature.reason,
        },
      });
      this.audit?.log({
        action: 'payment.webhook.invalid_signature',
        entityType: 'payment_webhook',
        entityId: eventId,
        metadata: {
          ...correlation,
          provider,
          eventId,
          reference,
          reason: signature.reason,
        },
      });
      await this.emitPaymentOutbox('webhook.invalid_signature', eventId, {
        ...correlation,
        provider,
        eventId,
        reference,
        reason: signature.reason,
      }, `payment:webhook:${provider}:${eventId}:invalid_signature`);
      return Object.freeze({
        accepted: false,
        duplicate: false,
        reason: 'invalid_signature' as const,
        signature,
        transaction: reference ? this.getTransaction(reference) : undefined,
      });
    }

    const incomingStatus = this.normalizePaymentStatus(
      input.status || this.extractWebhookStatus(payload),
      event,
    );
    const inboxClaim = await this.claimWebhookForProcessing({
      provider,
      eventId,
      payload,
      signatureVerified: signature.verified,
      reference,
      event,
      providerStatus: input.status || this.extractWebhookStatus(payload),
    });
    const receipt = inboxClaim.receipt;

    if (!inboxClaim.shouldProcess) {
      logRuntimeEvent({
        level: 'warn',
        event: 'payment.webhook.duplicate_suppressed',
        correlation,
        metadata: {
          provider,
          eventId,
          event,
          reference,
          receivedCount: receipt.receivedCount,
          duplicateCount: receipt.duplicateCount,
          processingStatus: receipt.processingStatus,
          leaseUntil: receipt.leaseUntil,
        },
      });
      this.audit?.log({
        action: 'payment.webhook.duplicate',
        entityType: 'payment_webhook',
        entityId: receipt.key,
        metadata: {
          ...correlation,
          provider,
          eventId,
          reference,
          receivedCount: receipt.receivedCount,
          duplicateCount: receipt.duplicateCount,
          signatureVerified: receipt.signatureVerified,
          processingStatus: receipt.processingStatus,
          leaseUntil: receipt.leaseUntil,
        },
      });
      await this.emitPaymentOutbox('webhook.duplicate', receipt.key, {
        ...correlation,
        provider,
        eventId,
        reference,
        receivedCount: receipt.receivedCount,
        duplicateCount: receipt.duplicateCount,
        processingStatus: receipt.processingStatus,
        leaseUntil: receipt.leaseUntil,
      }, `payment:webhook:${receipt.key}:duplicate:${receipt.receivedCount}`);
      return Object.freeze({
        accepted: false,
        duplicate: true,
        signature,
        receipt,
        transaction: reference ? this.getTransaction(reference) : undefined,
      });
    }

    try {
      const refundOutcome = this.classifyRefundWebhookEvent(
        event,
        input.status || this.extractWebhookStatus(payload),
      );
      if (refundOutcome) {
        return await this.processRefundWebhook({
          provider,
          event,
          eventId,
          reference,
          payload,
          receipt,
          signature,
          correlation,
          refundOutcome,
          duplicate: inboxClaim.duplicate,
        });
      }

      if (reference && incomingStatus === 'paid') {
        const local = await this.getTransactionResolved(reference);
        if (!local) {
          throw new Error(`Payment transaction ${reference} not found for webhook ${receipt.key}`);
        }
        const identityMismatch =
          local.provider !== provider ? ('provider_identity_mismatch' as const) : undefined;
        const mismatch =
          identityMismatch ||
          this.providerVerifyMismatch(local, this.webhookVerifyBody(payload, provider));
        if (mismatch) {
          logRuntimeEvent({
            level: 'warn',
            event: 'payment.webhook.business_mismatch',
            correlation,
            metadata: {
              provider,
              eventId,
              event,
              reference,
              localProvider: local.provider,
              reason: mismatch,
            },
          });
          this.audit?.log({
            action: 'payment.webhook.business_mismatch',
            entityType: 'payment_webhook',
            entityId: eventId,
            metadata: {
              ...correlation,
              provider,
              eventId,
              reference,
              localProvider: local.provider,
              reason: mismatch,
            },
          });
          await this.markWebhookFailed(receipt, new Error(mismatch));
          return Object.freeze({
            accepted: false,
            duplicate: false,
            reason: mismatch,
            signature,
            receipt,
            transaction: local,
          });
        }
      }

      const transaction = reference
        ? await this.applyWebhookStatus(reference, incomingStatus)
        : undefined;
      if (reference && !transaction) {
        throw new Error(`Payment transaction ${reference} not found for webhook ${receipt.key}`);
      }
      const settlement = transaction ? await this.settlePaidTransaction(transaction) : undefined;
      const reversal = transaction
        ? await this.reverseSettledTransaction(transaction, incomingStatus)
        : undefined;
      const appliedReceipt = await this.markWebhookApplied(receipt, transaction);
      const appliedCorrelation = compactCorrelation({
        ...correlation,
        transactionId: transaction?.id || reference,
      });
      logRuntimeEvent({
        event: 'payment.webhook.processed',
        correlation: appliedCorrelation,
        metadata: {
          provider,
          eventId,
          event,
          reference,
          transactionId: transaction?.id,
          paymentStatus: transaction?.status,
          processingStatus: appliedReceipt.processingStatus,
          processingAttempts: appliedReceipt.processingAttempts,
          settled: Boolean(settlement),
          reversed: Boolean(reversal),
        },
      });
      this.audit?.log({
        action: 'payment.webhook.accepted',
        entityType: 'payment_webhook',
        entityId: receipt.key,
        metadata: {
          ...appliedCorrelation,
          provider,
          eventId,
          reference,
          transactionId: transaction?.id,
          paymentStatus: transaction?.status,
          signatureVerified: receipt.signatureVerified,
          processingStatus: appliedReceipt.processingStatus,
          processingAttempts: appliedReceipt.processingAttempts,
          settled: Boolean(settlement),
          reversed: Boolean(reversal),
        },
      });
      await this.emitPaymentOutbox('webhook.accepted', receipt.key, {
        ...appliedCorrelation,
        provider,
        eventId,
        reference,
        transactionId: transaction?.id,
        paymentStatus: transaction?.status,
        processingStatus: appliedReceipt.processingStatus,
        processingAttempts: appliedReceipt.processingAttempts,
        settled: Boolean(settlement),
        reversed: Boolean(reversal),
      }, `payment:webhook:${receipt.key}:accepted:${appliedReceipt.processingAttempts}`);

      return Object.freeze({
        accepted: true,
        duplicate: inboxClaim.duplicate,
        signature,
        receipt: appliedReceipt,
        transaction,
        settlement,
        reversal,
      });
    } catch (error) {
      logRuntimeEvent({
        level: 'error',
        event: 'payment.webhook.processing_failed',
        correlation,
        metadata: {
          provider,
          eventId,
          event,
          reference,
          processingAttempts: receipt.processingAttempts,
        },
        error,
      });
      await this.markWebhookFailed(receipt, error);
      throw error;
    }
  }

  verifyWebhookSignature(input: {
    readonly provider: PaymentProviderName;
    readonly payload: Buffer | string | Record<string, unknown>;
    readonly headers?: Record<string, string | string[] | undefined>;
    readonly signature?: string | string[];
    readonly secret?: string;
  }): WebhookSignatureVerification {
    const provider = this.assertAllowedProvider(input.provider);
    const required = true;
    const algorithm = provider === 'paystack' ? 'hmac-sha512' : 'hmac-sha256';
    const payloadScope = provider === 'paystack' ? 'body' : 'data';

    if (provider === 'paystack') {
      const modernHeader =
        this.headerValue(input.headers, 'paystack-signature') ||
        this.headerValue(input.headers, 'Paystack-Signature');
      const legacySignature =
        input.signature || this.headerValue(input.headers, 'x-paystack-signature');
      const modernSecret = (process.env.PAYSTACK_WEBHOOK_SECRET || '').trim();
      const legacySecret = (process.env.PAYSTACK_SECRET_KEY || '').trim();

      if (modernHeader) {
        if (!modernSecret) {
          return Object.freeze({
            provider,
            required,
            verified: false,
            signatureHeader: 'paystack-signature',
            algorithm,
            payloadScope,
            checkedAt: new Date().toISOString(),
            reason: 'secret_not_configured' as const,
          });
        }
        const verified = this.paystackProvider.verifyWebhookSignature({
          payload: input.payload,
          signedHeader: modernHeader,
          secret: modernSecret,
        });
        return Object.freeze({
          provider,
          required,
          verified,
          signatureHeader: 'paystack-signature',
          algorithm,
          payloadScope,
          checkedAt: new Date().toISOString(),
          reason: verified ? undefined : ('invalid_signature' as const),
        });
      }

      // Legacy HMAC must use the API secret key, never a whsec_ signing secret.
      const secret = (input.secret || legacySecret).trim();
      if (!secret || secret.startsWith('whsec_')) {
        return Object.freeze({
          provider,
          required,
          verified: false,
          signatureHeader: 'x-paystack-signature',
          algorithm,
          payloadScope,
          checkedAt: new Date().toISOString(),
          reason: 'secret_not_configured' as const,
        });
      }

      if (!legacySignature) {
        return Object.freeze({
          provider,
          required,
          verified: false,
          signatureHeader: 'x-paystack-signature',
          algorithm,
          payloadScope,
          checkedAt: new Date().toISOString(),
          reason: 'signature_missing' as const,
        });
      }

      const verified = this.paystackProvider.verifyWebhookSignature({
        payload: input.payload,
        signature: legacySignature,
        secret,
      });
      return Object.freeze({
        provider,
        required,
        verified,
        signatureHeader: 'x-paystack-signature',
        algorithm,
        payloadScope,
        checkedAt: new Date().toISOString(),
        reason: verified ? undefined : ('invalid_signature' as const),
      });
    }

    const signatureHeader = this.signatureHeaderFor(provider);
    const signature = input.signature || this.headerValue(input.headers, signatureHeader);
    const secret = input.secret || this.webhookSecretFor(provider);

    if (!secret) {
      return Object.freeze({
        provider,
        required,
        verified: false,
        signatureHeader,
        algorithm,
        payloadScope,
        checkedAt: new Date().toISOString(),
        reason: 'secret_not_configured' as const,
      });
    }

    if (!signature) {
      return Object.freeze({
        provider,
        required,
        verified: false,
        signatureHeader,
        algorithm,
        payloadScope,
        checkedAt: new Date().toISOString(),
        reason: 'signature_missing' as const,
      });
    }

    const verified = this.korapayProvider.verifyWebhookSignature({
      payload: input.payload,
      signature,
      secret,
    });

    return Object.freeze({
      provider,
      required,
      verified,
      signatureHeader,
      algorithm,
      payloadScope,
      checkedAt: new Date().toISOString(),
      reason: verified ? undefined : ('invalid_signature' as const),
    });
  }

  rememberWebhook(
    provider: PaymentProviderName,
    eventId: string,
    payload?: Record<string, unknown>,
    signatureVerified = false,
  ): WebhookReceipt {
    const key = this.webhookKey(provider, eventId);
    const existing = this.webhookReceipts.get(key);

    if (existing) {
      const duplicateCount = (existing.duplicateCount || 0) + 1;
      const receivedCount = (existing.receivedCount || 1) + 1;
      const lastReceivedAt = new Date().toISOString();
      const stored = Object.freeze({
        ...existing,
        firstSeen: true,
        duplicate: false,
        receivedCount,
        duplicateCount,
        lastReceivedAt,
      });

      this.webhookReceipts.set(key, stored);
      void this.persistWebhookReceipt(stored).catch(() => undefined);

      return Object.freeze({
        ...stored,
        firstSeen: false,
        duplicate: true,
      });
    }

    const receivedAt = new Date().toISOString();
    const receipt = Object.freeze({
      key,
      provider: this.assertAllowedProvider(provider),
      eventId,
      processingStatus: 'processing' as const,
      firstSeen: true,
      duplicate: false,
      receivedCount: 1,
      duplicateCount: 0,
      processingAttempts: 1,
      signatureVerified,
      receivedAt,
      lastReceivedAt: receivedAt,
      payload: payload ? Object.freeze({ ...payload }) : undefined,
    });

    this.webhookReceipts.set(key, receipt);
    void this.persistWebhookReceipt(receipt).catch(() => undefined);

    return receipt;
  }

  hasProcessedWebhook(provider: PaymentProviderName, eventId: string): boolean {
    return this.webhookReceipts.has(this.webhookKey(provider, eventId));
  }

  private async claimWebhookForProcessing(input: {
    readonly provider: PaymentProviderName;
    readonly eventId: string;
    readonly payload?: Record<string, unknown>;
    readonly signatureVerified: boolean;
    readonly reference?: string;
    readonly event?: string;
    readonly providerStatus?: string;
  }): Promise<{
    readonly receipt: WebhookReceipt;
    readonly shouldProcess: boolean;
    readonly duplicate: boolean;
  }> {
    const model = this.prisma?.paymentWebhookReceipt;
    const key = this.webhookKey(input.provider, input.eventId);

    if (!model?.findUnique || !model?.create || !model?.update || !model?.updateMany) {
      const receipt = this.rememberWebhook(
        input.provider,
        input.eventId,
        input.payload,
        input.signatureVerified,
      );
      const shouldProcess =
        !receipt.duplicate ||
        receipt.processingStatus === 'retryable' ||
        receipt.processingStatus === 'failed';
      return {
        receipt,
        shouldProcess,
        duplicate: receipt.duplicate,
      };
    }

    const now = new Date();
    const leaseUntil = new Date(now.getTime() + WEBHOOK_INBOX_LEASE_MS);
    const existing = await model.findUnique({ where: { key } });

    if (!existing) {
      try {
        const created = await model.create({
          data: {
            provider: input.provider as any,
            eventId: input.eventId,
            key,
            processingStatus: 'processing' as any,
            transactionReference: input.reference,
            providerEvent: input.event,
            providerStatus: input.providerStatus,
            receivedCount: 1,
            duplicateCount: 0,
            processingAttempts: 1,
            signatureVerified: input.signatureVerified,
            payload: input.payload ? this.jsonObject(input.payload) : undefined,
            claimedAt: now,
            leaseUntil,
            firstReceivedAt: now,
            lastReceivedAt: now,
          },
        });
        const receipt = this.webhookReceiptFromPrisma(created);
        this.webhookReceipts.set(receipt.key, receipt);
        return { receipt, shouldProcess: true, duplicate: false };
      } catch (error) {
        if (!this.isUniqueConstraintError(error)) {
          throw error;
        }
      }
    }

    const latestExisting = existing
      ? existing
      : await model.findUnique({ where: { key } });
    if (!latestExisting) {
      throw new Error(`Webhook receipt claim conflict for ${key}`);
    }

    const existingReceipt = this.webhookReceiptFromPrisma(latestExisting);
    const duplicateCount = existingReceipt.duplicateCount + 1;
    const receivedCount = existingReceipt.receivedCount + 1;
    const canResume =
      existingReceipt.processingStatus === 'received' ||
      existingReceipt.processingStatus === 'retryable' ||
      existingReceipt.processingStatus === 'failed' ||
      (existingReceipt.processingStatus === 'processing' &&
        (!existingReceipt.leaseUntil || Date.parse(existingReceipt.leaseUntil) <= now.getTime()));

    if (!canResume) {
      const updated = await model.update({
        where: { key },
        data: {
          receivedCount: { increment: 1 },
          duplicateCount: { increment: 1 },
          signatureVerified: existingReceipt.signatureVerified || input.signatureVerified,
          lastReceivedAt: now,
        },
      });
      const receipt = this.webhookReceiptFromPrisma(updated);
      this.webhookReceipts.set(receipt.key, receipt);
      return { receipt: Object.freeze({ ...receipt, duplicate: true }), shouldProcess: false, duplicate: true };
    }

    const claimed = await model.updateMany({
      where: {
        key,
        OR: [
          { processingStatus: 'received' as any },
          { processingStatus: 'retryable' as any },
          { processingStatus: 'failed' as any },
          {
            processingStatus: 'processing' as any,
            OR: [
              { leaseUntil: null },
              { leaseUntil: { lte: now } },
            ],
          },
        ],
      },
      data: {
        processingStatus: 'processing' as any,
        transactionReference: input.reference || existingReceipt.transactionReference,
        providerEvent: input.event || existingReceipt.providerEvent,
        providerStatus: input.providerStatus || existingReceipt.providerStatus,
        receivedCount,
        duplicateCount,
        processingAttempts: existingReceipt.processingAttempts + 1,
        signatureVerified: existingReceipt.signatureVerified || input.signatureVerified,
        payload: input.payload ? this.jsonObject(input.payload) : latestExisting.payload,
        claimedAt: now,
        leaseUntil,
        lastError: null,
        lastReceivedAt: now,
      },
    });

    if (claimed.count !== 1) {
      const current = await model.update({
        where: { key },
        data: {
          receivedCount: { increment: 1 },
          duplicateCount: { increment: 1 },
          signatureVerified: existingReceipt.signatureVerified || input.signatureVerified,
          lastReceivedAt: now,
        },
      });
      const receipt = this.webhookReceiptFromPrisma(current);
      this.webhookReceipts.set(receipt.key, receipt);
      return { receipt: Object.freeze({ ...receipt, duplicate: true }), shouldProcess: false, duplicate: true };
    }

    const updated = await model.findUnique({ where: { key } });
    if (!updated) {
      throw new Error(`Webhook receipt claim disappeared for ${key}`);
    }
    const receipt = this.webhookReceiptFromPrisma(updated);
    this.webhookReceipts.set(receipt.key, receipt);
    return { receipt: Object.freeze({ ...receipt, duplicate: true }), shouldProcess: true, duplicate: true };
  }

  private async markWebhookApplied(
    receipt: WebhookReceipt,
    transaction?: PaymentTransaction,
  ): Promise<WebhookReceipt> {
    const appliedAt = new Date().toISOString();
    const updated: WebhookReceipt = Object.freeze({
      ...receipt,
      processingStatus: 'applied',
      transactionReference: transaction?.reference || receipt.transactionReference,
      appliedAt,
      leaseUntil: undefined,
      lastError: undefined,
    });

    const model = this.prisma?.paymentWebhookReceipt;
    if (model?.updateMany && model?.findUnique && receipt.claimedAt) {
      const result = await model.updateMany({
        where: {
          key: receipt.key,
          processingStatus: 'processing' as any,
          claimedAt: new Date(receipt.claimedAt),
        },
        data: {
          processingStatus: 'applied' as any,
          transactionReference: transaction?.reference || receipt.transactionReference,
          appliedAt: new Date(appliedAt),
          leaseUntil: null,
          lastError: null,
        },
      });
      const row = await model.findUnique({ where: { key: receipt.key } });
      const persisted = row ? this.webhookReceiptFromPrisma(row) : updated;
      this.webhookReceipts.set(persisted.key, persisted);
      if (result.count !== 1) {
        this.audit?.log({
          action: 'payment.webhook.claim_lost',
          entityType: 'payment_webhook',
          entityId: receipt.key,
          metadata: {
            provider: receipt.provider,
            eventId: receipt.eventId,
            claimedAt: receipt.claimedAt,
            attemptedStatus: 'applied',
            currentStatus: persisted.processingStatus,
          },
        });
      }
      return persisted;
    }

    this.webhookReceipts.set(updated.key, updated);
    await this.persistWebhookReceipt(updated);
    return updated;
  }

  private async markWebhookFailed(
    receipt: WebhookReceipt,
    error: unknown,
  ): Promise<WebhookReceipt> {
    const failedAt = new Date().toISOString();
    const updated: WebhookReceipt = Object.freeze({
      ...receipt,
      processingStatus: 'retryable',
      failedAt,
      leaseUntil: undefined,
      lastError: error instanceof Error ? error.message : String(error),
    });

    const model = this.prisma?.paymentWebhookReceipt;
    if (model?.updateMany && model?.findUnique && receipt.claimedAt) {
      const result = await model.updateMany({
        where: {
          key: receipt.key,
          processingStatus: 'processing' as any,
          claimedAt: new Date(receipt.claimedAt),
        },
        data: {
          processingStatus: 'retryable' as any,
          failedAt: new Date(failedAt),
          leaseUntil: null,
          lastError: updated.lastError,
        },
      });
      const row = await model.findUnique({ where: { key: receipt.key } });
      const persisted = row ? this.webhookReceiptFromPrisma(row) : updated;
      this.webhookReceipts.set(persisted.key, persisted);
      if (result.count !== 1) {
        this.audit?.log({
          action: 'payment.webhook.claim_lost',
          entityType: 'payment_webhook',
          entityId: receipt.key,
          metadata: {
            provider: receipt.provider,
            eventId: receipt.eventId,
            claimedAt: receipt.claimedAt,
            attemptedStatus: 'retryable',
            currentStatus: persisted.processingStatus,
          },
        });
      }
      return persisted;
    }

    this.webhookReceipts.set(updated.key, updated);
    await this.persistWebhookReceipt(updated).catch(() => undefined);
    this.audit?.log({
      action: 'payment.webhook.retryable',
      entityType: 'payment_webhook',
      entityId: updated.key,
      metadata: {
        provider: updated.provider,
        eventId: updated.eventId,
        transactionReference: updated.transactionReference,
        processingAttempts: updated.processingAttempts,
        error: updated.lastError,
      },
    });
    return updated;
  }

  getWebhookReceipt(
    provider: PaymentProviderName,
    eventId: string,
  ): WebhookReceipt | undefined {
    const receipt = this.webhookReceipts.get(this.webhookKey(provider, eventId));
    return receipt ? this.cloneWebhookReceipt(receipt) : undefined;
  }

  getWebhookIdempotencyStatus(
    provider: PaymentProviderName,
    eventId: string,
  ): WebhookReceiptIdempotencyStatus {
    const key = this.webhookKey(provider, eventId);
    const receipt = this.webhookReceipts.get(key);

    return Object.freeze({
      provider: this.assertAllowedProvider(provider),
      eventId,
      key,
      processed: receipt?.processingStatus === 'applied',
      duplicateWouldBeIgnored:
        receipt?.processingStatus === 'applied' ||
        (receipt?.processingStatus === 'processing' &&
          Boolean(receipt.leaseUntil) &&
          Date.parse(receipt.leaseUntil) > Date.now()),
      receipt: receipt ? this.cloneWebhookReceipt(receipt) : undefined,
    });
  }

  listWebhookReceipts(provider?: PaymentProviderName): ReadonlyArray<WebhookReceipt> {
    const safeProvider = provider ? this.assertAllowedProvider(provider) : undefined;
    const receipts = Array.from(this.webhookReceipts.values()).filter((receipt) => {
      return !safeProvider || receipt.provider === safeProvider;
    });

    return Object.freeze(receipts.map((receipt) => this.cloneWebhookReceipt(receipt)));
  }

  summarizeWebhookReceipts(provider?: PaymentProviderName): WebhookReceiptSummary {
    const safeProvider = provider ? this.assertAllowedProvider(provider) : undefined;
    const receipts = this.listWebhookReceipts(safeProvider);
    const byProvider: Record<
      PaymentProviderName,
      {
        receiptCount: number;
        duplicateCount: number;
        verifiedSignatureCount: number;
        unverifiedSignatureCount: number;
        retryableCount: number;
        failedCount: number;
      }
    > = {
      paystack: {
        receiptCount: 0,
        duplicateCount: 0,
        verifiedSignatureCount: 0,
        unverifiedSignatureCount: 0,
        retryableCount: 0,
        failedCount: 0,
      },
      korapay: {
        receiptCount: 0,
        duplicateCount: 0,
        verifiedSignatureCount: 0,
        unverifiedSignatureCount: 0,
        retryableCount: 0,
        failedCount: 0,
      },
    };

    receipts.forEach((receipt) => {
      const providerSummary = byProvider[receipt.provider];
      providerSummary.receiptCount += 1;
      providerSummary.duplicateCount += receipt.duplicateCount || 0;

      if (receipt.signatureVerified) {
        providerSummary.verifiedSignatureCount += 1;
      } else {
        providerSummary.unverifiedSignatureCount += 1;
      }
      if (receipt.processingStatus === 'retryable') {
        providerSummary.retryableCount += 1;
      }
      if (receipt.processingStatus === 'failed') {
        providerSummary.failedCount += 1;
      }
    });

    const totals = receipts.reduce(
      (summary, receipt) => {
        summary.duplicateCount += receipt.duplicateCount || 0;
        if (receipt.signatureVerified) {
          summary.verifiedSignatureCount += 1;
        } else {
          summary.unverifiedSignatureCount += 1;
        }
        if (receipt.processingStatus === 'retryable') {
          summary.retryableCount += 1;
        }
        if (receipt.processingStatus === 'failed') {
          summary.failedCount += 1;
        }

        return summary;
      },
      {
        duplicateCount: 0,
        verifiedSignatureCount: 0,
        unverifiedSignatureCount: 0,
        retryableCount: 0,
        failedCount: 0,
      },
    );

    return Object.freeze({
      generatedAt: new Date().toISOString(),
      provider: safeProvider,
      receiptCount: receipts.length,
      duplicateCount: totals.duplicateCount,
      verifiedSignatureCount: totals.verifiedSignatureCount,
      unverifiedSignatureCount: totals.unverifiedSignatureCount,
      retryableCount: totals.retryableCount,
      failedCount: totals.failedCount,
      byProvider: Object.freeze({
        paystack: Object.freeze({ ...byProvider.paystack }),
        korapay: Object.freeze({ ...byProvider.korapay }),
      }),
    });
  }

  webhookKey(provider: PaymentProviderName, eventId: string): string {
    const safeProvider = this.assertAllowedProvider(provider);

    if (!eventId || !eventId.trim()) {
      throw new Error('Webhook event id is required');
    }

    return `${safeProvider}:${eventId}`;
  }

  createReconciliationReport(
    input: PaymentReconciliationInput = {},
  ): PaymentReconciliationReport {
    const provider = input.provider ? this.assertAllowedProvider(input.provider) : undefined;
    const providerRecords = (input.providerRecords || []).map((record) =>
      this.cloneProviderRecord(record),
    );
    const providerRecordByReference = new Map<string, PaymentReconciliationProviderRecord>();

    providerRecords.forEach((record) => {
      providerRecordByReference.set(this.normalizeReference(record.reference), record);
    });

    const records = this.listTransactions({
      provider,
      status: input.status,
      from: input.from,
      to: input.to,
    }).map((transaction) => this.toReconciliationRecord(transaction));
    const mismatches: PaymentReconciliationMismatch[] = [];
    const missingProviderRecords: string[] = [];
    const totals = {
      grossAmount: 0,
      platformAmount: 0,
      recipientAmount: 0,
    };
    let settlementTotals = this.emptySettlementBreakdown();
    const byStatus = this.emptyStatusCounts();
    const byProvider = this.emptyProviderTotals();

    records.forEach((record) => {
      const settlementBreakdown =
        record.settlementBreakdown || this.settlementBreakdownFromSplit(record.amount, record.split);
      const providerTotals = byProvider[record.provider];

      totals.grossAmount = this.roundMoney(totals.grossAmount + record.amount);
      totals.platformAmount = this.roundMoney(totals.platformAmount + record.split.platformAmount);
      totals.recipientAmount = this.roundMoney(totals.recipientAmount + record.split.recipientAmount);
      settlementTotals = this.addSettlementBreakdowns(settlementTotals, settlementBreakdown);
      byStatus[record.status] += 1;
      byProvider[record.provider] = {
        count: providerTotals.count + 1,
        grossAmount: this.roundMoney(providerTotals.grossAmount + record.amount),
        platformAmount: this.roundMoney(
          providerTotals.platformAmount + record.split.platformAmount,
        ),
        recipientAmount: this.roundMoney(
          providerTotals.recipientAmount + record.split.recipientAmount,
        ),
        settlementTotals: this.addSettlementBreakdowns(
          providerTotals.settlementTotals,
          settlementBreakdown,
        ),
      };

      const providerRecord = providerRecordByReference.get(record.reference);

      if (!providerRecord) {
        if (providerRecords.length > 0 && record.status === 'paid') {
          missingProviderRecords.push(record.reference);
        }

        return;
      }

      this.collectProviderMismatches(record, providerRecord, mismatches);
    });

    const localReferences = new Set(records.map((record) => record.reference));
    const unmatchedProviderRecords = providerRecords.filter(
      (record) => !localReferences.has(this.normalizeReference(record.reference)),
    );
    const report = Object.freeze({
      id: this.createId('reconciliation'),
      generatedAt: new Date().toISOString(),
      filters: Object.freeze({
        provider,
        status: input.status,
        from: input.from,
        to: input.to,
      }),
      transactionCount: records.length,
      providerRecordCount: providerRecords.length,
      totals: Object.freeze(totals),
      settlementTotals: Object.freeze({ ...settlementTotals }),
      byStatus: Object.freeze({ ...byStatus }),
      byProvider: Object.freeze({
        paystack: Object.freeze({ ...byProvider.paystack }),
        korapay: Object.freeze({ ...byProvider.korapay }),
      }),
      missingProviderRecords: Object.freeze([...missingProviderRecords]),
      unmatchedProviderRecords: Object.freeze(
        unmatchedProviderRecords.map((record) => this.cloneProviderRecord(record)),
      ),
      mismatches: Object.freeze(mismatches.map((mismatch) => Object.freeze({ ...mismatch }))),
      records: Object.freeze(records.map((record) => this.cloneReconciliationRecord(record))),
    });

    this.reconciliationReports.set(report.id, report);
    void this.persistReconciliationReport(report).catch(() => undefined);
    void this.emitPaymentOutbox('reconciliation_report.created', report.id, {
      filters: report.filters,
      transactionCount: report.transactionCount,
      providerRecordCount: report.providerRecordCount,
      mismatchCount: report.mismatches.length,
      unmatchedProviderRecordCount: report.unmatchedProviderRecords.length,
      missingProviderRecordCount: report.missingProviderRecords.length,
    }, `payment:reconciliation:${report.id}`).catch(() => undefined);
    this.audit?.log({
      action: 'payment.reconciliation_report.created',
      entityType: 'payment_reconciliation_report',
      entityId: report.id,
      metadata: {
        provider: report.filters.provider,
        status: report.filters.status,
        from: report.filters.from,
        to: report.filters.to,
        transactionCount: report.transactionCount,
        providerRecordCount: report.providerRecordCount,
        mismatchCount: report.mismatches.length,
        unmatchedProviderRecordCount: report.unmatchedProviderRecords.length,
        missingProviderRecordCount: report.missingProviderRecords.length,
      },
    });

    return this.cloneReconciliationReport(report);
  }

  listReconciliationReports(): ReadonlyArray<PaymentReconciliationReport> {
    return Object.freeze(
      Array.from(this.reconciliationReports.values()).map((report) =>
        this.cloneReconciliationReport(report),
      ),
    );
  }

  getReconciliationReport(reportId: string): PaymentReconciliationReport | undefined {
    const report = this.reconciliationReports.get(reportId);
    return report ? this.cloneReconciliationReport(report) : undefined;
  }

  async initiateRefund(input: InitiateRefundInput): Promise<PaymentRefundRecord> {
    const idempotencyKey = `${input.idempotencyKey || ''}`.trim();
    if (!idempotencyKey) {
      throw new Error('Idempotency key is required');
    }
    this.assertRefundMetadata(input.metadata);
    this.assertRefundPersistenceReady();

    const paymentReference = this.normalizeReference(input.paymentReference);
    if (!paymentReference) {
      throw new Error('Payment reference is required');
    }

    const reserved =
      this.canReserveRefundInDatabase()
        ? await this.reserveRefundInDatabase(input, paymentReference, idempotencyKey)
        : await this.reserveRefundInMemory(input, paymentReference, idempotencyKey);

    if (reserved.existing) {
      // Idempotent retry path: never blind-resubmit a claimed refund.
      if (
        reserved.refund.status === 'pending' ||
        reserved.refund.status === 'processing'
      ) {
        const transaction =
          reserved.transaction ||
          (await this.getTransactionResolved(reserved.refund.paymentReference));
        if (transaction && this.isProviderSubmitClaimed(reserved.refund)) {
          return this.cloneRefund(
            await this.recoverReservedRefundSubmission(reserved.refund, transaction),
          );
        }
        if (transaction && !this.isProviderSubmitClaimed(reserved.refund)) {
          // Crash-before-claim recovery: attempt a single CAS claim + submit.
          return this.cloneRefund(
            await this.submitReservedRefundToProvider(
              reserved.refund,
              transaction,
              input.reason,
            ),
          );
        }
      }
      return this.cloneRefund(reserved.refund);
    }

    let refund = reserved.refund;
    const transaction = reserved.transaction;
    await this.emitPaymentOutbox(
      'refund.initiated',
      refund.id,
      {
        refundReference: refund.refundReference,
        paymentReference: refund.paymentReference,
        provider: refund.provider,
        amount: refund.amount,
        currency: refund.currency,
        status: refund.status,
        idempotencyKey: refund.idempotencyKey,
      },
      `payment:refund:${refund.refundReference}:initiated`,
    );

    refund = await this.submitReservedRefundToProvider(refund, transaction, input.reason);
    this.audit?.log({
      actorId: input.requestedByUserId,
      action: 'payment.refund.initiated',
      entityType: 'payment_refund',
      entityId: refund.id,
      metadata: {
        refundReference: refund.refundReference,
        paymentReference: refund.paymentReference,
        provider: refund.provider,
        amount: refund.amount,
        currency: refund.currency,
        status: refund.status,
        failureReason: refund.failureReason,
      },
    });
    return this.cloneRefund(refund);
  }

  private canReserveRefundInDatabase(): boolean {
    return Boolean(
      this.prisma &&
        typeof (this.prisma as any).$transaction === 'function' &&
        this.prisma.paymentTransaction?.findUnique &&
        this.prisma.paymentRefund?.create,
    );
  }

  private assertRefundPersistenceReady(): void {
    // Memory-only unit tests omit Prisma entirely, or inject stubs without PaymentRefund.
    // If PaymentRefund is present, reservation must be fully DB-capable (fail closed).
    if (!this.prisma?.paymentRefund) {
      return;
    }
    if (!this.canReserveRefundInDatabase()) {
      throw new ServiceUnavailableException(
        'Authoritative refund persistence is unavailable',
      );
    }
  }

  private assertRefundMetadata(metadata?: Record<string, unknown>): void {
    if (!metadata) {
      return;
    }
    const serialized = JSON.stringify(metadata);
    if (serialized.length > 8_192) {
      throw new Error('Refund metadata exceeds maximum size');
    }
  }

  private assertIdempotentRefundMatch(
    existing: PaymentRefundRecord,
    input: {
      readonly paymentReference: string;
      readonly amount?: number;
      readonly currency: string;
    },
  ): void {
    if (existing.paymentReference !== input.paymentReference) {
      throw new Error('Idempotency key conflict: payment reference mismatch');
    }
    if (existing.currency !== input.currency) {
      throw new Error('Idempotency key conflict: currency mismatch');
    }
    if (
      typeof input.amount === 'number' &&
      this.roundMoney(input.amount) !== this.roundMoney(existing.amount)
    ) {
      throw new Error('Idempotency key conflict: amount mismatch');
    }
  }

  private async reserveRefundInMemory(
    input: InitiateRefundInput,
    paymentReference: string,
    idempotencyKey: string,
  ): Promise<{
    readonly existing: boolean;
    readonly refund: PaymentRefundRecord;
    readonly transaction: PaymentTransaction;
  }> {
    const existing =
      this.refundsByIdempotency.get(idempotencyKey) ||
      (await this.findPersistedRefundByIdempotency(idempotencyKey));
    if (existing) {
      this.assertIdempotentRefundMatch(existing, {
        paymentReference,
        amount: input.amount,
        currency: existing.currency,
      });
      const existingTx =
        (await this.getTransactionResolved(existing.paymentReference)) ||
        (await this.getTransactionResolved(paymentReference));
      if (!existingTx) {
        throw new Error(`Payment transaction ${paymentReference} not found`);
      }
      this.assertIdempotentRefundMatch(existing, {
        paymentReference: existingTx.reference,
        amount: input.amount,
        currency: existingTx.currency,
      });
      this.storeRefund(existing);
      return { existing: true, refund: existing, transaction: existingTx };
    }

    const transaction = await this.getTransactionResolved(paymentReference);
    if (!transaction) {
      throw new Error(`Payment transaction ${paymentReference} not found`);
    }
    if (transaction.status !== 'paid') {
      throw new Error(
        `Payment ${transaction.reference} is not refundable from status ${transaction.status}`,
      );
    }

    await this.hydrateRefundsForPayment(transaction.reference);
    const accounting = this.buildRefundAccounting(transaction);
    const amount =
      typeof input.amount === 'number' ? this.roundMoney(input.amount) : accounting.remainingAmount;
    this.assertPositiveAmount(amount);
    if (amount - accounting.remainingAmount > 0.0001) {
      throw new Error(
        `Refund amount exceeds remaining refundable balance (${accounting.remainingAmount})`,
      );
    }
    this.assertProtectedRefundPolicy(transaction, amount, accounting.remainingAmount);

    const reason = `${input.reason || ''}`.trim() || undefined;
    const now = new Date().toISOString();
    const refund: PaymentRefundRecord = Object.freeze({
      id: this.createId('refund'),
      refundReference: this.generateRefundReference(),
      idempotencyKey,
      paymentReference: transaction.reference,
      paymentTransactionId: transaction.id,
      provider: transaction.provider,
      amount,
      currency: transaction.currency,
      status: 'pending' as const,
      reason,
      requestedByUserId: input.requestedByUserId,
      createdAt: now,
      updatedAt: now,
      metadata: input.metadata
        ? Object.freeze({ ...input.metadata, providerSubmitClaimed: false })
        : Object.freeze({ providerSubmitClaimed: false }),
    });
    this.storeRefund(refund);
    await this.persistRefund(refund);
    return { existing: false, refund, transaction };
  }

  private async reserveRefundInDatabase(
    input: InitiateRefundInput,
    paymentReference: string,
    idempotencyKey: string,
  ): Promise<{
    readonly existing: boolean;
    readonly refund: PaymentRefundRecord;
    readonly transaction: PaymentTransaction;
  }> {
    const prisma = this.prisma!;

    const loadExistingByIdempotency = async (tx: any) => {
      const existingRow = await tx.paymentRefund.findUnique({ where: { idempotencyKey } });
      if (!existingRow) {
        return undefined;
      }
      const existing = this.refundFromPrisma(existingRow);
      this.assertIdempotentRefundMatch(existing, {
        paymentReference,
        amount: input.amount,
        currency: existing.currency,
      });
      const existingPaymentRow = await tx.paymentTransaction.findUnique({
        where: { reference: existing.paymentReference },
      });
      if (!existingPaymentRow) {
        throw new Error(`Payment transaction ${existing.paymentReference} not found`);
      }
      const existingTx = this.transactionFromPrisma(existingPaymentRow);
      this.assertIdempotentRefundMatch(existing, {
        paymentReference: existingTx.reference,
        amount: input.amount,
        currency: existingTx.currency,
      });
      this.transactions.set(existingTx.reference, existingTx);
      this.storeRefund(existing);
      return { existing: true as const, refund: existing, transaction: existingTx };
    };

    return prisma.$transaction(async (tx: any) => {
      // Idempotency first so retries succeed after the payment becomes refunded.
      const earlyExisting = await loadExistingByIdempotency(tx);
      if (earlyExisting) {
        return earlyExisting;
      }

      await tx.$executeRaw`
        SELECT id FROM "PaymentTransaction"
        WHERE reference = ${paymentReference}
        FOR UPDATE
      `;

      // Re-check under the payment lock so concurrent same-key creates serialize cleanly.
      const lockedExisting = await loadExistingByIdempotency(tx);
      if (lockedExisting) {
        return lockedExisting;
      }

      const paymentRow = await tx.paymentTransaction.findUnique({
        where: { reference: paymentReference },
      });
      if (!paymentRow) {
        throw new Error(`Payment transaction ${paymentReference} not found`);
      }
      const transaction = this.transactionFromPrisma(paymentRow);
      this.transactions.set(transaction.reference, transaction);
      if (transaction.status !== 'paid') {
        throw new Error(
          `Payment ${transaction.reference} is not refundable from status ${transaction.status}`,
        );
      }

      const openRows = await tx.paymentRefund.findMany({
        where: {
          paymentReference: transaction.reference,
          status: { in: ['pending', 'processing', 'succeeded'] },
        },
      });
      let committedAmount = 0;
      for (const row of openRows) {
        committedAmount = this.roundMoney(committedAmount + this.numberFromPrisma(row.amount));
      }
      const remainingAmount = this.roundMoney(Math.max(0, transaction.amount - committedAmount));
      const amount =
        typeof input.amount === 'number' ? this.roundMoney(input.amount) : remainingAmount;
      this.assertPositiveAmount(amount);
      if (amount - remainingAmount > 0.0001) {
        throw new Error(
          `Refund amount exceeds remaining refundable balance (${remainingAmount})`,
        );
      }
      this.assertProtectedRefundPolicy(transaction, amount, remainingAmount);

      const reason = `${input.reason || ''}`.trim() || undefined;
      const now = new Date();
      const refundReference = this.generateRefundReference();
      try {
        const created = await tx.paymentRefund.create({
          data: {
            id: this.createId('refund'),
            refundReference,
            idempotencyKey,
            paymentReference: transaction.reference,
            paymentTransactionId: paymentRow.id,
            provider: transaction.provider,
            amount,
            currency: transaction.currency,
            status: 'pending',
            reason,
            requestedByUserId: input.requestedByUserId,
            metadata: this.jsonObject({
              ...(input.metadata || {}),
              providerSubmitClaimed: false,
            }),
            createdAt: now,
            updatedAt: now,
          },
        });
        const refund = this.refundFromPrisma(created);
        this.storeRefund(refund);
        return { existing: false, refund, transaction };
      } catch (error) {
        const code = (error as any)?.code;
        if (code !== 'P2002') {
          throw error;
        }
        // PostgreSQL aborts the interactive transaction after a unique violation.
        // Resolve the winner outside this transaction instead of querying here.
        throw Object.assign(new Error('refund_idempotency_race'), {
          name: 'RefundIdempotencyRaceError',
          idempotencyKey,
        });
      }
    }).catch(async (error: unknown) => {
      if ((error as any)?.name !== 'RefundIdempotencyRaceError') {
        throw error;
      }
      const raced = await prisma.paymentRefund.findUnique({ where: { idempotencyKey } });
      if (!raced) {
        throw error;
      }
      const existing = this.refundFromPrisma(raced);
      this.assertIdempotentRefundMatch(existing, {
        paymentReference,
        amount: input.amount,
        currency: existing.currency,
      });
      const paymentRow = await prisma.paymentTransaction.findUnique({
        where: { reference: existing.paymentReference },
      });
      if (!paymentRow) {
        throw new Error(`Payment transaction ${existing.paymentReference} not found`);
      }
      const transaction = this.transactionFromPrisma(paymentRow);
      this.transactions.set(transaction.reference, transaction);
      this.storeRefund(existing);
      return { existing: true, refund: existing, transaction };
    });
  }

  private isProviderSubmitClaimed(refund: PaymentRefundRecord): boolean {
    return (
      this.metadataString(refund.metadata?.providerSubmitClaimed) === 'true' ||
      refund.metadata?.providerSubmitClaimed === true
    );
  }

  private withRefundSubmitMetadata(
    refund: PaymentRefundRecord,
    patch: Record<string, unknown>,
  ): PaymentRefundRecord {
    const updated = Object.freeze({
      ...refund,
      metadata: Object.freeze({
        ...(refund.metadata || {}),
        ...patch,
      }),
      updatedAt: new Date().toISOString(),
    });
    this.storeRefund(updated);
    return updated;
  }

  private async tryClaimProviderSubmit(
    refund: PaymentRefundRecord,
  ): Promise<PaymentRefundRecord | undefined> {
    if (refund.status === 'succeeded' || refund.status === 'failed') {
      return undefined;
    }
    if (this.isProviderSubmitClaimed(refund)) {
      return undefined;
    }

    const now = new Date();
    const attemptCount = Number(refund.metadata?.providerSubmitAttemptCount || 0) + 1;
    const metadata = {
      ...(refund.metadata || {}),
      providerSubmitClaimed: true,
      providerSubmitClaimedAt: now.toISOString(),
      providerSubmitAttemptCount: attemptCount,
      providerSubmitLeaseUntil: new Date(now.getTime() + 15 * 60_000).toISOString(),
      providerSubmitMayHaveAccepted: false,
    };

    if (this.prisma && typeof (this.prisma as any).$executeRaw === 'function') {
      const metadataJson = JSON.stringify(metadata);
      const rows = await (this.prisma as any).$queryRaw`
        UPDATE "PaymentRefund"
        SET
          status = 'processing',
          metadata = ${metadataJson}::jsonb,
          "updatedAt" = ${now}
        WHERE "refundReference" = ${refund.refundReference}
          AND status IN ('pending', 'processing')
          AND (
            metadata IS NULL
            OR COALESCE(metadata->>'providerSubmitClaimed', 'false') NOT IN ('true')
          )
        RETURNING *
      `;
      const row = Array.isArray(rows) && rows.length > 0 ? rows[0] : undefined;
      if (!row) {
        return undefined;
      }
      const claimed = this.refundFromPrisma(row);
      this.storeRefund(claimed);
      return claimed;
    }

    // In-memory / unit-test path: single-process CAS against the local map.
    const current = this.refundsByReference.get(refund.refundReference) || refund;
    if (this.isProviderSubmitClaimed(current)) {
      return undefined;
    }
    const claimed = this.withRefundSubmitMetadata(
      this.replaceRefund(current, {
        status: 'processing',
        providerPayload: {
          ...(current.providerPayload || {}),
        },
      }),
      metadata,
    );
    const persisted = await this.persistRefund(claimed);
    return persisted.applied ? persisted.refund : undefined;
  }

  private async submitReservedRefundToProvider(
    refund: PaymentRefundRecord,
    transaction: PaymentTransaction,
    reasonInput?: string,
  ): Promise<PaymentRefundRecord> {
    if (refund.status === 'succeeded' || refund.status === 'failed') {
      return refund;
    }
    if (this.isProviderSubmitClaimed(refund)) {
      return this.recoverReservedRefundSubmission(refund, transaction);
    }

    const reason = `${reasonInput || refund.reason || ''}`.trim() || undefined;
    const claimed = await this.tryClaimProviderSubmit(refund);
    if (!claimed) {
      const latest =
        (await this.getRefundResolved(refund.refundReference)) || refund;
      if (this.isProviderSubmitClaimed(latest)) {
        return this.recoverReservedRefundSubmission(latest, transaction);
      }
      return latest;
    }

    const providerClient = this.providerFor(transaction.provider);
    if (!providerClient.createRefund) {
      const failed = this.replaceRefund(claimed, {
        status: 'failed',
        failureReason: 'provider_refund_unsupported',
      });
      await this.persistRefund(failed);
      return failed;
    }

    try {
      const providerPayload = await providerClient.createRefund({
        transaction: transaction.reference,
        amount: claimed.amount,
        currency: claimed.currency,
        reason,
        reference: claimed.refundReference,
        customerNote: reason,
        merchantNote: reason,
      });
      const nextStatus = this.refundStatusFromProviderPayload(providerPayload);
      let updated = this.replaceRefund(claimed, {
        status: nextStatus.status,
        failureReason: nextStatus.failureReason,
        providerPayload,
        providerRefundId: this.extractProviderRefundId(providerPayload),
      });
      updated = this.withRefundSubmitMetadata(updated, {
        providerSubmitMayHaveAccepted: nextStatus.status !== 'failed',
        providerSubmitLeaseUntil: undefined,
        lastReconcileAt: new Date().toISOString(),
        lastReconcileOutcome: nextStatus.status,
        providerSubmitErrorClass: nextStatus.failureReason,
      });
      await this.persistRefund(updated);
      await this.emitPaymentOutbox(
        'refund.status_changed',
        updated.id,
        {
          refundReference: updated.refundReference,
          paymentReference: updated.paymentReference,
          provider: updated.provider,
          amount: updated.amount,
          currency: updated.currency,
          status: updated.status,
          failureReason: updated.failureReason,
          providerRefundId: updated.providerRefundId,
        },
        `payment:refund:${updated.refundReference}:status:${updated.status}`,
      );
      return updated;
    } catch (error) {
      if (this.isAmbiguousProviderRefundError(error)) {
        let ambiguous = this.replaceRefund(claimed, {
          status: 'processing',
          failureReason: 'provider_response_ambiguous',
        });
        ambiguous = this.withRefundSubmitMetadata(ambiguous, {
          providerSubmitMayHaveAccepted: true,
          lastReconcileOutcome: 'ambiguous',
          providerSubmitErrorClass: 'ambiguous_transport',
          lastReconcileAt: new Date().toISOString(),
        });
        await this.persistRefund(ambiguous);
        return ambiguous;
      }
      if (error instanceof ServiceUnavailableException) {
        const failed = this.replaceRefund(claimed, {
          status: 'failed',
          failureReason: 'provider_unavailable',
        });
        await this.persistRefund(failed);
        throw error;
      }
      // Paystack returns 409 when the merchant reference already exists — reconcile, do not fail.
      if (this.isProviderRefundConflictError(error)) {
        return this.reconcileRefundSubmission(claimed, transaction, {
          actorId: 'system',
          reason: 'provider_reference_conflict',
        });
      }
      const failed = this.replaceRefund(claimed, {
        status: 'failed',
        failureReason: error instanceof Error ? error.message : 'provider_refund_failed',
      });
      await this.persistRefund(failed);
      await this.emitPaymentOutbox(
        'refund.status_changed',
        failed.id,
        {
          refundReference: failed.refundReference,
          paymentReference: failed.paymentReference,
          provider: failed.provider,
          amount: failed.amount,
          currency: failed.currency,
          status: failed.status,
          failureReason: failed.failureReason,
        },
        `payment:refund:${failed.refundReference}:status:${failed.status}`,
      );
      return failed;
    }
  }

  private async recoverReservedRefundSubmission(
    refund: PaymentRefundRecord,
    transaction: PaymentTransaction,
  ): Promise<PaymentRefundRecord> {
    if (refund.status === 'succeeded' || refund.status === 'failed') {
      return refund;
    }
    if (!this.isProviderSubmitClaimed(refund)) {
      // Claimed never set — safe to submit once.
      return this.submitReservedRefundToProvider(refund, transaction, refund.reason);
    }
    // Prior claim exists: reconcile only; never blind-resubmit.
    return this.reconcileRefundSubmission(refund, transaction, {
      actorId: 'system',
      reason: 'idempotent_recovery',
    });
  }

  async reconcileRefundSubmission(
    refundOrReference: PaymentRefundRecord | string,
    transactionHint?: PaymentTransaction,
    options?: {
      readonly actorId?: string;
      readonly reason?: string;
      /**
       * Only permitted after an authoritative provider not-found for the same merchant
       * reference. Never set for ambiguous timeouts or lookup-unavailable outcomes.
       */
      readonly allowAuthoritativeNotFoundRetry?: boolean;
    },
  ): Promise<PaymentRefundRecord> {
    const refund =
      typeof refundOrReference === 'string'
        ? await this.getRefundResolved(refundOrReference)
        : refundOrReference;
    if (!refund) {
      throw new Error('Refund not found for reconciliation');
    }
    if (refund.status === 'succeeded' || refund.status === 'failed') {
      return this.cloneRefund(refund);
    }

    const transaction =
      transactionHint ||
      (await this.getTransactionResolved(refund.paymentReference));
    if (!transaction) {
      throw new Error(`Payment transaction ${refund.paymentReference} not found`);
    }

    const providerClient = this.providerFor(transaction.provider);
    let lookupPayload: Readonly<Record<string, unknown>> | undefined;
    let lookupOutcome: 'success' | 'failed' | 'pending' | 'unavailable' | 'not_found' =
      'unavailable';

    if (providerClient.fetchRefund) {
      try {
        lookupPayload = await providerClient.fetchRefund({
          reference: refund.refundReference,
          id: refund.providerRefundId,
        });
        const normalized = this.refundStatusFromProviderPayload(lookupPayload);
        if (normalized.status === 'succeeded') {
          lookupOutcome = 'success';
        } else if (normalized.status === 'failed') {
          lookupOutcome = 'failed';
        } else {
          lookupOutcome = 'pending';
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (/not found|404|no refund/i.test(message)) {
          lookupOutcome = 'not_found';
        } else {
          lookupOutcome = 'unavailable';
        }
      }
    }

    let updated = refund;
    if (lookupOutcome === 'success' && lookupPayload) {
      if (this.canApplyRefundStatus(refund.status, 'succeeded')) {
        updated = this.replaceRefund(refund, {
          status: 'succeeded',
          failureReason: undefined,
          providerPayload: lookupPayload,
          providerRefundId:
            this.extractProviderRefundId(lookupPayload) || refund.providerRefundId,
        });
      }
      updated = this.withRefundSubmitMetadata(updated, {
        lastReconcileAt: new Date().toISOString(),
        lastReconcileOutcome: 'succeeded',
        providerSubmitMayHaveAccepted: true,
        providerSubmitLeaseUntil: undefined,
        providerSubmitErrorClass: undefined,
      });
      const persisted = await this.persistRefund(updated);
      updated = persisted.refund;
      if (!persisted.applied && updated.status !== 'succeeded') {
        await this.recordRefundStatusConflict({
          refund: updated,
          incomingStatus: 'succeeded',
          eventId: `reconcile:${updated.refundReference}`,
          provider: updated.provider,
          payload: (lookupPayload as Record<string, unknown>) || {},
          classification: 'provider_status_mismatch',
        });
      } else if (updated.status === 'succeeded') {
        await this.reverseRefundAmount(transaction, updated);
        await this.maybeMarkPaymentFullyRefunded(transaction);
      }
    } else if (lookupOutcome === 'failed' && lookupPayload) {
      if (this.canApplyRefundStatus(refund.status, 'failed')) {
        updated = this.replaceRefund(refund, {
          status: 'failed',
          failureReason:
            this.refundStatusFromProviderPayload(lookupPayload).failureReason ||
            'provider_refund_failed',
          providerPayload: lookupPayload,
          providerRefundId:
            this.extractProviderRefundId(lookupPayload) || refund.providerRefundId,
        });
      }
      updated = this.withRefundSubmitMetadata(updated, {
        lastReconcileAt: new Date().toISOString(),
        lastReconcileOutcome: 'failed',
        providerSubmitLeaseUntil: undefined,
      });
      const persisted = await this.persistRefund(updated);
      updated = persisted.refund;
      if (!persisted.applied && updated.status !== 'failed') {
        await this.recordRefundStatusConflict({
          refund: updated,
          incomingStatus: 'failed',
          eventId: `reconcile:${updated.refundReference}`,
          provider: updated.provider,
          payload: (lookupPayload as Record<string, unknown>) || {},
          classification: 'provider_status_mismatch',
        });
      }
    } else if (lookupOutcome === 'not_found') {
      await this.recordRefundStatusConflict({
        refund,
        incomingStatus: refund.status,
        eventId: `reconcile-not-found:${refund.refundReference}`,
        provider: refund.provider,
        payload: { lookupOutcome: 'not_found' },
        classification: 'authoritative_not_found',
      });

      if (options?.allowAuthoritativeNotFoundRetry) {
        // Safe recovery: same refund identity + merchant reference, claim cleared for one resubmit.
        let cleared = this.replaceRefund(refund, {
          status: 'pending',
          failureReason: undefined,
        });
        cleared = this.withRefundSubmitMetadata(cleared, {
          providerSubmitClaimed: false,
          providerSubmitClaimedAt: undefined,
          providerSubmitLeaseUntil: undefined,
          providerSubmitMayHaveAccepted: false,
          lastReconcileAt: new Date().toISOString(),
          lastReconcileOutcome: 'authoritative_not_found_retry_permitted',
          providerSubmitErrorClass: undefined,
          authoritativeNotFoundRetryAt: new Date().toISOString(),
          authoritativeNotFoundRetryBy: options.actorId || 'system',
        });
        const persisted = await this.persistRefund(cleared);
        this.audit?.log({
          actorId: options.actorId,
          action: 'payment.refund.authoritative_not_found_retry',
          entityType: 'payment_refund',
          entityId: persisted.refund.id,
          metadata: {
            refundReference: persisted.refund.refundReference,
            paymentReference: persisted.refund.paymentReference,
            reason: options.reason,
            provider: persisted.refund.provider,
          },
        });
        return this.submitReservedRefundToProvider(
          persisted.refund,
          transaction,
          refund.reason,
        );
      }

      updated = this.replaceRefund(refund, {
        status: 'processing',
        failureReason: 'reconciliation_required_not_found',
      });
      updated = this.withRefundSubmitMetadata(updated, {
        lastReconcileAt: new Date().toISOString(),
        lastReconcileOutcome: 'not_found',
        providerSubmitMayHaveAccepted: false,
      });
      await this.persistRefund(updated);
    } else {
      // Ambiguous / unavailable / pending — never blind-resubmit.
      if (lookupOutcome === 'unavailable') {
        await this.recordRefundStatusConflict({
          refund,
          incomingStatus: refund.status,
          eventId: `reconcile-unavailable:${refund.refundReference}`,
          provider: refund.provider,
          payload: { lookupOutcome: 'unavailable' },
          classification: 'provider_lookup_unavailable',
        });
      }
      updated = this.replaceRefund(refund, {
        status: 'processing',
        failureReason:
          lookupOutcome === 'pending' ? 'reconciliation_pending' : 'reconciliation_required',
      });
      updated = this.withRefundSubmitMetadata(updated, {
        lastReconcileAt: new Date().toISOString(),
        lastReconcileOutcome: lookupOutcome,
        providerSubmitMayHaveAccepted:
          lookupOutcome === 'pending' ||
          lookupOutcome === 'unavailable' ||
          this.metadataString(refund.metadata?.providerSubmitMayHaveAccepted) === 'true' ||
          refund.metadata?.providerSubmitMayHaveAccepted === true,
      });
      await this.persistRefund(updated);
    }

    this.audit?.log({
      actorId: options?.actorId,
      action: 'payment.refund.reconciled',
      entityType: 'payment_refund',
      entityId: updated.id,
      metadata: {
        refundReference: updated.refundReference,
        paymentReference: updated.paymentReference,
        status: updated.status,
        lookupOutcome,
        reason: options?.reason,
        providerRefundId: updated.providerRefundId,
      },
    });
    await this.emitPaymentOutbox(
      'refund.reconciled',
      updated.id,
      {
        refundReference: updated.refundReference,
        paymentReference: updated.paymentReference,
        status: updated.status,
        lookupOutcome,
        reason: options?.reason,
      },
      `payment:refund:${updated.refundReference}:reconciled:${lookupOutcome}`,
    );
    return this.cloneRefund(updated);
  }

  async listUnresolvedRefunds(): Promise<PaymentRefundRecord[]> {
    // Load durable unresolved refunds + open contradiction cases from the database
    // so terminal conflicts remain discoverable across instances.
    if (this.prisma?.paymentRefund?.findMany) {
      const rows = await this.prisma.paymentRefund.findMany({
        where: {
          OR: [
            {
              status: { in: ['pending', 'processing'] as any },
            },
            {
              failureReason: { contains: 'reconcil' },
            },
          ],
        },
        orderBy: { updatedAt: 'desc' },
        take: 500,
      });
      for (const row of Array.isArray(rows) ? rows : []) {
        this.storeRefund(this.refundFromPrisma(row));
      }
    }

    const openCaseRefs = new Set<string>();
    const caseModel = (this.prisma as any)?.paymentRefundReconciliationCase;
    if (caseModel?.findMany) {
      const cases = await caseModel.findMany({
        where: { status: 'open' },
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      for (const item of Array.isArray(cases) ? cases : []) {
        if (item?.refundReference) {
          openCaseRefs.add(String(item.refundReference));
          const refund =
            this.refundsByReference.get(this.normalizeReference(String(item.refundReference))) ||
            (await this.findPersistedRefundByReference(String(item.refundReference)));
          if (refund) {
            this.storeRefund(refund);
          }
        }
      }
    }

    return this.listRefunds().filter((refund) => {
      if (openCaseRefs.has(refund.refundReference)) {
        return true;
      }
      if (refund.status !== 'pending' && refund.status !== 'processing') {
        return false;
      }
      return (
        this.isProviderSubmitClaimed(refund) ||
        Boolean(refund.failureReason?.includes('reconcil')) ||
        refund.failureReason === 'provider_response_ambiguous'
      );
    });
  }

  async listOpenRefundReconciliationCases(): Promise<ReadonlyArray<Record<string, unknown>>> {
    const caseModel = (this.prisma as any)?.paymentRefundReconciliationCase;
    if (!caseModel?.findMany) {
      return Object.freeze([]);
    }
    const rows = await caseModel.findMany({
      where: { status: 'open' },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return Object.freeze(
      (Array.isArray(rows) ? rows : []).map((row: any) =>
        Object.freeze({
          id: String(row.id),
          paymentReference: String(row.paymentReference),
          refundReference: String(row.refundReference),
          provider: String(row.provider),
          previousStatus: row.previousStatus ? String(row.previousStatus) : undefined,
          incomingStatus: row.incomingStatus ? String(row.incomingStatus) : undefined,
          classification: String(row.classification),
          status: String(row.status),
          createdAt: new Date(row.createdAt).toISOString(),
          updatedAt: new Date(row.updatedAt).toISOString(),
        }),
      ),
    );
  }

  private isAmbiguousProviderRefundError(error: unknown): boolean {
    if (!(error instanceof Error)) {
      return false;
    }
    return /timeout|timed out|network|ECONNRESET|ECONNABORTED|socket hang up|fetch failed/i.test(
      error.message,
    );
  }

  private isProviderRefundConflictError(error: unknown): boolean {
    if (!(error instanceof Error)) {
      return false;
    }
    return /409|already exists|duplicate.*reference|refund with reference/i.test(error.message);
  }

  private async hydrateRefundsForPayment(paymentReference: string): Promise<void> {
    if (!this.prisma?.paymentRefund?.findMany) {
      return;
    }
    const rows = await this.prisma.paymentRefund.findMany({
      where: { paymentReference: this.normalizeReference(paymentReference) },
    });
    for (const row of Array.isArray(rows) ? rows : []) {
      this.storeRefund(this.refundFromPrisma(row));
    }
  }

  async getRefundResolved(refundReference: string): Promise<PaymentRefundRecord | undefined> {
    const normalized = this.normalizeReference(refundReference);
    const existing = this.refundsByReference.get(normalized);
    if (existing) {
      return this.cloneRefund(existing);
    }

    const persisted = await this.findPersistedRefundByReference(normalized);
    if (!persisted) {
      return undefined;
    }

    this.storeRefund(persisted);
    return this.cloneRefund(persisted);
  }

  listRefunds(filters?: {
    readonly paymentReference?: string;
    readonly provider?: PaymentProviderName;
    readonly status?: RefundStatus;
  }): PaymentRefundRecord[] {
    const paymentReference = filters?.paymentReference
      ? this.normalizeReference(filters.paymentReference)
      : undefined;
    return Array.from(this.refundsByReference.values())
      .filter((refund) => {
        if (paymentReference && refund.paymentReference !== paymentReference) {
          return false;
        }
        if (filters?.provider && refund.provider !== filters.provider) {
          return false;
        }
        if (filters?.status && refund.status !== filters.status) {
          return false;
        }
        return true;
      })
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .map((refund) => this.cloneRefund(refund));
  }

  async getRefundAccounting(paymentReference: string): Promise<PaymentRefundAccounting | undefined> {
    const transaction = await this.getTransactionResolved(paymentReference);
    if (!transaction) {
      return undefined;
    }
    return this.buildRefundAccountingAuthoritative(transaction);
  }

  generateTransactionReference(): string {
    let reference = '';

    do {
      reference = `LN-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    } while (this.transactions.has(reference));

    return reference;
  }

  generateRefundReference(): string {
    let reference = '';

    do {
      reference = `LN-REFUND-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    } while (this.refundsByReference.has(reference));

    return reference;
  }

  private createInitializedTransaction(input: {
    readonly provider: PaymentProviderName;
    readonly reference: string;
    readonly amount: number;
    readonly currency: string;
    readonly purpose: PaymentPurpose;
    readonly recipientType?: PaymentRecipientType;
    readonly recipientId?: string;
    readonly split: PaymentSplit;
    readonly providerPayload: Readonly<Record<string, unknown>>;
    readonly metadata?: Record<string, unknown>;
  }): PaymentTransaction {
    const now = new Date().toISOString();
    return Object.freeze({
      id: this.createId('payment'),
      reference: input.reference,
      provider: input.provider,
      amount: input.amount,
      currency: input.currency,
      status: 'initialized' as const,
      purpose: input.purpose,
      recipientType: input.recipientType,
      recipientId: input.recipientId,
      split: input.split,
      providerPayload: input.providerPayload,
      createdAt: now,
      updatedAt: now,
      metadata: input.metadata ? Object.freeze({ ...input.metadata }) : undefined,
    });
  }

  private defaultWebhookUrl(provider: PaymentProviderName): string | undefined {
    const explicit =
      process.env.PAYMENT_WEBHOOK_BASE_URL ||
      process.env.PUBLIC_API_BASE_URL ||
      process.env.API_PUBLIC_URL;
    if (!explicit) {
      return undefined;
    }

    // Nest serves payments under the global `/api` prefix. Normalize so origin-only
    // bases become `…/api/payments/webhooks/{provider}` without doubling `/api`.
    const trimmed = explicit.trim().replace(/\/+$/, '');
    const withApi = /\/api$/i.test(trimmed) ? trimmed : `${trimmed}/api`;
    return `${withApi}/payments/webhooks/${provider}`;
  }

  private normalizeInitializeInput(input: number | InitializePaymentInput): InitializePaymentInput {
    if (typeof input === 'number') {
      return {
        amount: input,
        provider: 'paystack',
        purpose: 'other',
      };
    }

    this.assertPositiveAmount(input.amount);

    return input;
  }

  private async applyWebhookStatus(reference: string, status: PaymentStatus): Promise<PaymentTransaction | undefined> {
    const normalizedReference = this.normalizeReference(reference);
    const persisted = await this.findPersistedPaymentTransaction(normalizedReference);
    let current = persisted
      ? this.transactionFromPrisma(persisted)
      : this.transactions.get(normalizedReference);

    if (!current) {
      return undefined;
    }

    if (this.prisma?.paymentTransaction?.findUnique && !persisted) {
      await this.persistPaymentTransaction(current);
      const hydrated = await this.findPersistedPaymentTransaction(normalizedReference);
      if (!hydrated) {
        return undefined;
      }
      current = this.transactionFromPrisma(hydrated);
    }

    if (!this.canApplyPaymentStatus(current.status, status)) {
      this.audit?.log({
        action: 'payment.webhook.status_regression_ignored',
        entityType: 'payment',
        entityId: current.id,
        metadata: {
          reference: current.reference,
          currentStatus: current.status,
          incomingStatus: status,
        },
      });
      this.transactions.set(current.reference, current);
      return this.cloneTransaction(current);
    }

    if (current.status === status) {
      this.transactions.set(current.reference, current);
      return this.cloneTransaction(current);
    }

    const updated = Object.freeze({
      ...current,
      status,
      updatedAt: new Date().toISOString(),
    });

    if (this.prisma?.paymentTransaction?.updateMany && this.prisma.paymentTransaction.findUnique) {
      const result = await this.prisma.paymentTransaction.updateMany({
        where: {
          reference: current.reference,
          status: { in: this.allowedPrismaStatusesForTransition(status) as any[] },
        },
        data: {
          status: this.toPrismaPaymentStatus(status) as any,
          metadata: this.jsonObject({
            ...(updated.metadata || {}),
            recipientId: updated.recipientId,
            recipientType: updated.recipientType,
            split: updated.split,
            providerPayload: updated.providerPayload,
            localPaymentStatus: updated.status,
          }),
          verifiedAt: status === 'paid' ? new Date(updated.updatedAt) : undefined,
        },
      });
      const latest = await this.findPersistedPaymentTransaction(current.reference);
      const durable = latest ? this.transactionFromPrisma(latest) : updated;
      this.transactions.set(durable.reference, durable);
      if (result.count !== 1) {
        this.audit?.log({
          action: 'payment.webhook.status_regression_ignored',
          entityType: 'payment',
          entityId: durable.id,
          metadata: {
            reference: durable.reference,
            currentStatus: durable.status,
            incomingStatus: status,
          },
        });
      } else {
        await this.emitPaymentOutbox('status.changed', durable.id, {
          reference: durable.reference,
          fromStatus: current.status,
          toStatus: durable.status,
        }, `payment:${durable.reference}:status:${durable.status}`);
      }
      return this.cloneTransaction(durable);
    }

    this.transactions.set(current.reference, updated);
    await this.persistPaymentTransaction(updated);
    await this.emitPaymentOutbox('status.changed', updated.id, {
      reference: updated.reference,
      fromStatus: current.status,
      toStatus: updated.status,
    }, `payment:${updated.reference}:status:${updated.status}`);

    return this.cloneTransaction(updated);
  }

  private async findPersistedPaymentTransaction(reference: string): Promise<any | undefined> {
    if (!this.prisma?.paymentTransaction?.findUnique) {
      return undefined;
    }

    return this.prisma.paymentTransaction.findUnique({ where: { reference } });
  }

  private canApplyPaymentStatus(
    currentStatus: PaymentStatus,
    nextStatus: PaymentStatus,
  ): boolean {
    if (currentStatus === nextStatus) {
      return true;
    }

    if (currentStatus === 'refunded' || currentStatus === 'reversed') {
      return false;
    }

    if (
      currentStatus === 'paid' &&
      (nextStatus === 'failed' || nextStatus === 'abandoned' || nextStatus === 'initialized')
    ) {
      return false;
    }

    if (nextStatus === 'initialized') {
      return false;
    }

    if ((nextStatus === 'refunded' || nextStatus === 'reversed') && currentStatus !== 'paid') {
      return false;
    }

    return this.paymentStatusRank(nextStatus) >= this.paymentStatusRank(currentStatus);
  }

  private paymentStatusRank(status: PaymentStatus): number {
    const rank: Record<PaymentStatus, number> = {
      initialized: 0,
      failed: 1,
      abandoned: 1,
      paid: 2,
      refunded: 3,
      reversed: 3,
    };

    return rank[status];
  }

  private allowedPrismaStatusesForTransition(nextStatus: PaymentStatus): string[] {
    return [
      'pending',
      'processing',
      'succeeded',
      'completed',
      'failed',
      'reversed',
      'refunded',
    ].filter((status) => this.canApplyPaymentStatus(this.fromPrismaPaymentStatus(status), nextStatus));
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

  private async settlePaidTransaction(
    transaction: PaymentTransaction,
  ): Promise<WalletSettlementResult | WalletLedgerEntry | undefined> {
    if (transaction.status !== 'paid') {
      return undefined;
    }

    await this.recordSettledConsultationPayment(transaction);
    await this.recordSettledStorefrontPayment(transaction);

    const protectedTransactionId = this.metadataString(transaction.metadata?.protectedTransactionId);
    if (protectedTransactionId) {
      const settlement = this.protectedSettlementHandler
        ? this.protectedSettlementHandler(transaction)
        : undefined;
      const resolvedSettlement = settlement ? await settlement : undefined;
      await this.emitPaymentOutbox('protected_settlement.delegated', transaction.id, {
        reference: transaction.reference,
        protectedTransactionId,
        settled: Boolean(resolvedSettlement),
      }, `payment:${transaction.reference}:protected_settlement_delegated`);
      return resolvedSettlement;
    }

    if (transaction.purpose === 'wallet_topup') {
      const accountId =
        transaction.recipientId ||
        this.metadataString(transaction.metadata?.accountId) ||
        this.metadataString(transaction.metadata?.customerId) ||
        this.metadataString(transaction.metadata?.userId);
      const accountType = transaction.recipientType
        ? this.toWalletAccountType(transaction.recipientType)
        : 'customer';

      if (!this.wallet || !accountId || accountType !== 'customer') {
        return undefined;
      }

      const ledgerEntry = await this.wallet.recordCredit({
        accountId,
        accountType,
        amount: transaction.amount,
        currency: transaction.currency,
        reference: transaction.reference,
        reason: 'manual_credit',
        actorId: this.metadataString(transaction.metadata?.actorId),
        metadata: {
          ...(transaction.metadata || {}),
          paymentProvider: transaction.provider,
          paymentReference: transaction.reference,
          paymentPurpose: transaction.purpose,
        },
      });
      await this.emitPaymentOutbox('wallet_topup.recorded', transaction.id, {
        reference: transaction.reference,
        accountId,
        accountType,
        purpose: transaction.purpose,
        ledgerEntryId: ledgerEntry.id,
        balanceAfter: ledgerEntry.balanceAfter,
      }, `payment:${transaction.reference}:wallet_topup_recorded`);
      return ledgerEntry;
    }

    if (
      !this.wallet ||
      !transaction.recipientId ||
      !transaction.recipientType ||
      !this.isSettlementPurpose(transaction.purpose)
    ) {
      return undefined;
    }

    const settlement = await this.wallet.settlePayment({
      amount: transaction.amount,
      recipientId: transaction.recipientId,
      recipientType: this.toWalletAccountType(transaction.recipientType),
      reference: transaction.reference,
      currency: transaction.currency,
      purpose: transaction.purpose,
      metadata: {
        ...(transaction.metadata || {}),
        paymentProvider: transaction.provider,
        paymentReference: transaction.reference,
        paymentPurpose: transaction.purpose,
      },
    });
    await this.emitPaymentOutbox('settlement.recorded', transaction.id, {
      reference: transaction.reference,
      recipientId: transaction.recipientId,
      recipientType: transaction.recipientType,
      purpose: transaction.purpose,
      settlementReference: settlement.reference,
      platformLedgerEntryId: settlement.platformEntry.id,
      recipientLedgerEntryId: settlement.recipientEntry.id,
    }, `payment:${transaction.reference}:settlement_recorded`);
    return settlement;
  }

  private classifyRefundWebhookEvent(
    event?: string,
    status?: string,
  ): RefundWebhookOutcome | undefined {
    const normalizedEvent = `${event || ''}`.trim().toLowerCase();
    const normalizedStatus = `${status || ''}`.trim().toLowerCase();
    const blob = `${normalizedEvent} ${normalizedStatus}`;
    if (!blob.includes('refund')) {
      return undefined;
    }

    if (
      normalizedEvent.includes('refund.failed') ||
      normalizedStatus === 'failed' ||
      (normalizedEvent.includes('refund') &&
        (normalizedStatus.includes('fail') || normalizedStatus.includes('declin')))
    ) {
      return 'failed';
    }

    if (
      normalizedEvent.includes('refund.pending') ||
      normalizedEvent.includes('refund.processing') ||
      normalizedEvent.includes('needs-attention') ||
      normalizedStatus === 'pending' ||
      normalizedStatus === 'processing' ||
      normalizedStatus === 'needs-attention'
    ) {
      return 'processing';
    }

    if (
      normalizedEvent.includes('refund.processed') ||
      normalizedEvent.includes('refund.success') ||
      normalizedStatus === 'processed' ||
      normalizedStatus === 'success' ||
      normalizedStatus === 'succeeded' ||
      normalizedStatus === 'refunded'
    ) {
      return 'succeeded';
    }

    return 'processing';
  }

  private async processRefundWebhook(input: {
    readonly provider: PaymentProviderName;
    readonly event?: string;
    readonly eventId: string;
    readonly reference?: string;
    readonly payload: Record<string, unknown>;
    readonly receipt: WebhookReceipt;
    readonly signature: WebhookSignatureVerification;
    readonly correlation: CorrelationIds;
    readonly refundOutcome: RefundWebhookOutcome;
    readonly duplicate: boolean;
  }): Promise<PaymentWebhookResult> {
    const paymentReference = input.reference
      ? this.normalizeReference(input.reference)
      : undefined;
    const transaction = paymentReference
      ? await this.getTransactionResolved(paymentReference)
      : undefined;
    const correlationResult = await this.correlatePaymentRefundResolved({
      provider: input.provider,
      paymentReference,
      payload: input.payload,
    });

    if (correlationResult.kind === 'ambiguous') {
      await this.markWebhookFailed(input.receipt, new Error('refund_ambiguous'));
      this.audit?.log({
        action: 'payment.webhook.refund_ambiguous',
        entityType: 'payment_webhook',
        entityId: input.eventId,
        metadata: {
          ...input.correlation,
          provider: input.provider,
          paymentReference,
          event: input.event,
          refundOutcome: input.refundOutcome,
          candidateCount: correlationResult.candidateCount,
        },
      });
      return Object.freeze({
        accepted: false,
        duplicate: false,
        reason: 'refund_ambiguous',
        signature: input.signature,
        receipt: input.receipt,
        transaction,
      });
    }

    if (correlationResult.kind !== 'matched') {
      await this.markWebhookFailed(input.receipt, new Error('refund_unknown'));
      this.audit?.log({
        action: 'payment.webhook.refund_unknown',
        entityType: 'payment_webhook',
        entityId: input.eventId,
        metadata: {
          ...input.correlation,
          provider: input.provider,
          paymentReference,
          event: input.event,
          refundOutcome: input.refundOutcome,
        },
      });
      return Object.freeze({
        accepted: false,
        duplicate: false,
        reason: 'refund_unknown',
        signature: input.signature,
        receipt: input.receipt,
        transaction,
      });
    }

    const refund = correlationResult.refund;

    // Successful terminal events must carry material refund identity — do not invent refs.
    if (input.refundOutcome === 'succeeded') {
      const successProviderRefundId = this.extractProviderRefundId(input.payload);
      const successWebhookRefundReference = this.extractWebhookRefundReference(input.payload);
      if (!successProviderRefundId && !successWebhookRefundReference) {
        await this.markWebhookFailed(input.receipt, new Error('refund_identity_incomplete'));
        await this.recordRefundStatusConflict({
          refund,
          incomingStatus: 'succeeded',
          eventId: input.eventId,
          provider: input.provider,
          payload: input.payload,
          classification: 'identity_mismatch',
        });
        return Object.freeze({
          accepted: false,
          duplicate: false,
          reason: 'refund_identity_incomplete',
          signature: input.signature,
          receipt: input.receipt,
          transaction,
          refund: this.cloneRefund(refund),
        });
      }
    }

    if (refund.provider !== input.provider) {
      await this.markWebhookFailed(input.receipt, new Error('refund_provider_mismatch'));
      return Object.freeze({
        accepted: false,
        duplicate: false,
        reason: 'refund_provider_mismatch',
        signature: input.signature,
        receipt: input.receipt,
        transaction,
        refund: this.cloneRefund(refund),
      });
    }

    if (paymentReference && refund.paymentReference !== paymentReference) {
      await this.markWebhookFailed(input.receipt, new Error('refund_payment_mismatch'));
      return Object.freeze({
        accepted: false,
        duplicate: false,
        reason: 'refund_payment_mismatch',
        signature: input.signature,
        receipt: input.receipt,
        transaction,
        refund: this.cloneRefund(refund),
      });
    }

    const amountCurrency = this.extractRefundWebhookAmountCurrency(
      input.payload,
      refund.provider,
    );
    if (
      typeof amountCurrency.amount === 'number' &&
      this.roundMoney(amountCurrency.amount) !== this.roundMoney(refund.amount)
    ) {
      await this.markWebhookFailed(input.receipt, new Error('refund_amount_mismatch'));
      return Object.freeze({
        accepted: false,
        duplicate: false,
        reason: 'refund_amount_mismatch',
        signature: input.signature,
        receipt: input.receipt,
        transaction,
        refund: this.cloneRefund(refund),
      });
    }
    if (amountCurrency.currency && amountCurrency.currency !== refund.currency) {
      await this.markWebhookFailed(input.receipt, new Error('refund_currency_mismatch'));
      return Object.freeze({
        accepted: false,
        duplicate: false,
        reason: 'refund_currency_mismatch',
        signature: input.signature,
        receipt: input.receipt,
        transaction,
        refund: this.cloneRefund(refund),
      });
    }

    const providerRefundId =
      this.extractProviderRefundId(input.payload) ||
      refund.providerRefundId;

    const desiredStatus: RefundStatus = input.refundOutcome;
    const transitionAllowed = this.canApplyRefundStatus(refund.status, desiredStatus);
    let updated = refund;
    let statusTransitionApplied = false;

    if (!transitionAllowed && refund.status !== desiredStatus) {
      await this.recordRefundStatusConflict({
        refund,
        incomingStatus: desiredStatus,
        eventId: input.eventId,
        provider: input.provider,
        payload: input.payload,
        classification: 'contradictory_webhook',
      });
      if (providerRefundId && !refund.providerRefundId) {
        updated = this.replaceRefund(refund, {
          providerRefundId,
          providerPayload: input.payload,
        });
        const persisted = await this.persistRefund(updated);
        updated = persisted.refund;
      }
    } else if (desiredStatus === 'failed' && transitionAllowed) {
      updated = this.replaceRefund(refund, {
        status: 'failed',
        failureReason:
          this.metadataString((input.payload as any)?.message) ||
          this.metadataString((input.payload as any)?.data?.message) ||
          'provider_refund_failed',
        providerRefundId,
        providerPayload: input.payload,
      });
      const persisted = await this.persistRefund(updated);
      updated = persisted.refund;
      statusTransitionApplied = persisted.applied && updated.status === 'failed';
      if (!persisted.applied) {
        await this.recordRefundStatusConflict({
          refund: updated,
          incomingStatus: desiredStatus,
          eventId: input.eventId,
          provider: input.provider,
          payload: input.payload,
          classification: 'contradictory_webhook',
        });
      }
    } else if (desiredStatus === 'processing' && transitionAllowed) {
      updated = this.replaceRefund(refund, {
        status: 'processing',
        providerRefundId,
        providerPayload: input.payload,
      });
      const persisted = await this.persistRefund(updated);
      updated = persisted.refund;
      statusTransitionApplied = persisted.applied && updated.status === 'processing';
      if (!persisted.applied) {
        await this.recordRefundStatusConflict({
          refund: updated,
          incomingStatus: desiredStatus,
          eventId: input.eventId,
          provider: input.provider,
          payload: input.payload,
          classification: 'contradictory_webhook',
        });
      }
    } else if (desiredStatus === 'succeeded' && transitionAllowed) {
      if (refund.status !== 'succeeded') {
        updated = this.replaceRefund(refund, {
          status: 'succeeded',
          failureReason: undefined,
          providerRefundId,
          providerPayload: input.payload,
        });
      } else if (providerRefundId && !refund.providerRefundId) {
        updated = this.replaceRefund(refund, {
          providerRefundId,
          providerPayload: input.payload,
        });
      } else {
        updated = this.replaceRefund(refund, {
          providerPayload: input.payload,
        });
      }
      const persisted = await this.persistRefund(updated);
      updated = persisted.refund;
      // Idempotent duplicate succeeded counts as applied when DB already holds succeeded.
      statusTransitionApplied = persisted.applied && updated.status === 'succeeded';
      if (!persisted.applied) {
        await this.recordRefundStatusConflict({
          refund: updated,
          incomingStatus: desiredStatus,
          eventId: input.eventId,
          provider: input.provider,
          payload: input.payload,
          classification: 'contradictory_webhook',
        });
      }
    } else if (providerRefundId && !refund.providerRefundId) {
      updated = this.replaceRefund(refund, {
        providerRefundId,
        providerPayload: input.payload,
      });
      const persisted = await this.persistRefund(updated);
      updated = persisted.refund;
    }

    let payment = transaction;
    let reversal: PaymentReversalAccountingResult | undefined;
    if (
      desiredStatus === 'succeeded' &&
      statusTransitionApplied &&
      updated.status === 'succeeded' &&
      payment
    ) {
      if (this.isProtectedPayment(payment)) {
        const accounting = await this.buildRefundAccountingAuthoritative(payment);
        // Option A: protected reversals only for full covered amount with no open pendings.
        if (
          accounting.pendingAmount > 0.0001 ||
          accounting.succeededAmount + 0.0001 < payment.amount
        ) {
          this.audit?.log({
            action: 'payment.refund.protected_partial_reversal_blocked',
            entityType: 'payment_refund',
            entityId: updated.id,
            metadata: {
              paymentReference: payment.reference,
              refundReference: updated.refundReference,
              succeededAmount: accounting.succeededAmount,
              pendingAmount: accounting.pendingAmount,
              paymentAmount: payment.amount,
            },
          });
        } else {
          reversal = await this.reverseRefundAmount(payment, updated);
        }
      } else {
        reversal = await this.reverseRefundAmount(payment, updated);
      }
      payment = (await this.maybeMarkPaymentFullyRefunded(payment)) || payment;
    }

    const appliedReceipt = await this.markWebhookApplied(input.receipt, payment);
    await this.emitPaymentOutbox(
      'refund.webhook_applied',
      updated.id,
      {
        ...input.correlation,
        refundReference: updated.refundReference,
        paymentReference: updated.paymentReference,
        provider: updated.provider,
        refundStatus: updated.status,
        paymentStatus: payment?.status,
        refundOutcome: input.refundOutcome,
        reversed: Boolean(reversal),
      },
      `payment:refund:${updated.refundReference}:webhook:${input.eventId}`,
    );

    return Object.freeze({
      accepted: true,
      duplicate: input.duplicate,
      signature: input.signature,
      receipt: appliedReceipt,
      transaction: payment,
      reversal,
      refund: this.cloneRefund(updated),
    });
  }

  private async correlatePaymentRefundResolved(input: {
    readonly provider: PaymentProviderName;
    readonly paymentReference?: string;
    readonly payload: Record<string, unknown>;
  }): Promise<
    | { readonly kind: 'matched'; readonly refund: PaymentRefundRecord }
    | { readonly kind: 'unknown' }
    | { readonly kind: 'ambiguous'; readonly candidateCount: number }
  > {
    const providerRefundId = this.extractProviderRefundId(input.payload);
    const webhookRefundReference = this.extractWebhookRefundReference(input.payload);

    if (providerRefundId) {
      const byProviderId =
        Array.from(this.refundsByReference.values()).find(
          (refund) =>
            refund.provider === input.provider &&
            refund.providerRefundId === providerRefundId,
        ) ||
        (await this.findPersistedRefundByProviderRefundId(input.provider, providerRefundId));
      if (byProviderId) {
        this.storeRefund(byProviderId);
        return { kind: 'matched', refund: byProviderId };
      }
    }

    if (webhookRefundReference) {
      const normalizedRef = this.normalizeReference(webhookRefundReference);
      const byReference =
        this.refundsByReference.get(normalizedRef) ||
        (await this.findPersistedRefundByReference(normalizedRef));
      if (byReference) {
        this.storeRefund(byReference);
        return { kind: 'matched', refund: byReference };
      }
      // Explicit merchant/provider refund reference that does not resolve must not
      // fall through to ambiguous amount-based correlation against another refund.
      return { kind: 'unknown' };
    }

    if (!input.paymentReference) {
      return { kind: 'unknown' };
    }

    await this.hydrateRefundsForPayment(input.paymentReference);
    const candidates = this.listRefunds({
      paymentReference: input.paymentReference,
      provider: input.provider,
    });
    const amountCurrency = this.extractRefundWebhookAmountCurrency(
      input.payload,
      input.provider,
    );

    if (typeof amountCurrency.amount === 'number') {
      const amountMatches = candidates.filter(
        (refund) => this.roundMoney(refund.amount) === amountCurrency.amount,
      );
      const openAmountMatches = amountMatches.filter(
        (refund) => refund.status === 'pending' || refund.status === 'processing',
      );
      if (openAmountMatches.length === 1) {
        return { kind: 'matched', refund: openAmountMatches[0] };
      }
      if (openAmountMatches.length > 1) {
        return { kind: 'ambiguous', candidateCount: openAmountMatches.length };
      }
      const succeededAmountMatches = amountMatches.filter(
        (refund) => refund.status === 'succeeded',
      );
      if (succeededAmountMatches.length === 1) {
        return { kind: 'matched', refund: succeededAmountMatches[0] };
      }
      if (succeededAmountMatches.length > 1) {
        return { kind: 'ambiguous', candidateCount: succeededAmountMatches.length };
      }
    }

    const open = candidates.filter(
      (refund) => refund.status === 'pending' || refund.status === 'processing',
    );
    if (open.length === 1) {
      return { kind: 'matched', refund: open[0] };
    }
    if (open.length > 1) {
      return { kind: 'ambiguous', candidateCount: open.length };
    }

    return { kind: 'unknown' };
  }

  private canApplyRefundStatus(current: RefundStatus, next: RefundStatus): boolean {
    if (current === next) {
      return true;
    }
    // Terminal states are sticky; contradictory webhooks must not downgrade or reopen.
    if (current === 'succeeded' || current === 'failed') {
      return false;
    }
    if (current === 'pending') {
      return next === 'processing' || next === 'succeeded' || next === 'failed';
    }
    if (current === 'processing') {
      return next === 'succeeded' || next === 'failed';
    }
    return false;
  }

  /**
   * Source statuses from which a DB write of `next` is permitted.
   * Includes `next` itself so duplicate/idempotent deliveries can refresh non-status fields
   * without opening a race that overwrites a different terminal state.
   */
  private statusesAllowingTransitionTo(next: RefundStatus): RefundStatus[] {
    switch (next) {
      case 'pending':
        return ['pending'];
      case 'processing':
        return ['pending', 'processing'];
      case 'succeeded':
        return ['pending', 'processing', 'succeeded'];
      case 'failed':
        return ['pending', 'processing', 'failed'];
      default:
        return [];
    }
  }

  private isProtectedPayment(transaction: PaymentTransaction): boolean {
    return Boolean(
      this.metadataString(transaction.metadata?.protectedTransactionId) ||
        transaction.metadata?.protectedCheckout === true,
    );
  }

  private assertProtectedRefundPolicy(
    transaction: PaymentTransaction,
    amount: number,
    remainingAmount: number,
  ): void {
    if (!this.isProtectedPayment(transaction)) {
      return;
    }
    // Option A: reject partial protected/escrow refunds before provider submission.
    if (this.roundMoney(amount) !== this.roundMoney(remainingAmount)) {
      throw new Error(
        'Protected/escrow payments only allow a full remaining refund; partial protected refunds are not supported',
      );
    }
  }

  private async recordRefundStatusConflict(input: {
    readonly refund: PaymentRefundRecord;
    readonly incomingStatus: RefundStatus;
    readonly eventId: string;
    readonly provider: PaymentProviderName;
    readonly payload: Record<string, unknown>;
    readonly classification?:
      | 'contradictory_webhook'
      | 'provider_status_mismatch'
      | 'ambiguous_submission'
      | 'provider_lookup_unavailable'
      | 'authoritative_not_found'
      | 'identity_mismatch'
      | 'wallet_reversal_failure'
      | 'accounting_discrepancy';
  }): Promise<void> {
    const providerRefundId =
      this.extractProviderRefundId(input.payload) || input.refund.providerRefundId;
    const classification = input.classification || 'contradictory_webhook';
    this.audit?.log({
      action: 'payment.refund.status_conflict',
      entityType: 'payment_refund',
      entityId: input.refund.id,
      metadata: {
        refundReference: input.refund.refundReference,
        paymentReference: input.refund.paymentReference,
        currentStatus: input.refund.status,
        incomingStatus: input.incomingStatus,
        provider: input.provider,
        eventId: input.eventId,
        providerRefundId,
        classification,
      },
    });

    const model = (this.prisma as any)?.paymentRefundReconciliationCase;
    if (!model?.create) {
      return;
    }

    // Sanitized evidence only — never store raw secrets or full PII payloads.
    const evidence = {
      eventId: input.eventId,
      provider: input.provider,
      providerRefundId,
      webhookRefundReference: this.extractWebhookRefundReference(input.payload),
      payloadStatus:
        this.metadataString((input.payload as any)?.data?.status) ||
        this.metadataString((input.payload as any)?.status),
      payloadEvent:
        this.metadataString((input.payload as any)?.event) ||
        this.metadataString((input.payload as any)?.type),
    };

    try {
      await model.create({
        data: {
          id: this.createId('refund_recon'),
          paymentReference: input.refund.paymentReference,
          refundReference: input.refund.refundReference,
          provider: input.provider,
          merchantRefundReference: input.refund.refundReference,
          providerRefundReference: providerRefundId,
          previousStatus: input.refund.status,
          incomingStatus: input.incomingStatus,
          classification,
          evidence,
          status: 'open',
          updatedAt: new Date(),
        },
      });
    } catch (error) {
      logRuntimeEvent({
        event: 'payment.refund.reconciliation_case_persist_failed',
        metadata: {
          refundReference: input.refund.refundReference,
          classification,
          message: error instanceof Error ? error.message : String(error),
        },
      });
    }
  }

  private extractWebhookRefundReference(payload: Record<string, unknown>): string | undefined {
    const data =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;
    const preferred =
      this.metadataString(data.refund_reference) ||
      this.metadataString(data.merchant_reference) ||
      this.metadataString(payload.refund_reference);
    if (preferred) {
      return preferred;
    }
    const reference = this.metadataString(data.reference);
    // Prefer merchant refund references; avoid treating original payment references as refund refs.
    if (reference && /^LN-REFUND-/i.test(reference)) {
      return reference;
    }
    return reference;
  }

  private extractRefundWebhookAmountCurrency(
    payload: Record<string, unknown>,
    provider: PaymentProviderName,
  ): {
    readonly amount?: number;
    readonly currency?: string;
  } {
    const data =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;
    const rawAmount = data.amount ?? data.refund_amount ?? data.paid_amount;
    const currencyRaw = data.currency ?? data.currency_code;
    const currency =
      typeof currencyRaw === 'string' && currencyRaw.trim()
        ? this.normalizeCurrency(currencyRaw)
        : undefined;

    let amount: number | undefined;
    if (typeof rawAmount === 'number' && Number.isFinite(rawAmount)) {
      amount =
        provider === 'paystack' ? this.roundMoney(rawAmount / 100) : this.roundMoney(rawAmount);
    } else if (typeof rawAmount === 'string' && rawAmount.trim() && Number.isFinite(Number(rawAmount))) {
      const parsed = Number(rawAmount);
      amount = provider === 'paystack' ? this.roundMoney(parsed / 100) : this.roundMoney(parsed);
    }

    return { amount, currency };
  }

  /**
   * Protected/escrow handlers must return an explicit success signal.
   * Vague or empty objects are treated as unsuccessful (fail closed).
   */
  private isSuccessfulProtectedReversalResult(
    result: PaymentReversalAccountingResult | undefined,
  ): boolean {
    if (!result || typeof result !== 'object') {
      return false;
    }
    const record = result as Record<string, unknown>;
    if (record.ok === false || record.success === false || record.reversed === false) {
      return false;
    }
    if (record.ok === true || record.success === true || record.reversed === true) {
      return true;
    }
    if (record.completed === true) {
      return true;
    }
    if (typeof record.reversedAmount === 'number') {
      return true;
    }
    if (record.platform && typeof record.platform === 'object') {
      return true;
    }
    if (record.recipient && typeof record.recipient === 'object') {
      return true;
    }
    return false;
  }

  private async reverseRefundAmount(
    transaction: PaymentTransaction,
    refund: PaymentRefundRecord,
  ): Promise<PaymentReversalAccountingResult | undefined> {
    if (
      refund.metadata?.ledgerReversalCompleted === true ||
      this.metadataString(refund.metadata?.ledgerReversalCompleted) === 'true'
    ) {
      return undefined;
    }

    const reversalStatus: Extract<PaymentStatus, 'refunded' | 'reversed'> = 'refunded';
    const protectedTransactionId = this.metadataString(transaction.metadata?.protectedTransactionId);
    if (protectedTransactionId) {
      // Fail closed: protected/escrow funds must never mark ledger reversal complete
      // without an explicit successful handler result. Do not fall back to wallet debit.
      if (!this.protectedReversalHandler) {
        await this.recordRefundStatusConflict({
          refund,
          incomingStatus: refund.status,
          eventId: `protected-reversal-missing:${refund.refundReference}`,
          provider: refund.provider,
          payload: { protectedTransactionId },
          classification: 'wallet_reversal_failure',
        });
        throw new Error(
          `Protected reversal handler is required for protectedTransactionId=${protectedTransactionId}`,
        );
      }

      let reversal: PaymentReversalAccountingResult | undefined;
      try {
        reversal = await this.protectedReversalHandler(transaction, reversalStatus);
      } catch (error) {
        await this.recordRefundStatusConflict({
          refund,
          incomingStatus: refund.status,
          eventId: `protected-reversal-error:${refund.refundReference}`,
          provider: refund.provider,
          payload: {
            protectedTransactionId,
            message: error instanceof Error ? error.message : String(error),
          },
          classification: 'wallet_reversal_failure',
        });
        throw error;
      }

      if (!this.isSuccessfulProtectedReversalResult(reversal)) {
        await this.recordRefundStatusConflict({
          refund,
          incomingStatus: refund.status,
          eventId: `protected-reversal-incomplete:${refund.refundReference}`,
          provider: refund.provider,
          payload: { protectedTransactionId, reversed: false },
          classification: 'wallet_reversal_failure',
        });
        throw new Error(
          `Protected reversal handler returned an unsuccessful result for ${protectedTransactionId}`,
        );
      }

      await this.markRefundLedgerReversalCompleted(refund);
      await this.emitPaymentOutbox(
        'protected_reversal.delegated',
        transaction.id,
        {
          reference: transaction.reference,
          protectedTransactionId,
          reversalStatus,
          refundReference: refund.refundReference,
          reversed: true,
        },
        `payment:${transaction.reference}:refund:${refund.refundReference}:protected_reversal`,
      );
      return reversal;
    }

    if (transaction.purpose === 'wallet_topup') {
      const accountId =
        transaction.recipientId ||
        this.metadataString(transaction.metadata?.accountId) ||
        this.metadataString(transaction.metadata?.customerId) ||
        this.metadataString(transaction.metadata?.userId);
      const accountType = transaction.recipientType
        ? this.toWalletAccountType(transaction.recipientType)
        : 'customer';

      if (!this.wallet || !accountId || accountType !== 'customer') {
        return undefined;
      }

      const reversal = await this.wallet.reverseCredit({
        accountId,
        accountType,
        amount: refund.amount,
        currency: refund.currency,
        reference: `payment:${transaction.reference}:refund:${refund.refundReference}:wallet_topup_reversal`,
        reason: 'refund',
        actorId: this.metadataString(transaction.metadata?.actorId),
        originalReference: transaction.reference,
        metadata: {
          ...(transaction.metadata || {}),
          paymentProvider: transaction.provider,
          paymentReference: transaction.reference,
          paymentPurpose: transaction.purpose,
          refundReference: refund.refundReference,
          paymentReversalStatus: reversalStatus,
        },
      });
      await this.markRefundLedgerReversalCompleted(refund, {
        reversalReference: reversal.reference,
        ledgerEntryId: reversal.entry?.id,
      });
      await this.emitPaymentOutbox(
        'wallet_topup.reversed',
        transaction.id,
        {
          reference: transaction.reference,
          refundReference: refund.refundReference,
          accountId,
          accountType,
          purpose: transaction.purpose,
          reversalReference: reversal.reference,
          reversedAmount: reversal.reversedAmount,
          shortfallAmount: reversal.shortfallAmount,
          ledgerEntryId: reversal.entry?.id,
        },
        `payment:${transaction.reference}:refund:${refund.refundReference}:wallet_topup_reversed`,
      );
      return reversal;
    }

    if (
      !this.wallet ||
      !transaction.recipientId ||
      !transaction.recipientType ||
      !this.isSettlementPurpose(transaction.purpose)
    ) {
      return undefined;
    }

    const reversal = await this.wallet.reverseSettlement({
      amount: refund.amount,
      recipientId: transaction.recipientId,
      recipientType: this.toWalletAccountType(transaction.recipientType),
      reference: transaction.reference,
      reversalReference: `payment:${transaction.reference}:refund:${refund.refundReference}:settlement_reversal`,
      currency: refund.currency,
      purpose: transaction.purpose,
      metadata: {
        ...(transaction.metadata || {}),
        paymentProvider: transaction.provider,
        paymentReference: transaction.reference,
        paymentPurpose: transaction.purpose,
        refundReference: refund.refundReference,
        paymentReversalStatus: reversalStatus,
      },
    });
    await this.markRefundLedgerReversalCompleted(refund, {
      reversalReference: reversal.reversalReference,
      platformLedgerEntryId: reversal.platformEntry?.id,
      recipientLedgerEntryId: reversal.recipientEntry?.id,
    });
    await this.emitPaymentOutbox(
      'settlement.reversed',
      transaction.id,
      {
        reference: transaction.reference,
        refundReference: refund.refundReference,
        recipientId: transaction.recipientId,
        recipientType: transaction.recipientType,
        purpose: transaction.purpose,
        settlementReference: reversal.originalReference,
        reversalReference: reversal.reversalReference,
        fullyReversed: reversal.fullyReversed,
        platformShortfallAmount: reversal.platformShortfallAmount,
        recipientShortfallAmount: reversal.recipientShortfallAmount,
        platformLedgerEntryId: reversal.platformEntry?.id,
        recipientLedgerEntryId: reversal.recipientEntry?.id,
      },
      `payment:${transaction.reference}:refund:${refund.refundReference}:settlement_reversed`,
    );
    return reversal;
  }

  private async markRefundLedgerReversalCompleted(
    refund: PaymentRefundRecord,
    details: Record<string, unknown> = {},
  ): Promise<PaymentRefundRecord> {
    const updated = this.withRefundSubmitMetadata(refund, {
      ledgerReversalCompleted: true,
      ledgerReversalCompletedAt: new Date().toISOString(),
      ...details,
    });
    await this.persistRefund(updated);
    await this.emitPaymentOutbox(
      'refund.ledger_reversal_completed',
      updated.id,
      {
        refundReference: updated.refundReference,
        paymentReference: updated.paymentReference,
        ...details,
      },
      `payment:refund:${updated.refundReference}:ledger_reversal_completed`,
    );
    return updated;
  }

  private async maybeMarkPaymentFullyRefunded(
    transaction: PaymentTransaction,
  ): Promise<PaymentTransaction | undefined> {
    const accounting = await this.buildRefundAccountingAuthoritative(transaction);
    if (accounting.pendingAmount > 0) {
      return this.cloneTransaction(transaction);
    }
    if (accounting.succeededAmount + 0.0001 < transaction.amount) {
      return this.cloneTransaction(transaction);
    }
    return this.applyWebhookStatus(transaction.reference, 'refunded');
  }

  private async reverseSettledTransaction(
    transaction: PaymentTransaction,
    incomingStatus: PaymentStatus,
  ): Promise<PaymentReversalAccountingResult | undefined> {
    if (
      (transaction.status !== 'refunded' && transaction.status !== 'reversed') ||
      (incomingStatus !== 'refunded' && incomingStatus !== 'reversed')
    ) {
      return undefined;
    }

    // Correlated PaymentRefund successes reverse via reverseRefundAmount.
    // This path remains for chargebacks/disputes (full payment reversal).
    if (incomingStatus === 'refunded') {
      return undefined;
    }

    const reversalStatus = transaction.status;
    const protectedTransactionId = this.metadataString(transaction.metadata?.protectedTransactionId);
    if (protectedTransactionId) {
      const reversal = this.protectedReversalHandler
        ? await this.protectedReversalHandler(transaction, reversalStatus)
        : undefined;
      await this.emitPaymentOutbox('protected_reversal.delegated', transaction.id, {
        reference: transaction.reference,
        protectedTransactionId,
        reversalStatus,
        reversed: Boolean(reversal),
      }, `payment:${transaction.reference}:protected_reversal_delegated:${reversalStatus}`);
      return reversal;
    }

    if (transaction.purpose === 'wallet_topup') {
      const accountId =
        transaction.recipientId ||
        this.metadataString(transaction.metadata?.accountId) ||
        this.metadataString(transaction.metadata?.customerId) ||
        this.metadataString(transaction.metadata?.userId);
      const accountType = transaction.recipientType
        ? this.toWalletAccountType(transaction.recipientType)
        : 'customer';

      if (!this.wallet || !accountId || accountType !== 'customer') {
        return undefined;
      }

      const reversal = await this.wallet.reverseCredit({
        accountId,
        accountType,
        amount: transaction.amount,
        currency: transaction.currency,
        reference: `payment:${transaction.reference}:${reversalStatus}:wallet_topup_reversal`,
        reason: 'refund',
        actorId: this.metadataString(transaction.metadata?.actorId),
        originalReference: transaction.reference,
        metadata: {
          ...(transaction.metadata || {}),
          paymentProvider: transaction.provider,
          paymentReference: transaction.reference,
          paymentPurpose: transaction.purpose,
          paymentReversalStatus: reversalStatus,
        },
      });
      await this.emitPaymentOutbox('wallet_topup.reversed', transaction.id, {
        reference: transaction.reference,
        accountId,
        accountType,
        purpose: transaction.purpose,
        reversalReference: reversal.reference,
        reversedAmount: reversal.reversedAmount,
        shortfallAmount: reversal.shortfallAmount,
        ledgerEntryId: reversal.entry?.id,
      }, `payment:${transaction.reference}:wallet_topup_reversed:${reversalStatus}`);
      return reversal;
    }

    if (
      !this.wallet ||
      !transaction.recipientId ||
      !transaction.recipientType ||
      !this.isSettlementPurpose(transaction.purpose)
    ) {
      return undefined;
    }

    const reversal = await this.wallet.reverseSettlement({
      amount: transaction.amount,
      recipientId: transaction.recipientId,
      recipientType: this.toWalletAccountType(transaction.recipientType),
      reference: transaction.reference,
      reversalReference: `payment:${transaction.reference}:${reversalStatus}:settlement_reversal`,
      currency: transaction.currency,
      purpose: transaction.purpose,
      metadata: {
        ...(transaction.metadata || {}),
        paymentProvider: transaction.provider,
        paymentReference: transaction.reference,
        paymentPurpose: transaction.purpose,
        paymentReversalStatus: reversalStatus,
      },
    });
    await this.emitPaymentOutbox('settlement.reversed', transaction.id, {
      reference: transaction.reference,
      recipientId: transaction.recipientId,
      recipientType: transaction.recipientType,
      purpose: transaction.purpose,
      settlementReference: reversal.originalReference,
      reversalReference: reversal.reversalReference,
      fullyReversed: reversal.fullyReversed,
      platformShortfallAmount: reversal.platformShortfallAmount,
      recipientShortfallAmount: reversal.recipientShortfallAmount,
      platformLedgerEntryId: reversal.platformEntry?.id,
      recipientLedgerEntryId: reversal.recipientEntry?.id,
    }, `payment:${transaction.reference}:settlement_reversed:${reversalStatus}`);
    return reversal;
  }

  private async recordSettledConsultationPayment(transaction: PaymentTransaction) {
    if (transaction.purpose !== 'consultation' || !this.consultationPaidHandler) {
      return;
    }

    const consultationId =
      this.metadataString(transaction.metadata?.consultationId) ||
      this.metadataString(transaction.metadata?.entityId);
    if (!consultationId) {
      return;
    }

    await this.consultationPaidHandler(consultationId);
  }

  private async recordSettledStorefrontPayment(transaction: PaymentTransaction) {
    if (transaction.purpose !== 'order' || transaction.status !== 'paid' || !this.storefrontPaidHandler) {
      return;
    }

    const orderId =
      this.metadataString(transaction.metadata?.orderId) ||
      (transaction.metadata?.entityType === 'storefront_order'
        ? this.metadataString(transaction.metadata?.entityId)
        : undefined);

    await this.storefrontPaidHandler({
      orderId,
      paymentReference: transaction.reference,
      settled: true,
      amount: transaction.amount,
      currency: transaction.currency,
      recipientId: transaction.recipientId,
      customerId:
        this.metadataString(transaction.metadata?.customerId) ||
        this.metadataString(transaction.metadata?.userId),
    });
  }

  private isSettlementPurpose(purpose: PaymentPurpose): purpose is Exclude<PaymentPurpose, 'wallet_topup' | 'other'> {
    return ['order', 'consultation', 'subscription', 'room_rental', 'tip'].includes(purpose);
  }

  private toWalletAccountType(recipientType: PaymentRecipientType): WalletAccountType {
    if (recipientType === 'platform') {
      return 'platform';
    }

    if (recipientType === 'customer') {
      return 'customer';
    }

    return recipientType;
  }

  private async hydrateFromPrisma(): Promise<void> {
    if (!this.prisma) {
      return;
    }

    await this.hydrateTransactionsFromPrisma().catch(() => undefined);
    await this.hydrateWebhookReceiptsFromPrisma().catch(() => undefined);
    await this.hydrateReconciliationReportsFromPrisma().catch(() => undefined);
    await this.hydrateRefundsFromPrisma().catch(() => undefined);
  }

  private async hydrateTransactionsFromPrisma(): Promise<void> {
    const model = this.prisma?.paymentTransaction;
    if (!model?.findMany) {
      return;
    }

    const rows = await model.findMany({ orderBy: { createdAt: 'asc' } });
    for (const row of Array.isArray(rows) ? rows : []) {
      const transaction = this.transactionFromPrisma(row);
      this.transactions.set(transaction.reference, transaction);
    }
  }

  private async hydrateMissingTransactionsFromPrisma(): Promise<void> {
    const model = this.prisma?.paymentTransaction;
    if (!model?.findMany) {
      return;
    }

    const rows = await model.findMany({ orderBy: { createdAt: 'asc' } });
    for (const row of Array.isArray(rows) ? rows : []) {
      const reference = this.normalizeReference(row?.reference);
      if (!reference || this.transactions.has(reference)) {
        continue;
      }

      const transaction = this.transactionFromPrisma(row);
      this.transactions.set(transaction.reference, transaction);
    }
  }

  private async hydrateTransactionFromPrisma(reference: string): Promise<void> {
    const normalized = this.normalizeReference(reference);
    if (!normalized || this.transactions.has(normalized)) {
      return;
    }

    const model = this.prisma?.paymentTransaction;
    if (!model?.findUnique) {
      return;
    }

    const row = await model.findUnique({ where: { reference: normalized } });
    if (!row || this.transactions.has(this.normalizeReference(row.reference))) {
      return;
    }

    const transaction = this.transactionFromPrisma(row);
    this.transactions.set(transaction.reference, transaction);
  }

  private async hydrateWebhookReceiptsFromPrisma(): Promise<void> {
    const model = this.prisma?.paymentWebhookReceipt;
    if (!model?.findMany) {
      return;
    }

    const rows = await model.findMany({ orderBy: { firstReceivedAt: 'asc' } });
    for (const row of Array.isArray(rows) ? rows : []) {
      const receipt = this.webhookReceiptFromPrisma(row);
      this.webhookReceipts.set(receipt.key, receipt);
    }
  }

  private async hydrateReconciliationReportsFromPrisma(): Promise<void> {
    const model = this.prisma?.paymentReconciliationReport;
    if (!model?.findMany) {
      return;
    }

    const rows = await model.findMany({ orderBy: { createdAt: 'asc' } });
    for (const row of Array.isArray(rows) ? rows : []) {
      const summary = this.recordFromJson(row.summary);
      if (summary?.id) {
        this.reconciliationReports.set(
          String(summary.id),
          this.cloneReconciliationReport(summary as unknown as PaymentReconciliationReport),
        );
      }
    }
  }

  private async hydrateRefundsFromPrisma(): Promise<void> {
    const model = this.prisma?.paymentRefund;
    if (!model?.findMany) {
      return;
    }

    const rows = await model.findMany({ orderBy: { createdAt: 'asc' } });
    for (const row of Array.isArray(rows) ? rows : []) {
      this.storeRefund(this.refundFromPrisma(row));
    }
  }

  private storeRefund(refund: PaymentRefundRecord): void {
    this.refundsByReference.set(refund.refundReference, refund);
    this.refundsByIdempotency.set(refund.idempotencyKey, refund);
  }

  private replaceRefund(
    current: PaymentRefundRecord,
    patch: Partial<
      Pick<
        PaymentRefundRecord,
        'status' | 'failureReason' | 'providerPayload' | 'providerRefundId'
      >
    >,
  ): PaymentRefundRecord {
    const updated = Object.freeze({
      ...current,
      ...patch,
      failureReason: Object.prototype.hasOwnProperty.call(patch, 'failureReason')
        ? patch.failureReason
        : current.failureReason,
      providerPayload: patch.providerPayload
        ? Object.freeze({ ...patch.providerPayload })
        : current.providerPayload,
      updatedAt: new Date().toISOString(),
    });
    this.storeRefund(updated);
    return updated;
  }

  private cloneRefund(refund: PaymentRefundRecord): PaymentRefundRecord {
    return Object.freeze({
      ...refund,
      providerPayload: refund.providerPayload
        ? Object.freeze({ ...refund.providerPayload })
        : undefined,
      metadata: refund.metadata ? Object.freeze({ ...refund.metadata }) : undefined,
    });
  }

  private buildRefundAccounting(transaction: PaymentTransaction): PaymentRefundAccounting {
    const refunds = this.listRefunds({ paymentReference: transaction.reference });
    return this.summarizeRefundAccounting(transaction, refunds);
  }

  private summarizeRefundAccounting(
    transaction: PaymentTransaction,
    refunds: ReadonlyArray<PaymentRefundRecord>,
  ): PaymentRefundAccounting {
    let committedAmount = 0;
    let succeededAmount = 0;
    let pendingAmount = 0;

    for (const refund of refunds) {
      if (refund.status === 'failed') {
        continue;
      }
      committedAmount = this.roundMoney(committedAmount + refund.amount);
      if (refund.status === 'succeeded') {
        succeededAmount = this.roundMoney(succeededAmount + refund.amount);
      } else {
        pendingAmount = this.roundMoney(pendingAmount + refund.amount);
      }
    }

    const remainingAmount = this.roundMoney(Math.max(0, transaction.amount - committedAmount));
    return Object.freeze({
      paymentReference: transaction.reference,
      paymentAmount: transaction.amount,
      currency: transaction.currency,
      committedAmount,
      succeededAmount,
      pendingAmount,
      remainingAmount,
      refunds,
    });
  }

  /**
   * Database-authoritative refund totals so partial refunds completed on other
   * instances are included before marking a payment fully refunded.
   */
  private async buildRefundAccountingAuthoritative(
    transaction: PaymentTransaction,
  ): Promise<PaymentRefundAccounting> {
    if (this.prisma?.paymentRefund?.findMany) {
      const rows = await this.prisma.paymentRefund.findMany({
        where: { paymentReference: this.normalizeReference(transaction.reference) },
      });
      const refunds = (Array.isArray(rows) ? rows : []).map((row) => {
        const refund = this.refundFromPrisma(row);
        this.storeRefund(refund);
        return refund;
      });
      return this.summarizeRefundAccounting(transaction, refunds);
    }
    await this.hydrateRefundsForPayment(transaction.reference);
    return this.buildRefundAccounting(transaction);
  }

  private refundStatusFromProviderPayload(payload: Readonly<Record<string, unknown>>): {
    readonly status: RefundStatus;
    readonly failureReason?: string;
  } {
    const topStatus = `${payload.status ?? ''}`.trim().toLowerCase();
    if (topStatus === 'false' || topStatus === 'failed' || topStatus === 'error') {
      return {
        status: 'failed',
        failureReason:
          this.metadataString(payload.message) ||
          this.metadataString(payload.error) ||
          'provider_refund_rejected',
      };
    }

    const data =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;
    const dataStatus = `${data.status ?? data.refund_status ?? ''}`.trim().toLowerCase();
    // Init acknowledgements with pending/processing stay "processing".
    // Only definitive processed/success means money-return confirmation from the provider API.
    if (
      dataStatus === 'success' ||
      dataStatus === 'succeeded' ||
      dataStatus === 'processed'
    ) {
      return { status: 'succeeded' };
    }
    if (dataStatus === 'failed' || dataStatus === 'declined' || dataStatus === 'error') {
      return {
        status: 'failed',
        failureReason:
          this.metadataString(data.message) ||
          this.metadataString(payload.message) ||
          'provider_refund_failed',
      };
    }

    return { status: 'processing' };
  }

  private extractProviderRefundId(
    payload: Readonly<Record<string, unknown>>,
  ): string | undefined {
    const data =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;
    const candidates = [data.id, data.refund_id, data.reference, payload.id];
    for (const candidate of candidates) {
      if (typeof candidate === 'number' && Number.isFinite(candidate)) {
        return String(candidate);
      }
      const asText = this.metadataString(candidate);
      if (asText) {
        return asText;
      }
    }
    return undefined;
  }

  private refundFromPrisma(row: any): PaymentRefundRecord {
    return Object.freeze({
      id: String(row.id),
      refundReference: this.normalizeReference(row.refundReference),
      idempotencyKey: `${row.idempotencyKey || ''}`.trim(),
      paymentReference: this.normalizeReference(row.paymentReference),
      paymentTransactionId: row.paymentTransactionId
        ? String(row.paymentTransactionId)
        : undefined,
      provider: this.assertAllowedProvider(String(row.provider) as PaymentProviderName),
      amount: this.numberFromPrisma(row.amount),
      currency: this.normalizeCurrency(row.currency),
      status: this.fromPrismaRefundStatus(row.status),
      reason: row.reason ? String(row.reason) : undefined,
      providerRefundId: row.providerRefundId ? String(row.providerRefundId) : undefined,
      providerPayload: this.recordFromJson(row.providerPayload) || undefined,
      requestedByUserId: row.requestedByUserId ? String(row.requestedByUserId) : undefined,
      failureReason: row.failureReason ? String(row.failureReason) : undefined,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
      metadata: this.recordFromJson(row.metadata) || undefined,
    });
  }

  private fromPrismaRefundStatus(status: unknown): RefundStatus {
    const normalized = `${status || ''}`.trim().toLowerCase();
    if (
      normalized === 'pending' ||
      normalized === 'processing' ||
      normalized === 'succeeded' ||
      normalized === 'failed'
    ) {
      return normalized;
    }
    return 'pending';
  }

  private async findPersistedRefundByIdempotency(
    idempotencyKey: string,
  ): Promise<PaymentRefundRecord | undefined> {
    if (!this.prisma?.paymentRefund?.findUnique) {
      return undefined;
    }
    const row = await this.prisma.paymentRefund.findUnique({ where: { idempotencyKey } });
    return row ? this.refundFromPrisma(row) : undefined;
  }

  private async findPersistedRefundByReference(
    refundReference: string,
  ): Promise<PaymentRefundRecord | undefined> {
    if (!this.prisma?.paymentRefund?.findUnique) {
      return undefined;
    }
    const row = await this.prisma.paymentRefund.findUnique({
      where: { refundReference },
    });
    return row ? this.refundFromPrisma(row) : undefined;
  }

  private async findPersistedRefundByProviderRefundId(
    provider: PaymentProviderName,
    providerRefundId: string,
  ): Promise<PaymentRefundRecord | undefined> {
    if (!this.prisma?.paymentRefund?.findFirst) {
      return undefined;
    }
    const row = await this.prisma.paymentRefund.findFirst({
      where: {
        provider: provider as any,
        providerRefundId,
      },
      orderBy: { createdAt: 'asc' },
    });
    return row ? this.refundFromPrisma(row) : undefined;
  }

  /**
   * Persist a refund with database-authoritative status transitions.
   * Status writes use conditional updateMany so a delayed/failed terminal event
   * cannot overwrite a committed succeeded (and vice versa) across instances.
   */
  private async persistRefund(
    refund: PaymentRefundRecord,
  ): Promise<{ readonly applied: boolean; readonly refund: PaymentRefundRecord }> {
    if (!this.prisma?.paymentRefund?.upsert) {
      return { applied: true, refund };
    }

    let paymentTransactionId = refund.paymentTransactionId;
    if (paymentTransactionId && this.prisma.paymentTransaction?.findUnique) {
      const linked = await this.prisma.paymentTransaction.findUnique({
        where: { id: paymentTransactionId },
        select: { id: true },
      });
      if (!linked) {
        paymentTransactionId = undefined;
      }
    }

    const updateData = {
      status: refund.status as any,
      reason: refund.reason,
      providerRefundId: refund.providerRefundId,
      providerPayload: refund.providerPayload
        ? this.jsonObject(refund.providerPayload)
        : undefined,
      failureReason: refund.failureReason,
      metadata: refund.metadata ? this.jsonObject(refund.metadata) : undefined,
      amount: refund.amount,
      currency: refund.currency,
      paymentTransactionId,
      updatedAt: new Date(refund.updatedAt),
    };

    const existing = this.prisma.paymentRefund.findUnique
      ? await this.prisma.paymentRefund.findUnique({
          where: { refundReference: refund.refundReference },
          select: { id: true, status: true },
        })
      : null;

    if (!existing) {
      try {
        await this.prisma.paymentRefund.create({
          data: {
            id: refund.id,
            refundReference: refund.refundReference,
            idempotencyKey: refund.idempotencyKey,
            paymentReference: refund.paymentReference,
            paymentTransactionId,
            provider: refund.provider as any,
            amount: refund.amount,
            currency: refund.currency,
            status: refund.status as any,
            reason: refund.reason,
            providerRefundId: refund.providerRefundId,
            providerPayload: refund.providerPayload
              ? this.jsonObject(refund.providerPayload)
              : undefined,
            requestedByUserId: refund.requestedByUserId,
            failureReason: refund.failureReason,
            metadata: refund.metadata ? this.jsonObject(refund.metadata) : undefined,
            createdAt: new Date(refund.createdAt),
            updatedAt: new Date(refund.updatedAt),
          },
        });
        this.storeRefund(refund);
        return { applied: true, refund };
      } catch (error) {
        // Unique race: another instance created the row; fall through to CAS update.
        const code = (error as { code?: string } | undefined)?.code;
        if (code !== 'P2002') {
          throw error;
        }
      }
    }

    const allowedFrom = this.statusesAllowingTransitionTo(refund.status);
    const claimed = await this.prisma.paymentRefund.updateMany({
      where: {
        refundReference: refund.refundReference,
        status: { in: allowedFrom as any },
      },
      data: updateData,
    });

    if (claimed.count === 1) {
      this.storeRefund(refund);
      return { applied: true, refund };
    }

    // Losing writer: reload authoritative row and restore in-memory cache.
    const row = await this.prisma.paymentRefund.findUnique({
      where: { refundReference: refund.refundReference },
    });
    if (!row) {
      this.storeRefund(refund);
      return { applied: false, refund };
    }
    const authoritative = this.refundFromPrisma(row);
    this.storeRefund(authoritative);

    // Same terminal status from a concurrent duplicate is idempotent success.
    if (authoritative.status === refund.status) {
      return { applied: true, refund: authoritative };
    }

    return { applied: false, refund: authoritative };
  }

  private transactionFromPrisma(row: any): PaymentTransaction {
    const metadata = this.recordFromJson(row.metadata) ?? {};
    const split = metadata.split && typeof metadata.split === 'object'
      ? metadata.split as PaymentSplit
      : this.calculateSplit(this.numberFromPrisma(row.amount));
    const providerPayload = metadata.providerPayload && typeof metadata.providerPayload === 'object'
      ? metadata.providerPayload as Record<string, unknown>
      : {};

    return Object.freeze({
      id: row.id,
      reference: row.reference,
      provider: this.assertAllowedProvider(String(row.provider).toLowerCase() as PaymentProviderName),
      amount: this.numberFromPrisma(row.amount),
      currency: row.currency || 'NGN',
      status: this.fromPrismaPaymentStatus(row.status),
      purpose: (row.purpose || 'other') as PaymentPurpose,
      recipientType: metadata.recipientType as PaymentRecipientType | undefined,
      recipientId: this.metadataString(metadata.recipientId),
      split,
      providerPayload: Object.freeze({ ...providerPayload }),
      createdAt: this.isoFromPrisma(row.createdAt),
      updatedAt: this.isoFromPrisma(row.updatedAt),
      metadata: Object.freeze({ ...metadata }),
    });
  }

  private webhookReceiptFromPrisma(row: any): WebhookReceipt {
    const receivedAt = this.isoFromPrisma(row.firstReceivedAt);
    return Object.freeze({
      key: row.key,
      provider: this.assertAllowedProvider(String(row.provider).toLowerCase() as PaymentProviderName),
      eventId: row.eventId,
      processingStatus: this.webhookProcessingStatusFromPrisma(row.processingStatus),
      firstSeen: true,
      duplicate: false,
      receivedCount: Number(row.receivedCount || 1),
      duplicateCount: Number(row.duplicateCount || 0),
      processingAttempts: Number(row.processingAttempts || 0),
      signatureVerified: Boolean(row.signatureVerified),
      receivedAt,
      lastReceivedAt: this.isoFromPrisma(row.lastReceivedAt),
      transactionReference: this.metadataString(row.transactionReference),
      providerEvent: this.metadataString(row.providerEvent),
      providerStatus: this.metadataString(row.providerStatus),
      lastError: this.metadataString(row.lastError),
      claimedAt: row.claimedAt ? this.isoFromPrisma(row.claimedAt) : undefined,
      leaseUntil: row.leaseUntil ? this.isoFromPrisma(row.leaseUntil) : undefined,
      appliedAt: row.appliedAt ? this.isoFromPrisma(row.appliedAt) : undefined,
      failedAt: row.failedAt ? this.isoFromPrisma(row.failedAt) : undefined,
      payload: this.recordFromJson(row.payload),
    });
  }

  private webhookProcessingStatusFromPrisma(status: unknown): WebhookProcessingStatus {
    const statuses: WebhookProcessingStatus[] = [
      'received',
      'processing',
      'applied',
      'failed',
      'retryable',
    ];
    return statuses.includes(status as WebhookProcessingStatus)
      ? (status as WebhookProcessingStatus)
      : 'received';
  }

  private fromPrismaPaymentStatus(status: unknown): PaymentStatus {
    switch (status) {
      case 'completed':
      case 'succeeded':
        return 'paid';
      case 'reversed':
        return 'reversed';
      case 'refunded':
        return 'refunded';
      case 'failed':
        return 'failed';
      case 'processing':
      case 'pending':
      default:
        return 'initialized';
    }
  }

  private numberFromPrisma(value: unknown): number {
    return this.roundMoney(Number(value));
  }

  private recordFromJson(value: unknown): Record<string, any> | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    return JSON.parse(JSON.stringify(value));
  }

  private isoFromPrisma(value: unknown): string {
    return value instanceof Date ? value.toISOString() : new Date(value as string).toISOString();
  }

  private async persistPaymentTransaction(transaction: PaymentTransaction): Promise<void> {
    if (!this.prisma) {
      return;
    }

    const userId = this.metadataString(transaction.metadata?.userId);
    const user = userId
      ? await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
      : undefined;
    const wallet = user
      ? await this.prisma.wallet.findFirst({
          where: { userId: user.id, currency: transaction.currency },
          select: { id: true },
        })
      : undefined;
    const data = {
      id: transaction.id,
      provider: transaction.provider as any,
      reference: transaction.reference,
      providerRef: this.metadataString(transaction.providerPayload.reference),
      userId: user?.id,
      walletId: wallet?.id,
      amount: transaction.amount,
      currency: transaction.currency,
      purpose: transaction.purpose,
      status: this.toPrismaPaymentStatus(transaction.status) as any,
      metadata: this.jsonObject({
        ...(transaction.metadata || {}),
        recipientId: transaction.recipientId,
        recipientType: transaction.recipientType,
        split: transaction.split,
        providerPayload: transaction.providerPayload,
        localPaymentStatus: transaction.status,
      }),
      verifiedAt: transaction.status === 'paid' ? new Date(transaction.updatedAt) : undefined,
    };

    const write = async (client: any) => {
      await client.paymentTransaction.upsert({
        where: { reference: transaction.reference },
        update: data,
        create: data,
      });
      await this.emitPaymentOutbox('transaction.persisted', transaction.id, {
        reference: transaction.reference,
        provider: transaction.provider,
        amount: transaction.amount,
        currency: transaction.currency,
        purpose: transaction.purpose,
        status: transaction.status,
        recipientType: transaction.recipientType,
        recipientId: transaction.recipientId,
      }, `payment:${transaction.reference}:persisted:${transaction.status}`, client);
    };

    if (typeof (this.prisma as any).$transaction === 'function') {
      await (this.prisma as any).$transaction((tx: any) => write(tx));
      return;
    }

    await write(this.prisma);
  }

  private async persistWebhookReceipt(receipt: WebhookReceipt): Promise<void> {
    if (!this.prisma) {
      return;
    }

    await this.prisma.paymentWebhookReceipt.upsert({
      where: { key: receipt.key },
      update: {
        processingStatus: receipt.processingStatus as any,
        transactionReference: receipt.transactionReference,
        providerEvent: receipt.providerEvent,
        providerStatus: receipt.providerStatus,
        receivedCount: receipt.receivedCount,
        duplicateCount: receipt.duplicateCount,
        processingAttempts: receipt.processingAttempts,
        signatureVerified: receipt.signatureVerified,
        payload: receipt.payload ? this.jsonObject(receipt.payload) : undefined,
        lastError: receipt.lastError,
        claimedAt: receipt.claimedAt ? new Date(receipt.claimedAt) : undefined,
        leaseUntil: receipt.leaseUntil ? new Date(receipt.leaseUntil) : null,
        appliedAt: receipt.appliedAt ? new Date(receipt.appliedAt) : undefined,
        failedAt: receipt.failedAt ? new Date(receipt.failedAt) : undefined,
        lastReceivedAt: new Date(receipt.lastReceivedAt),
      },
      create: {
        provider: receipt.provider as any,
        eventId: receipt.eventId,
        key: receipt.key,
        processingStatus: receipt.processingStatus as any,
        transactionReference: receipt.transactionReference,
        providerEvent: receipt.providerEvent,
        providerStatus: receipt.providerStatus,
        receivedCount: receipt.receivedCount,
        duplicateCount: receipt.duplicateCount,
        processingAttempts: receipt.processingAttempts,
        signatureVerified: receipt.signatureVerified,
        payload: receipt.payload ? this.jsonObject(receipt.payload) : undefined,
        lastError: receipt.lastError,
        claimedAt: receipt.claimedAt ? new Date(receipt.claimedAt) : undefined,
        leaseUntil: receipt.leaseUntil ? new Date(receipt.leaseUntil) : undefined,
        appliedAt: receipt.appliedAt ? new Date(receipt.appliedAt) : undefined,
        failedAt: receipt.failedAt ? new Date(receipt.failedAt) : undefined,
        firstReceivedAt: new Date(receipt.receivedAt),
        lastReceivedAt: new Date(receipt.lastReceivedAt),
      },
    });
  }

  private async persistReconciliationReport(report: PaymentReconciliationReport): Promise<void> {
    if (!this.prisma) {
      return;
    }

    const write = async (client: any) => {
      await client.paymentReconciliationReport.upsert({
        where: { id: report.id },
        update: {
          provider: report.filters.provider as any,
          filters: this.jsonObject(report.filters),
          summary: this.jsonObject(report as unknown as Record<string, unknown>),
        },
        create: {
          id: report.id,
          provider: report.filters.provider as any,
          filters: this.jsonObject(report.filters),
          summary: this.jsonObject(report as unknown as Record<string, unknown>),
          createdAt: new Date(report.generatedAt),
        },
      });
      await this.emitPaymentOutbox('reconciliation_report.persisted', report.id, {
        filters: report.filters,
        transactionCount: report.transactionCount,
        providerRecordCount: report.providerRecordCount,
        mismatchCount: report.mismatches.length,
      }, `payment:reconciliation:${report.id}:persisted`, client);
    };

    if (typeof (this.prisma as any).$transaction === 'function') {
      await (this.prisma as any).$transaction((tx: any) => write(tx));
      return;
    }

    await write(this.prisma);
  }

  private async emitPaymentOutbox(
    action: string,
    aggregateId: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
    client?: any,
  ): Promise<void> {
    this.publishPaymentRealtime(action, aggregateId, payload, idempotencyKey);
    await this.outbox?.enqueueDomainEvent('payment', action, aggregateId, {
      ...payload,
      emittedAt: new Date().toISOString(),
    }, {
      aggregateType: 'payment',
      idempotencyKey,
      correlationId: this.metadataString(payload.reference) || idempotencyKey,
      causationId: this.metadataString(payload.eventId),
      client,
    });
  }

  private publishPaymentRealtime(
    action: string,
    aggregateId: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
  ): void {
    try {
      this.realtime?.publish({
        domain: 'payment',
        event: `payment.${action}`,
        userIds: [
          this.metadataString(payload.userId),
          this.metadataString(payload.actorId),
          this.metadataString(payload.accountId),
          this.metadataString(payload.recipientId),
          this.metadataString(payload.customerId),
          aggregateId,
        ].filter((id): id is string => Boolean(id)),
        aggregateType: 'payment',
        aggregateId,
        idempotencyKey,
        correlationId: this.metadataString(payload.reference) || idempotencyKey,
        causationId: this.metadataString(payload.eventId),
        payload: {
          ...payload,
          action,
          aggregateId,
        },
      });
    } catch {
      // Payment REST/webhook reconciliation remains authoritative if realtime fanout fails.
    }
  }

  private metadataString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private metadataNumber(value: unknown): number | undefined {
    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? this.roundMoney(parsed) : undefined;
  }

  private toPrismaPaymentStatus(status: PaymentStatus): string {
    switch (status) {
      case 'paid':
        return 'completed';
      case 'refunded':
        return 'refunded';
      case 'reversed':
        return 'reversed';
      case 'failed':
      case 'abandoned':
        return 'failed';
      case 'initialized':
      default:
        return 'pending';
    }
  }

  private jsonObject(value: Record<string, unknown>): Record<string, unknown> {
    return JSON.parse(JSON.stringify(value));
  }

  private normalizePaymentStatus(status?: string, event?: string): PaymentStatus {
    const normalized = `${status || ''} ${event || ''}`.toLowerCase();

    // Refund events are handled by classifyRefundWebhookEvent / processRefundWebhook.
    // Never map refund.failed (or any refund*) onto payment "refunded" here.
    if (normalized.indexOf('refund') >= 0) {
      return 'initialized';
    }

    if (
      normalized.indexOf('revers') >= 0 ||
      normalized.indexOf('chargeback') >= 0 ||
      normalized.indexOf('dispute') >= 0
    ) {
      return 'reversed';
    }

    if (
      normalized.indexOf('success') >= 0 ||
      normalized.indexOf('successful') >= 0 ||
      normalized.indexOf('paid') >= 0
    ) {
      return 'paid';
    }

    if (normalized.indexOf('abandon') >= 0 || normalized.indexOf('expired') >= 0) {
      return 'abandoned';
    }

    if (normalized.indexOf('fail') >= 0 || normalized.indexOf('declin') >= 0) {
      return 'failed';
    }

    return 'initialized';
  }

  private paymentProviderUnavailable(error: unknown): ServiceUnavailableException {
    const message = error instanceof Error ? error.message : 'Payment provider is unavailable';
    const secretMissing = /SECRET_KEY is required|required for live/i.test(message);
    return new ServiceUnavailableException({
      status: 'unavailable',
      paid: false,
      walletCredited: false,
      reason: secretMissing ? 'provider_secret_missing' : 'provider_unavailable',
      message: secretMissing
        ? 'Payment provider secrets are not configured. No charge was made and the wallet was not credited.'
        : `Payment could not be started. No charge was made and the wallet was not credited. ${message}`,
    });
  }

  private statusFromProviderVerify(body: unknown): PaymentStatus | undefined {
    const data = this.providerVerifyData(body);
    if (!data) {
      return undefined;
    }

    const record = body as Record<string, unknown>;
    const providerOk =
      record.status === true || record.status === 'true' || record.status === 'success';
    const raw = `${data.status || data.transaction_status || ''}`.trim().toLowerCase();
    if (!raw) {
      return undefined;
    }

    if (
      providerOk &&
      (raw === 'success' || raw === 'successful' || raw === 'paid' || raw === 'completed')
    ) {
      return 'paid';
    }

    if (raw === 'failed' || raw === 'fail' || raw === 'declined') {
      return 'failed';
    }

    if (raw === 'abandoned' || raw === 'expired') {
      return 'abandoned';
    }

    return undefined;
  }

  private providerVerifyMismatch(
    local: PaymentTransaction,
    body: unknown,
  ): string | undefined {
    const data = this.providerVerifyData(body);
    if (!data) {
      return 'provider_payload_invalid';
    }

    const providerReference = `${data.reference || data.payment_reference || data.tx_ref || ''}`.trim();
    if (!providerReference) {
      return 'provider_reference_missing';
    }
    if (providerReference !== local.reference) {
      return 'provider_reference_mismatch';
    }

    const providerCurrency = this.firstString(data.currency, data.currency_code);
    if (!providerCurrency) {
      return 'provider_currency_missing';
    }
    if (this.normalizeCurrency(providerCurrency) !== this.normalizeCurrency(local.currency)) {
      return 'provider_currency_mismatch';
    }

    const rawAmount = data.amount ?? data.paid_amount ?? data.amount_paid;
    if (typeof rawAmount !== 'number' || !Number.isFinite(rawAmount)) {
      return 'provider_amount_missing';
    }
    const normalized =
      local.provider === 'paystack' ? this.roundMoney(rawAmount / 100) : this.roundMoney(rawAmount);
    if (normalized !== this.roundMoney(local.amount)) {
      return 'provider_amount_mismatch';
    }

    return undefined;
  }

  private providerVerifyData(body: unknown): Record<string, unknown> | undefined {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return undefined;
    }
    const record = body as Record<string, unknown>;
    if (record.data && typeof record.data === 'object' && !Array.isArray(record.data)) {
      return record.data as Record<string, unknown>;
    }
    return undefined;
  }

  /** Normalize webhook payload into the verify envelope shape `{ data: {...} }`. */
  private webhookVerifyBody(
    payload: Record<string, unknown>,
    provider: PaymentProviderName,
  ): Record<string, unknown> {
    if (payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)) {
      return payload;
    }
    // Some adapters may flatten fields; wrap so providerVerifyData can read them.
    return { data: payload, provider };
  }

  private isCustomerWalletCredit(
    settlement: WalletSettlementResult | WalletLedgerEntry | undefined,
  ): boolean {
    return Boolean(
      settlement &&
        typeof settlement === 'object' &&
        'direction' in settlement &&
        settlement.direction === 'credit',
    );
  }

  private providerFor(provider: PaymentProviderName): ProviderClient {
    switch (this.assertAllowedProvider(provider)) {
      case 'paystack':
        return this.paystackProvider;
      case 'korapay':
        return this.korapayProvider;
      default:
        throw new Error('Unsupported payment provider');
    }
  }

  private assertAllowedProvider(provider: PaymentProviderName): PaymentProviderName {
    if (ALLOWED_PROVIDERS.indexOf(provider) < 0) {
      throw new Error('Only Paystack and Korapay payments are supported');
    }

    return provider;
  }

  private assertStoresCannotReceiveTips(
    purpose: PaymentPurpose | undefined,
    recipientType: PaymentRecipientType | undefined,
  ): void {
    if (purpose === 'tip' && (recipientType === 'store' || recipientType === 'storefront')) {
      throw new Error('Stores cannot receive tips; use storefront orders for store revenue');
    }
  }

  private assertPositiveAmount(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Amount must be a positive number');
    }
  }

  private assertFortySixtySplit(split: PaymentSplit): void {
    if (
      split.platformPercentage !== 40 ||
      split.recipientPercentage !== 60 ||
      this.roundMoney(split.platformAmount + split.recipientAmount) !== split.grossAmount
    ) {
      throw new Error('Payment split must remain 40/60 and balance to the gross amount');
    }
  }

  private assertSameTransactionIntent(
    existing: PaymentTransaction,
    input: {
      readonly amount: number;
      readonly provider: PaymentProviderName;
      readonly currency: string;
      readonly purpose: PaymentPurpose;
      readonly recipientType?: PaymentRecipientType;
      readonly recipientId?: string;
    },
  ): void {
    if (
      existing.amount !== input.amount ||
      existing.provider !== input.provider ||
      existing.currency !== input.currency ||
      existing.purpose !== input.purpose ||
      existing.recipientType !== input.recipientType ||
      existing.recipientId !== input.recipientId
    ) {
      throw new Error('Payment reference already exists with different transaction details');
    }
  }

  private collectProviderMismatches(
    local: PaymentReconciliationReportRecord,
    providerRecord: PaymentReconciliationProviderRecord,
    mismatches: PaymentReconciliationMismatch[],
  ): void {
    if (providerRecord.provider && providerRecord.provider !== local.provider) {
      mismatches.push({
        reference: local.reference,
        field: 'provider',
        local: local.provider,
        provider: providerRecord.provider,
      });
    }

    if (
      typeof providerRecord.amount === 'number' &&
      this.roundMoney(providerRecord.amount) !== local.amount
    ) {
      mismatches.push({
        reference: local.reference,
        field: 'amount',
        local: local.amount,
        provider: this.roundMoney(providerRecord.amount),
      });
    }

    if (
      providerRecord.currency &&
      this.normalizeCurrency(providerRecord.currency) !== local.currency
    ) {
      mismatches.push({
        reference: local.reference,
        field: 'currency',
        local: local.currency,
        provider: this.normalizeCurrency(providerRecord.currency),
      });
    }

    if (
      providerRecord.status &&
      this.normalizePaymentStatus(providerRecord.status) !== local.status
    ) {
      mismatches.push({
        reference: local.reference,
        field: 'status',
        local: local.status,
        provider: this.normalizePaymentStatus(providerRecord.status),
      });
    }
  }

  private resolveWebhookEventId(
    eventId: string | undefined,
    payload: Record<string, unknown>,
    reference?: string,
    event?: string,
  ): string {
    const candidate =
      eventId ||
      this.firstString(
        payload.eventId,
        payload.id,
        payload.reference,
        this.recordValue(payload.data, 'eventId'),
        this.recordValue(payload.data, 'id'),
        this.recordValue(payload.data, 'reference'),
      ) ||
      [reference, event, this.extractWebhookStatus(payload)].filter(Boolean).join(':');

    if (!candidate) {
      throw new Error('Webhook event id is required');
    }

    return candidate;
  }

  private extractWebhookEvent(payload: Record<string, unknown>): string | undefined {
    return this.firstString(payload.event, this.recordValue(payload.data, 'event'));
  }

  private extractWebhookReference(
    payload: Record<string, unknown>,
    event?: string,
  ): string | undefined {
    const normalizedEvent = `${event || ''}`.toLowerCase();
    if (
      normalizedEvent.includes('refund') ||
      normalizedEvent.includes('revers') ||
      normalizedEvent.includes('chargeback') ||
      normalizedEvent.includes('dispute')
    ) {
      return this.firstString(
        payload.payment_reference,
        payload.transaction_reference,
        this.recordValue(payload.data, 'payment_reference'),
        this.recordValue(payload.data, 'transaction_reference'),
        this.recordValue(this.recordValue(payload.data, 'payment'), 'reference'),
        this.recordValue(this.recordValue(payload.data, 'transaction'), 'reference'),
        payload.reference,
        this.recordValue(payload.data, 'reference'),
      );
    }

    return this.firstString(
      payload.reference,
      payload.transaction_reference,
      payload.payment_reference,
      this.recordValue(payload.data, 'reference'),
      this.recordValue(payload.data, 'transaction_reference'),
      this.recordValue(payload.data, 'payment_reference'),
      this.recordValue(this.recordValue(payload.data, 'transaction'), 'reference'),
    );
  }

  private extractWebhookStatus(payload: Record<string, unknown>): string | undefined {
    return this.firstString(
      payload.status,
      payload.transaction_status,
      this.recordValue(payload.data, 'status'),
      this.recordValue(payload.data, 'transaction_status'),
    );
  }

  private recordValue(value: unknown, key: string): unknown {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)[key]
      : undefined;
  }

  private firstString(...values: unknown[]): string | undefined {
    const value = values.find((candidate) => {
      return typeof candidate === 'string' && candidate.trim().length > 0;
    });

    return typeof value === 'string' ? value.trim() : undefined;
  }

  private headerValue(
    headers: Record<string, string | string[] | undefined> | undefined,
    name: string,
  ): string | string[] | undefined {
    if (!headers) {
      return undefined;
    }

    const headerName = Object.keys(headers).find(
      (candidate) => candidate.toLowerCase() === name.toLowerCase(),
    );

    return headerName ? headers[headerName] : undefined;
  }

  private signatureHeaderFor(provider: PaymentProviderName): string {
    return provider === 'paystack' ? 'x-paystack-signature' : 'x-korapay-signature';
  }

  private webhookSecretFor(provider: PaymentProviderName): string | undefined {
    if (provider === 'paystack') {
      // Prefer dedicated signing secret for modern headers; callers that need the
      // legacy API secret read PAYSTACK_SECRET_KEY directly.
      return (
        process.env.PAYSTACK_WEBHOOK_SECRET?.trim() ||
        process.env.PAYSTACK_SECRET_KEY?.trim() ||
        undefined
      );
    }

    // Korapay signs with the merchant secret key (official docs). Optional
    // KORAPAY_WEBHOOK_SECRET is only an explicit alias/override when set.
    return (
      process.env.KORAPAY_SECRET_KEY?.trim() ||
      process.env.KORA_SECRET_KEY?.trim() ||
      process.env.KORAPAY_WEBHOOK_SECRET?.trim() ||
      undefined
    );
  }

  private isWithinDateRange(createdAt: string, from?: string, to?: string): boolean {
    const created = Date.parse(createdAt);

    if (from && created < Date.parse(from)) {
      return false;
    }

    if (to && created > Date.parse(to)) {
      return false;
    }

    return true;
  }

  private emptyStatusCounts(): Record<PaymentStatus, number> {
    return {
      initialized: 0,
      paid: 0,
      failed: 0,
      abandoned: 0,
      refunded: 0,
      reversed: 0,
    };
  }

  private emptyProviderTotals(): Record<
    PaymentProviderName,
    {
      count: number;
      grossAmount: number;
      platformAmount: number;
      recipientAmount: number;
      settlementTotals: PaymentReconciliationSettlementBreakdown;
    }
  > {
    return {
      paystack: {
        count: 0,
        grossAmount: 0,
        platformAmount: 0,
        recipientAmount: 0,
        settlementTotals: this.emptySettlementBreakdown(),
      },
      korapay: {
        count: 0,
        grossAmount: 0,
        platformAmount: 0,
        recipientAmount: 0,
        settlementTotals: this.emptySettlementBreakdown(),
      },
    };
  }

  private emptySettlementBreakdown(): PaymentReconciliationSettlementBreakdown {
    return {
      providerGrossAmount: 0,
      principalAmount: 0,
      escrowFeeAmount: 0,
      platformCommissionAmount: 0,
      recipientSettlementAmount: 0,
    };
  }

  private settlementBreakdownFromSplit(
    amount: number,
    split: PaymentSplit,
  ): PaymentReconciliationSettlementBreakdown {
    return {
      providerGrossAmount: this.roundMoney(amount),
      principalAmount: this.roundMoney(split.grossAmount),
      escrowFeeAmount: 0,
      platformCommissionAmount: this.roundMoney(split.platformAmount),
      recipientSettlementAmount: this.roundMoney(split.recipientAmount),
    };
  }

  private settlementBreakdownFor(
    transaction: PaymentTransaction,
    split: PaymentSplit,
  ): PaymentReconciliationSettlementBreakdown {
    if (transaction.metadata?.protectedCheckout === true) {
      const principalAmount = this.metadataNumber(transaction.metadata.principalAmount);
      const escrowFeeAmount = this.metadataNumber(transaction.metadata.escrowFeeAmount);

      if (principalAmount !== undefined && escrowFeeAmount !== undefined) {
        const principalSplit = this.calculateSplit(principalAmount);
        return {
          providerGrossAmount: this.roundMoney(transaction.amount),
          principalAmount: this.roundMoney(principalAmount),
          escrowFeeAmount: this.roundMoney(escrowFeeAmount),
          platformCommissionAmount: this.roundMoney(principalSplit.platformAmount),
          recipientSettlementAmount: this.roundMoney(principalSplit.recipientAmount),
        };
      }
    }

    return this.settlementBreakdownFromSplit(transaction.amount, split);
  }

  private addSettlementBreakdowns(
    left: PaymentReconciliationSettlementBreakdown,
    right: PaymentReconciliationSettlementBreakdown,
  ): PaymentReconciliationSettlementBreakdown {
    return {
      providerGrossAmount: this.roundMoney(left.providerGrossAmount + right.providerGrossAmount),
      principalAmount: this.roundMoney(left.principalAmount + right.principalAmount),
      escrowFeeAmount: this.roundMoney(left.escrowFeeAmount + right.escrowFeeAmount),
      platformCommissionAmount: this.roundMoney(
        left.platformCommissionAmount + right.platformCommissionAmount,
      ),
      recipientSettlementAmount: this.roundMoney(
        left.recipientSettlementAmount + right.recipientSettlementAmount,
      ),
    };
  }

  private toReconciliationRecord(
    transaction: PaymentTransaction,
  ): PaymentReconciliationReportRecord {
    const split = this.reconciliationSplitFor(transaction);
    return Object.freeze({
      reference: transaction.reference,
      provider: transaction.provider,
      amount: transaction.amount,
      currency: transaction.currency,
      status: transaction.status,
      split,
      settlementBreakdown: this.settlementBreakdownFor(transaction, split),
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt,
    });
  }

  private reconciliationSplitFor(transaction: PaymentTransaction): PaymentSplit {
    if (transaction.metadata?.protectedCheckout === true) {
      const principalAmount = this.metadataNumber(transaction.metadata.principalAmount);
      const escrowFeeAmount = this.metadataNumber(transaction.metadata.escrowFeeAmount);

      if (principalAmount !== undefined && escrowFeeAmount !== undefined) {
        const principalSplit = this.calculateSplit(principalAmount);
        return Object.freeze({
          grossAmount: transaction.amount,
          platformAmount: this.roundMoney(principalSplit.platformAmount + escrowFeeAmount),
          recipientAmount: principalSplit.recipientAmount,
          platformPercentage: 40 as const,
          recipientPercentage: 60 as const,
        });
      }
    }

    return Object.freeze({ ...transaction.split });
  }

  private cloneTransaction(transaction: PaymentTransaction): PaymentTransaction {
    return Object.freeze({
      ...transaction,
      split: Object.freeze({ ...transaction.split }),
      providerPayload: Object.freeze({ ...transaction.providerPayload }),
      metadata: transaction.metadata ? Object.freeze({ ...transaction.metadata }) : undefined,
    });
  }

  private cloneProviderRecord(
    record: PaymentReconciliationProviderRecord,
  ): PaymentReconciliationProviderRecord {
    return Object.freeze({
      ...record,
      raw: record.raw ? Object.freeze({ ...record.raw }) : undefined,
    });
  }

  private cloneWebhookReceipt(receipt: WebhookReceipt): WebhookReceipt {
    return Object.freeze({
      ...receipt,
      payload: receipt.payload ? Object.freeze({ ...receipt.payload }) : undefined,
    });
  }

  private cloneReconciliationRecord(
    record: PaymentReconciliationReportRecord,
  ): PaymentReconciliationReportRecord {
    return Object.freeze({
      ...record,
      split: Object.freeze({ ...record.split }),
      settlementBreakdown: record.settlementBreakdown
        ? Object.freeze({ ...record.settlementBreakdown })
        : undefined,
    });
  }

  private cloneReconciliationReport(
    report: PaymentReconciliationReport,
  ): PaymentReconciliationReport {
    return Object.freeze({
      ...report,
      filters: Object.freeze({ ...report.filters }),
      totals: Object.freeze({ ...report.totals }),
      settlementTotals: report.settlementTotals
        ? Object.freeze({ ...report.settlementTotals })
        : undefined,
      byStatus: Object.freeze({ ...report.byStatus }),
      byProvider: Object.freeze({
        paystack: Object.freeze({
          ...report.byProvider.paystack,
          settlementTotals: report.byProvider.paystack.settlementTotals
            ? Object.freeze({ ...report.byProvider.paystack.settlementTotals })
            : undefined,
        }),
        korapay: Object.freeze({
          ...report.byProvider.korapay,
          settlementTotals: report.byProvider.korapay.settlementTotals
            ? Object.freeze({ ...report.byProvider.korapay.settlementTotals })
            : undefined,
        }),
      }),
      missingProviderRecords: Object.freeze([...report.missingProviderRecords]),
      unmatchedProviderRecords: Object.freeze(
        report.unmatchedProviderRecords.map((record) => this.cloneProviderRecord(record)),
      ),
      mismatches: Object.freeze(
        report.mismatches.map((mismatch) => Object.freeze({ ...mismatch })),
      ),
      records: Object.freeze(
        report.records.map((record) => this.cloneReconciliationRecord(record)),
      ),
    });
  }

  private normalizeReference(reference: string): string {
    if (!reference || !reference.trim()) {
      throw new Error('Payment reference is required');
    }

    return reference.trim();
  }

  private normalizeCurrency(currency?: string): string {
    return (currency || 'NGN').trim().toUpperCase();
  }

  private roundMoney(amount: number): number {
    return Math.round(amount * 100) / 100;
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
