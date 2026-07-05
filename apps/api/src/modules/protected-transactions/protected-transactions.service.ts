import type { OnModuleInit } from '@nestjs/common';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { createHash, randomBytes, randomInt } from 'crypto';
import {
  compactCorrelation,
  correlationFromRecord,
  logRuntimeEvent,
} from '../../common/observability/runtime-logger';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { AuditService } from '../audit/audit.service';
import { NotificationService } from '../notifications/notification.service';
import { OperationalOutboxService } from '../operational-outbox/operational-outbox.service';
import { PaymentRecipientType, PaymentService, PaymentTransaction } from '../payments/payment.service';
import {
  ConsultationService,
  type ConsultationProtectedCheckoutMetadata,
} from '../consultations/consultation.service';
import { HealthcarePilotOperationsService } from '../healthcare-marketplace-ops/healthcare-pilot-operations.service';
import { SecurityService } from '../security/security.service';
import { StorageService } from '../storage/storage.service';
import {
  WalletAccountType,
  WalletLedgerEntry,
  WalletReversalResult,
  WalletService,
  WalletSettlementResult,
  WalletSettlementReversalResult,
} from '../wallet/wallet.service';

export type TransactionProtectionMode = 'direct' | 'escrow_optional' | 'escrow_required';
export type TransactionProtectionPolicyScope = 'platform' | 'category' | 'provider' | 'product';
export type ProtectedTransactionEntityType =
  | 'storefront_order'
  | 'consultation'
  | 'healthcare_booking'
  | 'provider_service'
  | 'lab_test_order'
  | 'content_license'
  | 'product'
  | 'category'
  | 'platform';
export type EscrowTransactionStatus =
  | 'quoted'
  | 'awaiting_payment'
  | 'funded_held'
  | 'accepted'
  | 'in_progress'
  | 'completion_submitted'
  | 'release_pending'
  | 'released'
  | 'disputed'
  | 'refunded'
  | 'cancelled'
  | 'expired'
  | 'auto_release_pending';
export type EscrowReleaseMethod = 'qr' | 'pin' | 'admin_override' | 'auto_release';
export type EscrowReleaseAttemptStatus = 'accepted' | 'rejected' | 'replayed' | 'expired' | 'blocked';
export type EscrowDisputeStatus =
  | 'open'
  | 'evidence_requested'
  | 'under_review'
  | 'escalated'
  | 'resolved_released'
  | 'resolved_refunded'
  | 'resolved_split'
  | 'rejected'
  | 'cancelled';
export type TrustSignalCode =
  | 'escrow_available'
  | 'protected_checkout'
  | 'trusted_provider'
  | 'verified_transaction';

export interface EscrowFeeTierConfig {
  readonly id?: string;
  readonly minAmount: number;
  readonly maxAmount?: number;
  readonly feeAmount: number;
  readonly currency?: string;
  readonly active?: boolean;
}

export interface TransactionProtectionPolicyConfig {
  readonly scope: TransactionProtectionPolicyScope;
  readonly scopeId: string;
  readonly mode: TransactionProtectionMode;
  readonly metadata?: Record<string, unknown>;
}

export interface ProtectedTransactionQuoteInput {
  readonly amount: number;
  readonly currency?: string;
  readonly provider?: string;
  readonly productId?: string;
  readonly categoryId?: string;
  readonly requestedMode?: TransactionProtectionMode;
  readonly protectionPreference?: 'direct' | 'escrow';
}

export interface ProtectedCheckoutInput extends ProtectedTransactionQuoteInput {
  readonly buyerId?: string;
  readonly recipientId?: string;
  readonly recipientType?: PaymentRecipientType;
  readonly entityType?: ProtectedTransactionEntityType;
  readonly entityId?: string;
  readonly purpose?: 'order' | 'consultation' | 'subscription' | 'room_rental' | 'tip' | 'other';
  readonly email?: string;
  readonly callbackUrl?: string;
  readonly autoReleaseHours?: number;
  readonly paymentExpiresMinutes?: number;
  readonly metadata?: Record<string, unknown>;
}

export interface ProtectedTransactionRecord {
  readonly id: string;
  readonly protectedReference: string;
  readonly paymentReference?: string;
  readonly buyerId: string;
  readonly recipientId: string;
  readonly recipientType: PaymentRecipientType;
  readonly entityType: ProtectedTransactionEntityType;
  readonly entityId: string;
  readonly status: EscrowTransactionStatus;
  readonly protectionMode: TransactionProtectionMode;
  readonly principalAmount: number;
  readonly escrowFeeAmount: number;
  readonly totalPaymentAmount: number;
  readonly currency: string;
  readonly autoReleaseAt?: string;
  readonly paymentExpiresAt?: string;
  readonly fundedAt?: string;
  readonly releasedAt?: string;
  readonly disputedAt?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface EscrowReleaseChallengeRecord {
  readonly id: string;
  readonly escrowId: string;
  readonly method: EscrowReleaseMethod;
  readonly secretHash: string;
  readonly expiresAt: string;
  readonly usedAt?: string;
  readonly attempts: number;
  readonly actorId?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface EscrowReleaseAttemptRecord {
  readonly id: string;
  readonly escrowId: string;
  readonly challengeId?: string;
  readonly method: EscrowReleaseMethod;
  readonly status: EscrowReleaseAttemptStatus;
  readonly idempotencyKey: string;
  readonly actorId?: string;
  readonly failureReason?: string;
  readonly settlement?: WalletSettlementResult;
  readonly feeEntry?: WalletLedgerEntry;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface EscrowDisputeRecord {
  readonly id: string;
  readonly escrowId: string;
  readonly openedById: string;
  readonly status: EscrowDisputeStatus;
  readonly reason: string;
  readonly severity: 'low' | 'medium' | 'high' | 'critical';
  readonly escalationTier?: string;
  readonly resolution?: Readonly<Record<string, unknown>>;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly resolvedAt?: string;
}

export interface TrustSignalSnapshotRecord {
  readonly id: string;
  readonly escrowId?: string;
  readonly entityType: ProtectedTransactionEntityType;
  readonly entityId: string;
  readonly signal: TrustSignalCode;
  readonly active: boolean;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

const DEFAULT_FEE_TIERS: EscrowFeeTierConfig[] = [
  { id: 'escrow_fee_ngn_under_10000', minAmount: 0, maxAmount: 9999.99, feeAmount: 200 },
  { id: 'escrow_fee_ngn_10000_50000', minAmount: 10000, maxAmount: 49999.99, feeAmount: 500 },
  { id: 'escrow_fee_ngn_50000_200000', minAmount: 50000, maxAmount: 199999.99, feeAmount: 1000 },
  { id: 'escrow_fee_ngn_200000_500000', minAmount: 200000, maxAmount: 499999.99, feeAmount: 2000 },
  { id: 'escrow_fee_ngn_above_500000', minAmount: 500000, feeAmount: 4000 },
];
const MODE_RANK: Record<TransactionProtectionMode, number> = {
  direct: 0,
  escrow_optional: 1,
  escrow_required: 2,
};
const RELEASE_TTL_MS = 15 * 60_000;
const MAX_RELEASE_ATTEMPTS = 5;
const DEFAULT_AUTO_RELEASE_HOURS = 72;
const DEFAULT_PAYMENT_EXPIRES_MINUTES = 30;
const TERMINAL_ESCROW_STATUSES: EscrowTransactionStatus[] = ['released', 'refunded', 'cancelled', 'expired'];
const RELEASABLE_ESCROW_STATUSES: EscrowTransactionStatus[] = [
  'funded_held',
  'accepted',
  'in_progress',
  'completion_submitted',
];
const DISPUTABLE_ESCROW_STATUSES: EscrowTransactionStatus[] = [
  ...RELEASABLE_ESCROW_STATUSES,
  'release_pending',
  'disputed',
];
const ACTIVE_DISPUTE_STATUSES: EscrowDisputeStatus[] = [
  'open',
  'evidence_requested',
  'under_review',
  'escalated',
];
const RELEASE_ATTEMPT_HYDRATE_LIMIT = Number(
  process.env.ESCROW_RELEASE_ATTEMPT_HYDRATE_LIMIT ?? 1_000,
);
const STALE_RELEASE_PENDING_MINUTES = Number(
  process.env.ESCROW_STALE_RELEASE_PENDING_MINUTES ?? 30,
);

@Injectable()
export class ProtectedTransactionsService implements OnModuleInit {
  private feeTiers = this.loadFeeTiers();
  private readonly policies = new Map<string, TransactionProtectionPolicyConfig>();
  private readonly transactions = new Map<string, ProtectedTransactionRecord>();
  private readonly transactionsByPaymentReference = new Map<string, string>();
  private readonly challenges = new Map<string, EscrowReleaseChallengeRecord>();
  private readonly attempts = new Map<string, EscrowReleaseAttemptRecord>();
  private readonly disputes = new Map<string, EscrowDisputeRecord>();
  private readonly trustSignals = new Map<string, TrustSignalSnapshotRecord>();
  private readonly reconciliationReports = new Map<string, {
    id: string;
    generatedAt: string;
    filters: Record<string, unknown>;
    summary: Record<string, unknown>;
    records?: ReadonlyArray<ProtectedTransactionRecord>;
  }>();
  private readonly releaseLocks = new Map<string, Promise<unknown>>();
  private readonly transitions: Array<{
    id: string;
    escrowId: string;
    fromStatus?: EscrowTransactionStatus;
    toStatus: EscrowTransactionStatus;
    actorId?: string;
    reason: string;
    idempotencyKey?: string;
    metadata?: Readonly<Record<string, unknown>>;
    createdAt: string;
  }> = [];

  constructor(
    @Optional() private readonly payments?: PaymentService,
    @Optional() private readonly wallet?: WalletService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly analytics?: AnalyticsService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly security?: SecurityService,
    @Optional() private readonly storage?: StorageService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly outbox?: OperationalOutboxService,
    @Optional() private readonly pilot?: HealthcarePilotOperationsService,
    @Optional() private readonly consultations?: ConsultationService,
  ) {
    this.policies.set(this.policyKey('platform', 'default'), {
      scope: 'platform',
      scopeId: 'default',
      mode: 'direct',
      metadata: { reason: 'backward-compatible default' },
    });

    this.payments?.registerProtectedSettlementHandler((transaction) =>
      this.handlePaidPayment(transaction),
    );
    this.payments?.registerProtectedReversalHandler((transaction, reversalStatus) =>
      this.handleReversedPayment(transaction, reversalStatus),
    );
  }

  async onModuleInit() {
    await this.hydrateFromPrisma().catch(() => undefined);
  }

  configureFeeTiers(tiers: EscrowFeeTierConfig[]) {
    if (!tiers.length) {
      throw new BadRequestException('At least one escrow fee tier is required.');
    }

    this.feeTiers = tiers.map((tier) => this.normalizeFeeTier(tier));
    void this.persistFeeTiers(this.feeTiers).catch(() => undefined);
    this.audit?.log({
      action: 'escrow.fee_tiers.configured',
      entityType: 'escrow_fee_tier',
      metadata: {
        tierCount: this.feeTiers.length,
        currencies: [...new Set(this.feeTiers.map((tier) => tier.currency || 'NGN'))],
      },
    });

    return Object.freeze(this.feeTiers.map((tier) => Object.freeze({ ...tier })));
  }

  listFeeTiers() {
    return Object.freeze(this.feeTiers.map((tier) => Object.freeze({ ...tier })));
  }

  upsertPolicy(input: TransactionProtectionPolicyConfig) {
    const policy = this.normalizePolicy(input);
    this.policies.set(this.policyKey(policy.scope, policy.scopeId), policy);
    void this.persistPolicy(policy).catch(() => undefined);
    this.audit?.log({
      action: 'escrow.policy.upserted',
      entityType: 'escrow_policy',
      entityId: `${policy.scope}:${policy.scopeId}`,
      metadata: {
        scope: policy.scope,
        scopeId: policy.scopeId,
        mode: policy.mode,
      },
    });
    return Object.freeze({ ...policy, metadata: policy.metadata ? { ...policy.metadata } : undefined });
  }

  listPolicies() {
    return Object.freeze(
      Array.from(this.policies.values()).map((policy) =>
        Object.freeze({ ...policy, metadata: policy.metadata ? { ...policy.metadata } : undefined }),
      ),
    );
  }

  quote(input: ProtectedTransactionQuoteInput) {
    const amount = this.roundMoney(input.amount);
    this.assertPositiveAmount(amount);
    const currency = this.normalizeCurrency(input.currency);
    const resolvedMode = this.resolveMode(input);
    const useEscrow = this.shouldUseEscrow(resolvedMode, input.protectionPreference);
    const escrowFeeAmount = useEscrow ? this.feeFor(amount, currency) : 0;

    return Object.freeze({
      amount,
      principalAmount: amount,
      escrowFeeAmount,
      totalPaymentAmount: this.roundMoney(amount + escrowFeeAmount),
      currency,
      protectionMode: resolvedMode,
      useEscrow,
      protectedCheckoutSelected: useEscrow,
      trustSignals: this.buildTrustSignals({
        mode: resolvedMode,
        useEscrow,
        entityType: 'platform',
        entityId: input.productId || input.categoryId || input.provider || 'default',
      }),
    });
  }

  async checkout(input: ProtectedCheckoutInput) {
    const quote = this.quote(input);
    const buyerId = this.requiredString(input.buyerId, 'buyerId');
    const recipientId = this.requiredString(input.recipientId, 'recipientId');
    const recipientType = (input.recipientType || 'store') as PaymentRecipientType;
    const purpose = input.purpose || 'order';
    const entityType = input.entityType || 'storefront_order';
    const entityId =
      this.optionalString(input.entityId) ||
      this.optionalString(input.productId) ||
      this.optionalString(input.categoryId) ||
      recipientId;

    this.rateLimit(`protected-checkout:${buyerId}`, 20, 60_000);

    if (!quote.protectedCheckoutSelected) {
      const directIntent = this.payments?.initializePayment({
        amount: quote.principalAmount,
        provider: input.provider as any,
        currency: quote.currency,
        email: input.email,
        callbackUrl: input.callbackUrl,
        purpose,
        recipientId,
        recipientType,
        metadata: {
          ...(input.metadata || {}),
          buyerId,
          entityType,
          entityId,
          protectionMode: 'direct',
          protectedCheckout: false,
        },
      });

      return Object.freeze({
        mode: 'direct' as const,
        quote,
        transaction: undefined,
        paymentIntent: directIntent,
        nextActions: ['complete_provider_checkout'],
        trustSignals: quote.trustSignals,
      });
    }

    const now = new Date();
    const id = this.createId('escrow');
    const protectedReference = this.createId('LN-ESCROW');
    const paymentExpiresAt = new Date(
      now.getTime() + this.minutesToMs(input.paymentExpiresMinutes || DEFAULT_PAYMENT_EXPIRES_MINUTES),
    ).toISOString();
    const autoReleaseAt = new Date(
      now.getTime() + this.hoursToMs(input.autoReleaseHours || DEFAULT_AUTO_RELEASE_HOURS),
    ).toISOString();
    const transaction: ProtectedTransactionRecord = Object.freeze({
      id,
      protectedReference,
      buyerId,
      recipientId,
      recipientType,
      entityType,
      entityId,
      status: 'awaiting_payment',
      protectionMode: quote.protectionMode,
      principalAmount: quote.principalAmount,
      escrowFeeAmount: quote.escrowFeeAmount,
      totalPaymentAmount: quote.totalPaymentAmount,
      currency: quote.currency,
      autoReleaseAt,
      paymentExpiresAt,
      metadata: Object.freeze({
        ...(input.metadata || {}),
        productId: input.productId,
        categoryId: input.categoryId,
        provider: input.provider,
      }),
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });

    this.rememberTransaction(transaction);
    await this.recordTransition(transaction, 'awaiting_payment', 'protected_checkout_created', buyerId);
    this.snapshotTrustSignals(transaction, 'awaiting_payment');

    const paymentIntent = this.payments?.initializePayment({
      amount: transaction.totalPaymentAmount,
      provider: input.provider as any,
      currency: transaction.currency,
      email: input.email,
      callbackUrl: input.callbackUrl,
      purpose,
      recipientId,
      recipientType,
      metadata: {
        ...(input.metadata || {}),
        buyerId,
        entityType,
        entityId,
        protectedTransactionId: transaction.id,
        protectedReference: transaction.protectedReference,
        protectionMode: transaction.protectionMode,
        protectedCheckout: true,
        escrowFeeAmount: transaction.escrowFeeAmount,
        principalAmount: transaction.principalAmount,
      },
    });

    const stored = paymentIntent?.reference
      ? this.updateTransaction(transaction.id, {
          paymentReference: paymentIntent.reference,
        })
      : transaction;

    if (stored.paymentReference) {
      this.transactionsByPaymentReference.set(stored.paymentReference, stored.id);
    }
    this.syncConsultationProtectedCheckout(stored);
    await this.persistTransaction(stored);
    void this.emitLifecycle('protected_checkout.created', stored, buyerId);

    return Object.freeze({
      mode: 'escrow' as const,
      quote,
      transaction: stored,
      paymentIntent,
      nextActions: ['complete_payment', 'wait_for_funding', 'release_after_completion'],
      trustSignals: this.signalsFor(stored.entityType, stored.entityId),
    });
  }

  async handlePaidPayment(transaction: PaymentTransaction): Promise<WalletSettlementResult | undefined> {
    const escrowId = this.metadataString(transaction.metadata?.protectedTransactionId);

    if (!escrowId) {
      return undefined;
    }

    const escrow = this.requireTransaction(escrowId);

    if (transaction.status !== 'paid') {
      return undefined;
    }

    if (TERMINAL_ESCROW_STATUSES.includes(escrow.status)) {
      logRuntimeEvent({
        level: 'warn',
        event: 'escrow.payment.late_ignored',
        correlation: compactCorrelation({
          escrowId: escrow.id,
          transactionId: transaction.id || transaction.reference,
        }),
        metadata: {
          escrowStatus: escrow.status,
          paymentReference: transaction.reference,
          paymentStatus: transaction.status,
        },
      });
      this.audit?.log({
        action: 'escrow.late_payment_ignored',
        entityType: 'escrow',
        entityId: escrow.id,
        metadata: {
          escrowStatus: escrow.status,
          paymentReference: transaction.reference,
          paymentStatus: transaction.status,
        },
      });
      return undefined;
    }

    if (escrow.status === 'funded_held' || escrow.status === 'disputed') {
      return undefined;
    }

    if (this.roundMoney(transaction.amount) !== this.roundMoney(escrow.totalPaymentAmount)) {
      logRuntimeEvent({
        level: 'error',
        event: 'escrow.payment.amount_mismatch',
        correlation: compactCorrelation({
          escrowId: escrow.id,
          transactionId: transaction.id || transaction.reference,
        }),
        metadata: {
          paymentReference: transaction.reference,
          paymentAmount: transaction.amount,
          expectedAmount: escrow.totalPaymentAmount,
        },
      });
      throw new BadRequestException('Protected payment amount does not match escrow quote.');
    }

    const funded = await this.transitionTransaction(escrow.id, 'funded_held', {
      reason: 'payment_webhook_funded_hold',
      idempotencyKey: `funded:${transaction.reference}`,
      metadata: {
        paymentReference: transaction.reference,
        paymentProvider: transaction.provider,
      },
      patch: {
        paymentReference: transaction.reference,
        fundedAt: transaction.updatedAt,
      },
    });

    this.transactionsByPaymentReference.set(transaction.reference, funded.id);
    logRuntimeEvent({
      event: 'escrow.payment.funded_held',
      correlation: compactCorrelation({
        escrowId: funded.id,
        transactionId: transaction.id || transaction.reference,
      }),
      metadata: {
        escrowStatus: funded.status,
        paymentReference: transaction.reference,
        paymentProvider: transaction.provider,
      },
    });
    this.snapshotTrustSignals(funded, 'funded');
    this.syncConsultationPaid(funded);
    await this.emitLifecycle('protected_checkout.funded_held', funded);
    await this.persistTransaction(funded);

    return undefined;
  }

  async handleReversedPayment(
    transaction: PaymentTransaction,
    reversalStatus: 'refunded' | 'reversed',
  ): Promise<
    Readonly<{
      transaction: ProtectedTransactionRecord;
      settlementReversal?: WalletSettlementReversalResult;
      feeReversal?: WalletReversalResult;
      alreadyRefunded?: boolean;
    }> | undefined
  > {
    const escrowId = this.metadataString(transaction.metadata?.protectedTransactionId);

    if (!escrowId) {
      return undefined;
    }

    const escrow = this.requireTransaction(escrowId);
    if (escrow.status === 'refunded') {
      return Object.freeze({
        transaction: escrow,
        alreadyRefunded: true,
      });
    }

    let settlementReversal: WalletSettlementReversalResult | undefined;
    let feeReversal: WalletReversalResult | undefined;

    if (escrow.status === 'released') {
      settlementReversal = this.wallet
        ? await this.wallet.reverseSettlement({
            amount: escrow.principalAmount,
            recipientId: escrow.recipientId,
            recipientType: this.toWalletAccountType(escrow.recipientType),
            reference: `escrow:${escrow.id}:principal`,
            reversalReference: `escrow:${escrow.id}:${reversalStatus}:principal_reversal`,
            currency: escrow.currency,
            purpose: this.settlementPurposeFor(escrow.entityType),
            metadata: {
              ...(escrow.metadata || {}),
              protectedTransactionId: escrow.id,
              protectedReference: escrow.protectedReference,
              paymentReference: transaction.reference,
              paymentReversalStatus: reversalStatus,
            },
          })
        : undefined;
      feeReversal =
        escrow.escrowFeeAmount > 0 && this.wallet
          ? await this.wallet.reverseEscrowProtectionFee({
              amount: escrow.escrowFeeAmount,
              currency: escrow.currency,
              reference: `escrow:${escrow.id}:fee`,
              reversalReference: `escrow:${escrow.id}:${reversalStatus}:fee_reversal`,
              metadata: {
                protectedTransactionId: escrow.id,
                protectedReference: escrow.protectedReference,
                paymentReference: transaction.reference,
                paymentReversalStatus: reversalStatus,
              },
            })
          : undefined;
    }

    const refunded = await this.transitionTransaction(escrow.id, 'refunded', {
      reason: `payment_${reversalStatus}_webhook`,
      idempotencyKey: `payment-reversal:${transaction.reference}:${reversalStatus}`,
      metadata: {
        paymentReference: transaction.reference,
        paymentProvider: transaction.provider,
        paymentReversalStatus: reversalStatus,
        settlementReversalReference: settlementReversal?.reversalReference,
        settlementFullyReversed: settlementReversal?.fullyReversed,
        settlementPlatformShortfallAmount: settlementReversal?.platformShortfallAmount,
        settlementRecipientShortfallAmount: settlementReversal?.recipientShortfallAmount,
        feeReversalReference: feeReversal?.reference,
        feeShortfallAmount: feeReversal?.shortfallAmount,
      },
      patch: {
        metadata: Object.freeze({
          ...(escrow.metadata || {}),
          paymentReversalStatus: reversalStatus,
          paymentReversedAt: transaction.updatedAt,
          settlementReversalReference: settlementReversal?.reversalReference,
          settlementFullyReversed: settlementReversal?.fullyReversed,
          feeReversalReference: feeReversal?.reference,
        }),
      },
    });

    logRuntimeEvent({
      event: 'escrow.payment.reversed',
      correlation: compactCorrelation({
        escrowId: refunded.id,
        transactionId: transaction.id || transaction.reference,
      }),
      metadata: {
        escrowStatus: refunded.status,
        priorEscrowStatus: escrow.status,
        paymentReference: transaction.reference,
        paymentProvider: transaction.provider,
        paymentReversalStatus: reversalStatus,
        settlementFullyReversed: settlementReversal?.fullyReversed,
        settlementPlatformShortfallAmount: settlementReversal?.platformShortfallAmount,
        settlementRecipientShortfallAmount: settlementReversal?.recipientShortfallAmount,
        feeShortfallAmount: feeReversal?.shortfallAmount,
      },
    });
    this.snapshotTrustSignals(refunded, 'refunded');
    this.syncConsultationRefunded(refunded);
    this.emitLifecycle('protected_checkout.refunded', refunded);
    await this.persistTransaction(refunded);

    return Object.freeze({
      transaction: refunded,
      settlementReversal,
      feeReversal,
    });
  }

  async createReleaseChallenge(
    escrowId: string,
    input: { method?: EscrowReleaseMethod; actorId?: string; actorRole?: string; metadata?: Record<string, unknown> } = {},
  ) {
    const escrow = this.requireTransaction(escrowId);

    if (!this.canAttemptRelease(escrow.status)) {
      throw new BadRequestException('Escrow is not ready for release.');
    }

    const method = input.method || 'pin';
    if (method !== 'pin' && method !== 'qr') {
      throw new BadRequestException('Release challenge method must be pin or qr.');
    }

    this.assertReleaseActor(escrow, input.actorId, input.actorRole, method);
    this.rateLimit(`escrow-release-challenge:${escrow.id}:${input.actorId || 'anonymous'}`, 5, 60_000);

    const secret = method === 'pin'
      ? randomInt(100000, 999999).toString()
      : randomBytes(24).toString('base64url');
    const now = Date.now();
    const challenge: EscrowReleaseChallengeRecord = Object.freeze({
      id: this.createId('release_challenge'),
      escrowId,
      method,
      secretHash: this.hashSecret(secret),
      expiresAt: new Date(now + RELEASE_TTL_MS).toISOString(),
      attempts: 0,
      actorId: input.actorId,
      metadata: input.metadata ? Object.freeze({ ...input.metadata }) : undefined,
      createdAt: new Date(now).toISOString(),
    });

    this.challenges.set(challenge.id, challenge);
    await this.persistChallenge(challenge);
    this.audit?.log({
      actorId: input.actorId,
      action: 'escrow.release_challenge.created',
      entityType: 'escrow',
      entityId: escrow.id,
      metadata: { method, expiresAt: challenge.expiresAt },
    });

    return Object.freeze({
      ...this.publicChallenge(challenge),
      secret,
      qrPayload: method === 'qr'
        ? `lifenest://protected-transactions/${escrow.id}/release?challenge=${challenge.id}&token=${encodeURIComponent(secret)}`
        : undefined,
    });
  }

  async release(
    escrowId: string,
    input: {
      challengeId?: string;
      code?: string;
      method?: EscrowReleaseMethod;
      idempotencyKey?: string;
      actorId?: string;
      actorRole?: string;
      metadata?: Record<string, unknown>;
    } = {},
  ) {
    this.pilot?.assertNotFrozen('freeze_escrow_release');
    const method = input.method || 'pin';
    const idempotencyKey = this.requiredString(
      input.idempotencyKey || `release:${escrowId}:${method}:${input.challengeId || 'no-challenge'}`,
      'idempotencyKey',
    );
    const existingAttempt = this.attempts.get(idempotencyKey);

    if (existingAttempt) {
      logRuntimeEvent({
        event: 'escrow.release.replayed',
        correlation: compactCorrelation({
          ...correlationFromRecord(input.metadata),
          escrowId,
        }),
        metadata: {
          idempotencyKey,
          attemptId: existingAttempt.id,
          attemptStatus: existingAttempt.status,
          source: 'memory',
        },
      });
      return Object.freeze({
        replayed: true,
        transaction: this.requireTransaction(escrowId),
        attempt: existingAttempt,
      });
    }

    const persistedAttempt = await this.findReleaseAttemptByIdempotencyKey(idempotencyKey);
    if (persistedAttempt) {
      if (persistedAttempt.escrowId !== escrowId) {
        throw new ForbiddenException('Release idempotency key belongs to a different escrow.');
      }

      logRuntimeEvent({
        event: 'escrow.release.replayed',
        correlation: compactCorrelation({
          ...correlationFromRecord(input.metadata),
          escrowId,
        }),
        metadata: {
          idempotencyKey,
          attemptId: persistedAttempt.id,
          attemptStatus: persistedAttempt.status,
          source: 'persistent_attempt',
        },
      });
      return Object.freeze({
        replayed: true,
        transaction: this.requireTransaction(escrowId),
        attempt: persistedAttempt,
      });
    }

    const inFlight = this.releaseLocks.get(escrowId);
    if (inFlight) {
      await inFlight.catch(() => undefined);
      const completedAttempt = this.attempts.get(idempotencyKey);
      if (completedAttempt) {
        return Object.freeze({
          replayed: true,
          transaction: this.requireTransaction(escrowId),
          attempt: completedAttempt,
        });
      }

      const latest = this.requireTransaction(escrowId);
      if (latest.status === 'released') {
        return Object.freeze({
          replayed: true,
          transaction: latest,
          attempt: this.latestAcceptedReleaseAttempt(escrowId),
        });
      }
    }

    const operation = this.releaseUnlocked(escrowId, { ...input, method, idempotencyKey });
    this.releaseLocks.set(escrowId, operation);

    try {
      return await operation;
    } finally {
      if (this.releaseLocks.get(escrowId) === operation) {
        this.releaseLocks.delete(escrowId);
      }
    }
  }

  private async releaseUnlocked(
    escrowId: string,
    input: {
      challengeId?: string;
      code?: string;
      method: EscrowReleaseMethod;
      idempotencyKey: string;
      actorId?: string;
      actorRole?: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    const escrow = this.requireTransaction(escrowId);
    const method = input.method;
    const idempotencyKey = input.idempotencyKey;
    const correlation = compactCorrelation({
      ...correlationFromRecord(input.metadata),
      escrowId,
      transactionId: escrow.paymentReference,
    });

    logRuntimeEvent({
      event: 'escrow.release.started',
      correlation,
      metadata: {
        escrowStatus: escrow.status,
        method,
        idempotencyKey,
        actorId: input.actorId,
      },
    });

    this.assertReleaseActor(escrow, input.actorId, input.actorRole, method);

    this.rateLimit(`escrow-release:${escrow.id}:${input.actorId || 'anonymous'}`, 10, 60_000);

    if (this.openDisputeForEscrow(escrow.id)) {
      const attempt = await this.recordReleaseAttempt(escrow, {
        method,
        status: 'blocked',
        idempotencyKey,
        actorId: input.actorId,
        failureReason: 'open_dispute',
      });
      logRuntimeEvent({
        level: 'warn',
        event: 'escrow.release.blocked',
        correlation,
        metadata: {
          escrowStatus: escrow.status,
          method,
          idempotencyKey,
          attemptId: attempt.id,
          failureReason: 'open_dispute',
        },
      });
      throw new ForbiddenException({ message: 'Escrow release is frozen by an open dispute.', attempt });
    }

    if (!this.canAttemptRelease(escrow.status)) {
      const attempt = await this.recordReleaseAttempt(escrow, {
        method,
        status: 'blocked',
        idempotencyKey,
        actorId: input.actorId,
        failureReason: 'escrow_not_releasable',
      });
      logRuntimeEvent({
        level: 'warn',
        event: 'escrow.release.blocked',
        correlation,
        metadata: {
          escrowStatus: escrow.status,
          method,
          idempotencyKey,
          attemptId: attempt.id,
          failureReason: 'escrow_not_releasable',
        },
      });
      throw new BadRequestException({
        message: 'Escrow is not ready for release.',
        attempt,
      });
    }

    let challenge: EscrowReleaseChallengeRecord | undefined;
    try {
      challenge =
        method === 'admin_override' || method === 'auto_release'
          ? undefined
          : await this.verifyReleaseChallenge(escrow, input.challengeId, input.code, method);
    } catch (error) {
      await this.recordReleaseAttempt(escrow, {
        method,
        challengeId: input.challengeId,
        status: this.releaseAttemptStatusForError(error),
        idempotencyKey,
        actorId: input.actorId,
        failureReason: error instanceof Error ? error.message : 'release_verification_failed',
      });
      logRuntimeEvent({
        level: 'warn',
        event: 'escrow.release.verification_failed',
        correlation,
        metadata: {
          escrowStatus: escrow.status,
          method,
          idempotencyKey,
          challengeId: input.challengeId,
        },
        error,
      });
      throw error;
    }

    const pending = await this.transitionTransaction(escrow.id, 'release_pending', {
      actorId: input.actorId,
      reason: method === 'auto_release' ? 'auto_release_started' : 'release_verification_accepted',
      idempotencyKey: `${idempotencyKey}:pending`,
      metadata: {
        method,
        challengeId: challenge?.id,
      },
    });
    logRuntimeEvent({
      event: 'escrow.release.pending',
      correlation,
      metadata: {
        escrowStatus: pending.status,
        method,
        idempotencyKey,
        challengeId: challenge?.id,
      },
    });

    await this.assertNoActiveDisputeBeforeSettlement(pending.id);

    const settlement = this.wallet
      ? await this.wallet.settlePayment({
          amount: pending.principalAmount,
          recipientId: pending.recipientId,
          recipientType: this.toWalletAccountType(pending.recipientType),
          reference: `escrow:${pending.id}:principal`,
          currency: pending.currency,
          purpose: this.settlementPurposeFor(pending.entityType),
          metadata: {
            ...(pending.metadata || {}),
            protectedTransactionId: pending.id,
            protectedReference: pending.protectedReference,
            paymentReference: pending.paymentReference,
            escrowFeeAmount: pending.escrowFeeAmount,
            releaseMethod: method,
            releaseActorId: input.actorId,
          },
        })
      : undefined;
    const feeEntry =
      pending.escrowFeeAmount > 0 && this.wallet
        ? await this.wallet.recordEscrowProtectionFee({
            amount: pending.escrowFeeAmount,
            currency: pending.currency,
            reference: `escrow:${pending.id}:fee`,
            actorId: input.actorId,
            metadata: {
              protectedTransactionId: pending.id,
              protectedReference: pending.protectedReference,
              paymentReference: pending.paymentReference,
              releaseActorId: input.actorId,
            },
          })
        : undefined;

    await this.assertNoActiveDisputeBeforeSettlement(pending.id);
    logRuntimeEvent({
      event: 'escrow.release.settlement_executed',
      correlation,
      metadata: {
        escrowStatus: pending.status,
        method,
        idempotencyKey,
        settlementReference: `escrow:${pending.id}:principal`,
        feeReference: pending.escrowFeeAmount > 0 ? `escrow:${pending.id}:fee` : undefined,
        settlementRecorded: Boolean(settlement),
        feeRecorded: Boolean(feeEntry),
      },
    });

    const released = await this.transitionTransaction(pending.id, 'released', {
      actorId: input.actorId,
      reason: method === 'auto_release' ? 'auto_release_window_elapsed' : 'release_verified',
      idempotencyKey,
      metadata: {
        method,
        challengeId: challenge?.id,
        settlementReference: `escrow:${pending.id}:principal`,
        feeReference: pending.escrowFeeAmount > 0 ? `escrow:${pending.id}:fee` : undefined,
        ...(input.metadata || {}),
      },
      patch: {
        releasedAt: new Date().toISOString(),
      },
    });

    if (challenge) {
      await this.markChallengeUsed(challenge.id);
    }

    const attempt = await this.recordReleaseAttempt(released, {
      method,
      challengeId: challenge?.id,
      status: 'accepted',
      idempotencyKey,
      actorId: input.actorId,
      settlement,
      feeEntry,
      metadata: input.metadata,
    });

    logRuntimeEvent({
      event: 'escrow.release.released',
      correlation,
      metadata: {
        escrowStatus: released.status,
        method,
        idempotencyKey,
        attemptId: attempt.id,
        settlementRecorded: Boolean(settlement),
        feeRecorded: Boolean(feeEntry),
      },
    });
    this.snapshotTrustSignals(released, 'released');
    await this.emitLifecycle('protected_checkout.released', released, input.actorId);
    await this.persistTransaction(released);

    return Object.freeze({
      replayed: false,
      transaction: released,
      attempt,
      settlement,
      feeEntry,
    });
  }

  private async recoverReleasePendingEscrow(escrow: ProtectedTransactionRecord) {
    const inFlight = this.releaseLocks.get(escrow.id);
    if (inFlight) {
      await inFlight.catch(() => undefined);
    }

    const latest = this.requireTransaction(escrow.id);
    if (latest.status !== 'release_pending') {
      logRuntimeEvent({
        event: 'escrow.release.recovery_skipped',
        correlation: compactCorrelation({
          ...correlationFromRecord(latest.metadata),
          escrowId: latest.id,
          transactionId: latest.paymentReference,
        }),
        metadata: {
          escrowStatus: latest.status,
          reason: 'not_release_pending',
        },
      });
      return Object.freeze({
        recovered: false,
        transaction: latest,
        reason: 'not_release_pending',
      });
    }

    await this.assertNoActiveDisputeBeforeSettlement(latest.id);

    const idempotencyKey = `recovery:release:${latest.id}`;
    const recoveryCorrelation = compactCorrelation({
      ...correlationFromRecord(latest.metadata),
      escrowId: latest.id,
      transactionId: latest.paymentReference,
    });
    logRuntimeEvent({
      event: 'escrow.release.recovery_started',
      correlation: recoveryCorrelation,
      metadata: {
        escrowStatus: latest.status,
        idempotencyKey,
      },
    });
    const settlement = this.wallet
      ? await this.wallet.settlePayment({
          amount: latest.principalAmount,
          recipientId: latest.recipientId,
          recipientType: this.toWalletAccountType(latest.recipientType),
          reference: `escrow:${latest.id}:principal`,
          currency: latest.currency,
          purpose: this.settlementPurposeFor(latest.entityType),
          actorId: 'system:escrow-recovery',
          metadata: {
            ...(latest.metadata || {}),
            protectedTransactionId: latest.id,
            protectedReference: latest.protectedReference,
            paymentReference: latest.paymentReference,
            escrowFeeAmount: latest.escrowFeeAmount,
            releaseMethod: 'recovery',
            releaseActorId: 'system:escrow-recovery',
          },
        })
      : undefined;
    const feeEntry =
      latest.escrowFeeAmount > 0 && this.wallet
        ? await this.wallet.recordEscrowProtectionFee({
            amount: latest.escrowFeeAmount,
            currency: latest.currency,
            reference: `escrow:${latest.id}:fee`,
            actorId: 'system:escrow-recovery',
            metadata: {
              protectedTransactionId: latest.id,
              protectedReference: latest.protectedReference,
              paymentReference: latest.paymentReference,
              releaseActorId: 'system:escrow-recovery',
              recovery: true,
            },
          })
        : undefined;

    await this.assertNoActiveDisputeBeforeSettlement(latest.id);

    const released = await this.transitionTransaction(latest.id, 'released', {
      actorId: 'system:escrow-recovery',
      reason: 'release_pending_recovered',
      idempotencyKey,
      metadata: {
        settlementReference: `escrow:${latest.id}:principal`,
        feeReference: latest.escrowFeeAmount > 0 ? `escrow:${latest.id}:fee` : undefined,
        recovery: true,
      },
      patch: {
        releasedAt: new Date().toISOString(),
      },
    });
    const attempt = await this.recordReleaseAttempt(released, {
      method: 'auto_release',
      status: 'accepted',
      idempotencyKey,
      actorId: 'system:escrow-recovery',
      settlement,
      feeEntry,
      metadata: { recovery: true },
    });

    this.snapshotTrustSignals(released, 'released');
    await this.emitLifecycle('protected_checkout.released', released, 'system:escrow-recovery');
    await this.persistTransaction(released);
    logRuntimeEvent({
      event: 'escrow.release.recovery_completed',
      correlation: recoveryCorrelation,
      metadata: {
        escrowStatus: released.status,
        idempotencyKey,
        attemptId: attempt.id,
        settlementRecorded: Boolean(settlement),
        feeRecorded: Boolean(feeEntry),
      },
    });

    return Object.freeze({
      recovered: true,
      transaction: released,
      attempt,
      settlement,
      feeEntry,
    });
  }

  private async assertNoActiveDisputeBeforeSettlement(escrowId: string): Promise<void> {
    if (this.openDisputeForEscrow(escrowId) || (await this.findActiveDisputeForEscrow(escrowId))) {
      throw new ForbiddenException('Escrow release is frozen by an open dispute.');
    }
  }

  async openDispute(
    escrowId: string,
    input: {
      openedById?: string;
      reason?: string;
      severity?: 'low' | 'medium' | 'high' | 'critical';
      metadata?: Record<string, unknown>;
    },
  ) {
    let escrow = this.requireTransaction(escrowId);
    const openedById = this.requiredString(input.openedById, 'openedById');

    const releaseInFlight = this.releaseLocks.get(escrowId);
    if (releaseInFlight) {
      await releaseInFlight.catch(() => undefined);
      escrow = this.requireTransaction(escrowId);
    }

    if (!this.isEscrowParticipant(escrow, openedById)) {
      throw new ForbiddenException('Only a transaction participant can open a dispute.');
    }

    if (!DISPUTABLE_ESCROW_STATUSES.includes(escrow.status)) {
      throw new BadRequestException('Escrow can only be disputed after funding and before release.');
    }

    const activeDispute = this.openDisputeForEscrow(escrow.id);
    if (activeDispute) {
      return Object.freeze({ dispute: activeDispute, transaction: this.cloneTransaction(escrow) });
    }

    const persistedActiveDispute = await this.findActiveDisputeForEscrow(escrow.id);
    if (persistedActiveDispute) {
      return Object.freeze({ dispute: persistedActiveDispute, transaction: this.cloneTransaction(escrow) });
    }

    this.rateLimit(`escrow-dispute:${openedById}`, 5, 60_000);

    const now = new Date().toISOString();
    const dispute: EscrowDisputeRecord = Object.freeze({
      id: this.createId('dispute'),
      escrowId,
      openedById,
      status: 'open',
      reason: this.requiredString(input.reason, 'reason'),
      severity: input.severity || 'medium',
      metadata: input.metadata ? Object.freeze({ ...input.metadata }) : undefined,
      createdAt: now,
      updatedAt: now,
    });

    const disputed = await this.transitionTransaction(escrow.id, 'disputed', {
      actorId: openedById,
      reason: 'dispute_opened',
      idempotencyKey: `dispute:${dispute.id}`,
      patch: { disputedAt: now },
      metadata: { disputeId: dispute.id, severity: dispute.severity },
    });
    this.disputes.set(dispute.id, dispute);
    await this.persistDispute(dispute);
    await this.persistTransaction(disputed);
    await this.emitLifecycle('escrow.dispute.opened', disputed, openedById, {
      disputeId: dispute.id,
      severity: dispute.severity,
    });

    return Object.freeze({ dispute, transaction: disputed });
  }

  createEvidenceUploadIntent(
    disputeId: string,
    input: {
      submittedById?: string;
      actorRole?: string;
      evidenceType?: string;
      sha256?: string;
      mimeType?: string;
      metadata?: Record<string, unknown>;
    },
  ) {
    const dispute = this.requireDispute(disputeId);
    const submittedById = this.requiredString(input.submittedById, 'submittedById');
    const escrow = this.requireTransaction(dispute.escrowId);

    if (!this.isPrivilegedRole(input.actorRole) && !this.isEscrowParticipant(escrow, submittedById)) {
      throw new ForbiddenException('Only transaction participants can submit dispute evidence.');
    }

    const sha256 = this.requiredString(input.sha256, 'sha256');
    const mimeType = input.mimeType || 'application/pdf';
    const uploadIntent = this.storage?.createUploadIntent({
      ownerId: submittedById,
      sha256,
      mimeType,
      visibility: 'private',
    });
    const evidence = Object.freeze({
      id: this.createId('evidence'),
      disputeId: dispute.id,
      submittedById,
      evidenceType: input.evidenceType || 'document',
      storageObjectKey: uploadIntent?.objectKey,
      metadata: Object.freeze({
        ...(input.metadata || {}),
        uploadIntent,
      }),
      createdAt: new Date().toISOString(),
    });

    void this.persistEvidence(evidence).catch(() => undefined);
    this.audit?.log({
      actorId: submittedById,
      action: 'escrow.dispute.evidence_intent_created',
      entityType: 'escrow_dispute',
      entityId: dispute.id,
      metadata: {
        escrowId: dispute.escrowId,
        evidenceType: evidence.evidenceType,
        objectKey: evidence.storageObjectKey,
      },
    });

    return Object.freeze({ dispute, evidence, uploadIntent });
  }

  async transitionDispute(
    disputeId: string,
    input: {
      status?: EscrowDisputeStatus;
      actorId?: string;
      actorRole?: string;
      resolution?: Record<string, unknown>;
      metadata?: Record<string, unknown>;
    },
  ) {
    const dispute = this.requireDispute(disputeId);
    if (!this.isPrivilegedRole(input.actorRole)) {
      throw new ForbiddenException('Only an admin or moderator can transition escrow disputes.');
    }

    const status = this.assertDisputeStatus(input.status || 'under_review');
    const now = new Date().toISOString();
    const resolved = status.startsWith('resolved') || status === 'rejected' || status === 'cancelled';
    const updated: EscrowDisputeRecord = Object.freeze({
      ...dispute,
      status,
      resolution: input.resolution ? Object.freeze({ ...input.resolution }) : dispute.resolution,
      metadata: input.metadata ? Object.freeze({ ...(dispute.metadata || {}), ...input.metadata }) : dispute.metadata,
      resolvedAt: resolved ? now : dispute.resolvedAt,
      updatedAt: now,
    });

    this.disputes.set(updated.id, updated);
    await this.persistDispute(updated);
    this.audit?.log({
      actorId: input.actorId,
      action: 'escrow.dispute.transitioned',
      entityType: 'escrow_dispute',
      entityId: updated.id,
      metadata: {
        escrowId: updated.escrowId,
        status,
        resolution: updated.resolution,
      },
    });

    if (status === 'resolved_released') {
      const escrow = this.requireTransaction(updated.escrowId);
      if (escrow.status === 'disputed') {
        await this.transitionTransaction(updated.escrowId, 'funded_held', {
          actorId: input.actorId,
          reason: 'dispute_release_approved',
          idempotencyKey: `dispute:${updated.id}:release_approved`,
          metadata: { disputeId: updated.id },
        });
      }

      return Object.freeze({
        dispute: updated,
        release: await this.release(updated.escrowId, {
          method: 'admin_override',
          actorId: input.actorId,
          actorRole: input.actorRole || 'admin',
          idempotencyKey: `dispute:${updated.id}:resolved_release`,
          metadata: { disputeId: updated.id, resolution: updated.resolution },
        }),
      });
    }

    if (status === 'resolved_refunded' || status === 'resolved_split') {
      const escrow = this.requireTransaction(updated.escrowId);
      let settlementReversal: WalletSettlementReversalResult | undefined;
      let feeReversal: WalletReversalResult | undefined;

      if (escrow.status === 'released') {
        settlementReversal = this.wallet
          ? await this.wallet.reverseSettlement({
              amount: escrow.principalAmount,
              recipientId: escrow.recipientId,
              recipientType: this.toWalletAccountType(escrow.recipientType),
              reference: `escrow:${escrow.id}:principal`,
              reversalReference: `dispute:${updated.id}:${status}:principal_reversal`,
              currency: escrow.currency,
              purpose: this.settlementPurposeFor(escrow.entityType),
              actorId: input.actorId,
              metadata: {
                ...(escrow.metadata || {}),
                disputeId: updated.id,
                resolution: updated.resolution,
                protectedTransactionId: escrow.id,
                protectedReference: escrow.protectedReference,
                paymentReference: escrow.paymentReference,
                disputeResolutionStatus: status,
              },
            })
          : undefined;
        feeReversal =
          escrow.escrowFeeAmount > 0 && this.wallet
            ? await this.wallet.reverseEscrowProtectionFee({
                amount: escrow.escrowFeeAmount,
                currency: escrow.currency,
                reference: `escrow:${escrow.id}:fee`,
                reversalReference: `dispute:${updated.id}:${status}:fee_reversal`,
                actorId: input.actorId,
                metadata: {
                  disputeId: updated.id,
                  resolution: updated.resolution,
                  protectedTransactionId: escrow.id,
                  protectedReference: escrow.protectedReference,
                  paymentReference: escrow.paymentReference,
                  disputeResolutionStatus: status,
                },
              })
            : undefined;
      }

      const refunded = await this.transitionTransaction(updated.escrowId, 'refunded', {
        actorId: input.actorId,
        reason: `dispute_${status}`,
        idempotencyKey: `dispute:${updated.id}:${status}`,
        metadata: {
          disputeId: updated.id,
          resolution: updated.resolution,
          accountingStatus: escrow.status === 'released' ? 'wallet_reversal_recorded' : 'no_released_wallet_settlement',
          providerRefundRequired: Boolean(escrow.paymentReference),
          settlementReversalReference: settlementReversal?.reversalReference,
          settlementFullyReversed: settlementReversal?.fullyReversed,
          settlementPlatformShortfallAmount: settlementReversal?.platformShortfallAmount,
          settlementRecipientShortfallAmount: settlementReversal?.recipientShortfallAmount,
          feeReversalReference: feeReversal?.reference,
          feeShortfallAmount: feeReversal?.shortfallAmount,
        },
      });

      return Object.freeze({
        dispute: updated,
        refund: Object.freeze({
          transaction: refunded,
          settlementReversal,
          feeReversal,
          providerRefundRequired: Boolean(escrow.paymentReference),
        }),
      });
    }

    return Object.freeze({ dispute: updated });
  }

  async runTimeouts(nowInput?: string) {
    const now = nowInput ? Date.parse(nowInput) : Date.now();
    const expired: ProtectedTransactionRecord[] = [];
    const autoReleased: unknown[] = [];
    const recoveredReleasePending: unknown[] = [];
    const releaseFrozen = this.pilot?.isFrozen('freeze_escrow_release') === true;

    await this.hydrateTimeoutCandidatesFromPrisma(now);

    for (const escrow of this.transactions.values()) {
      if (
        escrow.status === 'awaiting_payment' &&
        escrow.paymentExpiresAt &&
        Date.parse(escrow.paymentExpiresAt) <= now
      ) {
        expired.push(
          await this.transitionTransaction(escrow.id, 'expired', {
            reason: 'payment_window_expired',
            idempotencyKey: `timeout:payment:${escrow.id}`,
          }),
        );
      }

      if (
        escrow.status === 'funded_held' &&
        escrow.autoReleaseAt &&
        Date.parse(escrow.autoReleaseAt) <= now &&
        !this.openDisputeForEscrow(escrow.id) &&
        !releaseFrozen
      ) {
        autoReleased.push(
          await this.release(escrow.id, {
            method: 'auto_release',
            idempotencyKey: `auto-release:${escrow.id}`,
          }),
        );
      }

      if (
        escrow.status === 'release_pending' &&
        Date.parse(escrow.updatedAt) <=
          now - Math.max(1, STALE_RELEASE_PENDING_MINUTES) * 60_000 &&
        !this.openDisputeForEscrow(escrow.id) &&
        !releaseFrozen
      ) {
        recoveredReleasePending.push(await this.recoverReleasePendingEscrow(escrow));
      }
    }

    return Object.freeze({
      checkedAt: new Date(now).toISOString(),
      expired,
      autoReleased,
      recoveredReleasePending,
      releaseFrozen,
    });
  }

  createReconciliationReport(input: { status?: EscrowTransactionStatus; from?: string; to?: string } = {}) {
    const escrows = this.listTransactions(input);
    const staleReleasePendingCutoff = Date.now() - Math.max(1, STALE_RELEASE_PENDING_MINUTES) * 60_000;
    const summary = {
      status: input.status,
      from: input.from,
      to: input.to,
      escrowCount: escrows.length,
      totals: escrows.reduce(
        (totals, escrow) => ({
          principalAmount: this.roundMoney(totals.principalAmount + escrow.principalAmount),
          escrowFeeAmount: this.roundMoney(totals.escrowFeeAmount + escrow.escrowFeeAmount),
          totalPaymentAmount: this.roundMoney(totals.totalPaymentAmount + escrow.totalPaymentAmount),
        }),
        { principalAmount: 0, escrowFeeAmount: 0, totalPaymentAmount: 0 },
      ),
      byStatus: escrows.reduce<Record<string, number>>((counts, escrow) => {
        counts[escrow.status] = (counts[escrow.status] || 0) + 1;
        return counts;
      }, {}),
      releasedWithoutPayment: escrows
        .filter((escrow) => escrow.status === 'released' && !escrow.paymentReference)
        .map((escrow) => escrow.id),
      disputedHeld: escrows.filter((escrow) => escrow.status === 'disputed').map((escrow) => escrow.id),
      staleReleasePending: escrows
        .filter(
          (escrow) =>
            escrow.status === 'release_pending' &&
            Date.parse(escrow.updatedAt) <= staleReleasePendingCutoff,
        )
        .map((escrow) => escrow.id),
    };
    const report = Object.freeze({
      id: this.createId('escrow_reconciliation'),
      generatedAt: new Date().toISOString(),
      filters: { ...input },
      summary,
      records: escrows,
    });

    this.reconciliationReports.set(report.id, report);
    void this.persistReconciliationReport(report).catch(() => undefined);
    this.audit?.log({
      action: 'escrow.reconciliation_report.created',
      entityType: 'escrow_reconciliation_report',
      entityId: report.id,
      metadata: {
        status: input.status,
        from: input.from,
        to: input.to,
        escrowCount: summary.escrowCount,
        releasedWithoutPaymentCount: summary.releasedWithoutPayment.length,
        disputedHeldCount: summary.disputedHeld.length,
        staleReleasePendingCount: summary.staleReleasePending.length,
      },
    });
    return report;
  }

  listReconciliationReports() {
    return Object.freeze(
      Array.from(this.reconciliationReports.values())
        .sort((left, right) => right.generatedAt.localeCompare(left.generatedAt))
        .map((report) => this.cloneReconciliationReport(report)),
    );
  }

  getReconciliationReport(reportId: string) {
    const report = this.reconciliationReports.get(reportId);
    return report ? this.cloneReconciliationReport(report) : undefined;
  }

  getTransaction(idOrReference: string, actorId?: string, actorRole?: string) {
    const id = this.transactions.has(idOrReference)
      ? idOrReference
      : this.transactionsByPaymentReference.get(idOrReference);
    const transaction = id ? this.transactions.get(id) : undefined;
    if (!transaction) {
      return undefined;
    }

    this.assertEscrowAccess(transaction, actorId, actorRole);
    return this.cloneTransaction(transaction);
  }

  listTransactions(input: { status?: EscrowTransactionStatus; from?: string; to?: string; actorId?: string; actorRole?: string } = {}) {
    return Object.freeze(
      Array.from(this.transactions.values())
        .filter((escrow) => !input.status || escrow.status === input.status)
        .filter((escrow) => this.inDateRange(escrow.createdAt, input.from, input.to))
        .filter((escrow) => this.isPrivilegedRole(input.actorRole) || !input.actorId || this.isEscrowParticipant(escrow, input.actorId))
        .map((escrow) => this.cloneTransaction(escrow)),
    );
  }

  listDisputes(status?: EscrowDisputeStatus) {
    return Object.freeze(
      Array.from(this.disputes.values())
        .filter((dispute) => !status || dispute.status === status)
        .map((dispute) => Object.freeze({ ...dispute })),
    );
  }

  signalsFor(entityType: ProtectedTransactionEntityType, entityId: string) {
    return Object.freeze(
      Array.from(this.trustSignals.values())
        .filter((signal) => signal.entityType === entityType && signal.entityId === entityId)
        .map((signal) => Object.freeze({ ...signal })),
    );
  }

  private syncConsultationProtectedCheckout(escrow: ProtectedTransactionRecord): void {
    if (!this.consultations || !this.isConsultationEscrow(escrow)) {
      return;
    }

    this.consultations.attachProtectedCheckoutMetadata(
      escrow.entityId,
      this.consultationProtectedCheckoutMetadata(escrow),
    );
  }

  private syncConsultationPaid(escrow: ProtectedTransactionRecord): void {
    if (!this.consultations || !this.isConsultationEscrow(escrow)) {
      return;
    }

    this.consultations.attachProtectedCheckoutMetadata(
      escrow.entityId,
      this.consultationProtectedCheckoutMetadata(escrow),
    );
    this.consultations.markConsultationPaid(escrow.entityId);
  }

  private syncConsultationRefunded(escrow: ProtectedTransactionRecord): void {
    if (!this.consultations || !this.isConsultationEscrow(escrow)) {
      return;
    }

    this.consultations.attachProtectedCheckoutMetadata(
      escrow.entityId,
      this.consultationProtectedCheckoutMetadata(escrow),
    );
    this.consultations.markConsultationRefunded(escrow.entityId);
  }

  private isConsultationEscrow(escrow: ProtectedTransactionRecord): boolean {
    return escrow.entityType === 'consultation';
  }

  private consultationProtectedCheckoutMetadata(
    escrow: ProtectedTransactionRecord,
  ): ConsultationProtectedCheckoutMetadata {
    return Object.freeze({
      protectedTransactionId: escrow.id,
      protectedReference: escrow.protectedReference,
      paymentReference: escrow.paymentReference,
      status: escrow.status,
      protectionMode: escrow.protectionMode,
      protectedCheckoutSelected: escrow.protectionMode !== 'direct',
      escrowFeeAmount: escrow.escrowFeeAmount,
      totalPaymentAmount: escrow.totalPaymentAmount,
      entityType: 'consultation' as const,
      entityId: escrow.entityId,
      context: escrow.metadata ? Object.freeze({ ...escrow.metadata }) : undefined,
    });
  }

  private resolveMode(input: ProtectedTransactionQuoteInput): TransactionProtectionMode {
    const candidates: TransactionProtectionMode[] = [
      this.policyFor('platform', 'default')?.mode || 'direct',
      input.provider ? this.policyFor('provider', input.provider)?.mode : undefined,
      input.categoryId ? this.policyFor('category', input.categoryId)?.mode : undefined,
      input.productId ? this.policyFor('product', input.productId)?.mode : undefined,
      input.requestedMode,
    ].filter(Boolean) as TransactionProtectionMode[];

    return candidates.sort((left, right) => MODE_RANK[right] - MODE_RANK[left])[0] || 'direct';
  }

  private shouldUseEscrow(mode: TransactionProtectionMode, preference?: 'direct' | 'escrow'): boolean {
    if (mode === 'escrow_required') {
      return true;
    }

    if (mode === 'escrow_optional') {
      return preference !== 'direct';
    }

    return preference === 'escrow';
  }

  private feeFor(amount: number, currency: string): number {
    const tier = this.feeTiers.find((candidate) => {
      const matchesCurrency = this.normalizeCurrency(candidate.currency) === currency;
      const active = candidate.active !== false;
      const underMax = candidate.maxAmount === undefined || amount <= candidate.maxAmount;
      return active && matchesCurrency && amount >= candidate.minAmount && underMax;
    });

    if (!tier) {
      throw new BadRequestException('No active escrow fee tier matches this amount.');
    }

    return this.roundMoney(tier.feeAmount);
  }

  private updateTransaction(id: string, patch: Partial<ProtectedTransactionRecord>) {
    const current = this.requireTransaction(id);
    const updated = Object.freeze({
      ...current,
      ...patch,
      metadata: patch.metadata ? Object.freeze({ ...patch.metadata }) : current.metadata,
      updatedAt: new Date().toISOString(),
    }) as ProtectedTransactionRecord;

    this.rememberTransaction(updated);
    return updated;
  }

  private async transitionTransaction(
    id: string,
    toStatus: EscrowTransactionStatus,
    input: {
      actorId?: string;
      reason: string;
      idempotencyKey?: string;
      metadata?: Record<string, unknown>;
      patch?: Partial<ProtectedTransactionRecord>;
    },
  ) {
    const current = this.requireTransaction(id);
    if (current.status === toStatus && input.idempotencyKey) {
      return current;
    }

    await this.reserveTransitionInDatabase(current, toStatus, input);

    const updated = this.updateTransaction(id, {
      ...(input.patch || {}),
      status: toStatus,
    });
    await this.recordTransition(updated, toStatus, input.reason, input.actorId, {
      fromStatus: current.status,
      idempotencyKey: input.idempotencyKey,
      metadata: input.metadata,
    });

    return updated;
  }

  private async reserveTransitionInDatabase(
    current: ProtectedTransactionRecord,
    toStatus: EscrowTransactionStatus,
    input: {
      idempotencyKey?: string;
      patch?: Partial<ProtectedTransactionRecord>;
    },
  ) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowTransaction?.updateMany) {
      return;
    }

    const result = await prisma.escrowTransaction.updateMany({
      where: {
        id: current.id,
        status: current.status,
      },
      data: this.prismaEscrowTransitionData(toStatus, input.patch),
    });

    if (Number(result?.count || 0) === 1) {
      return;
    }

    const persisted = prisma.escrowTransaction.findUnique
      ? await prisma.escrowTransaction.findUnique({ where: { id: current.id } })
      : undefined;

    if (persisted?.status === toStatus && input.idempotencyKey) {
      if (toStatus === 'release_pending') {
        throw new ForbiddenException(
          'Escrow release is already being processed by another worker.',
        );
      }

      if (!(await this.transitionExistsForIdempotency(input.idempotencyKey, current.id, toStatus))) {
        throw new ForbiddenException(
          'Escrow status changed before this transition idempotency key was recorded.',
        );
      }

      this.rememberTransaction(this.transactionFromPrisma(persisted));
      return;
    }

    throw new ForbiddenException(
      'Escrow status changed before the transition could be committed.',
    );
  }

  private prismaEscrowTransitionData(
    status: EscrowTransactionStatus,
    patch: Partial<ProtectedTransactionRecord> | undefined,
  ) {
    return {
      status,
      ...(patch?.paymentReference === undefined
        ? {}
        : { paymentReference: patch.paymentReference }),
      ...(patch?.fundedAt === undefined
        ? {}
        : { fundedAt: new Date(patch.fundedAt) }),
      ...(patch?.releasedAt === undefined
        ? {}
        : { releasedAt: new Date(patch.releasedAt) }),
      ...(patch?.disputedAt === undefined
        ? {}
        : { disputedAt: new Date(patch.disputedAt) }),
      ...(patch?.autoReleaseAt === undefined
        ? {}
        : {
            autoReleaseAt: patch.autoReleaseAt
              ? new Date(patch.autoReleaseAt)
              : null,
          }),
      ...(patch?.paymentExpiresAt === undefined
        ? {}
        : {
            paymentExpiresAt: patch.paymentExpiresAt
              ? new Date(patch.paymentExpiresAt)
              : null,
          }),
      ...(patch?.metadata === undefined
        ? {}
        : {
            metadata: patch.metadata
              ? JSON.parse(JSON.stringify(patch.metadata))
              : null,
          }),
    };
  }

  private async recordTransition(
    escrow: ProtectedTransactionRecord,
    toStatus: EscrowTransactionStatus,
    reason: string,
    actorId?: string,
    input: {
      fromStatus?: EscrowTransactionStatus;
      idempotencyKey?: string;
      metadata?: Record<string, unknown>;
    } = {},
  ) {
    const transition = Object.freeze({
      id: this.createId('escrow_transition'),
      escrowId: escrow.id,
      fromStatus: input.fromStatus,
      toStatus,
      actorId,
      reason,
      idempotencyKey: input.idempotencyKey,
      metadata: input.metadata ? Object.freeze({ ...input.metadata }) : undefined,
      createdAt: new Date().toISOString(),
    });
    this.transitions.push(transition);
    await this.persistTransition(transition);
    this.audit?.log({
      actorId,
      action: `escrow.${reason}`,
      entityType: 'escrow',
      entityId: escrow.id,
      metadata: {
        fromStatus: input.fromStatus,
        toStatus,
        protectedReference: escrow.protectedReference,
        idempotencyKey: input.idempotencyKey,
        ...(input.metadata || {}),
      },
    });
  }

  private async verifyReleaseChallenge(
    escrow: ProtectedTransactionRecord,
    challengeId?: string,
    code?: string,
    method?: EscrowReleaseMethod,
  ) {
    const challenge = challengeId ? this.challenges.get(challengeId) : undefined;

    if (!challenge || challenge.escrowId !== escrow.id || challenge.method !== method) {
      throw new BadRequestException('Release challenge was not found.');
    }

    if (challenge.usedAt) {
      throw new BadRequestException('Release challenge was already used.');
    }

    if (Date.parse(challenge.expiresAt) <= Date.now()) {
      throw new BadRequestException('Release challenge expired.');
    }

    if (challenge.attempts >= MAX_RELEASE_ATTEMPTS) {
      throw new ForbiddenException('Release challenge attempt limit reached.');
    }

    const reservedInDatabase = await this.reserveChallengeAttemptInDatabase(challenge);

    const nextChallenge = Object.freeze({
      ...challenge,
      attempts: challenge.attempts + 1,
    });
    this.challenges.set(challenge.id, nextChallenge);
    if (!reservedInDatabase) {
      await this.persistChallenge(nextChallenge);
    }

    if (!code || this.hashSecret(code) !== challenge.secretHash) {
      throw new ForbiddenException('Release verification failed.');
    }

    return nextChallenge;
  }

  private async markChallengeUsed(challengeId: string) {
    const challenge = this.challenges.get(challengeId);
    if (!challenge) {
      return;
    }

    const updated = Object.freeze({
      ...challenge,
      usedAt: new Date().toISOString(),
    });
    this.challenges.set(challengeId, updated);
    const markedInDatabase = await this.markChallengeUsedInDatabase(updated);
    if (!markedInDatabase) {
      await this.persistChallenge(updated);
    }
  }

  private async reserveChallengeAttemptInDatabase(challenge: EscrowReleaseChallengeRecord) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowReleaseChallenge?.updateMany) {
      return false;
    }

    const result = await prisma.escrowReleaseChallenge.updateMany({
      where: {
        id: challenge.id,
        escrowId: challenge.escrowId,
        method: challenge.method,
        usedAt: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: MAX_RELEASE_ATTEMPTS },
      },
      data: {
        attempts: { increment: 1 },
      },
    });

    if (Number(result?.count || 0) === 1) {
      return true;
    }

    const persisted = prisma.escrowReleaseChallenge.findUnique
      ? await prisma.escrowReleaseChallenge.findUnique({ where: { id: challenge.id } })
      : undefined;

    if (!persisted) {
      throw new BadRequestException('Release challenge was not found.');
    }
    if (persisted.usedAt) {
      throw new BadRequestException('Release challenge was already used.');
    }
    if (persisted.expiresAt && Date.parse(this.isoFromPrisma(persisted.expiresAt)) <= Date.now()) {
      throw new BadRequestException('Release challenge expired.');
    }
    if (Number(persisted.attempts || 0) >= MAX_RELEASE_ATTEMPTS) {
      throw new ForbiddenException('Release challenge attempt limit reached.');
    }

    throw new ForbiddenException('Release challenge could not be reserved for verification.');
  }

  private async markChallengeUsedInDatabase(challenge: EscrowReleaseChallengeRecord) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowReleaseChallenge?.updateMany) {
      return false;
    }

    await prisma.escrowReleaseChallenge.updateMany({
      where: {
        id: challenge.id,
        usedAt: null,
      },
      data: {
        usedAt: challenge.usedAt ? new Date(challenge.usedAt) : new Date(),
      },
    });
    return true;
  }

  private async recordReleaseAttempt(
    escrow: ProtectedTransactionRecord,
    input: {
      challengeId?: string;
      method: EscrowReleaseMethod;
      status: EscrowReleaseAttemptStatus;
      idempotencyKey: string;
      actorId?: string;
      failureReason?: string;
      settlement?: WalletSettlementResult;
      feeEntry?: WalletLedgerEntry;
      metadata?: Record<string, unknown>;
    },
  ) {
    const attempt: EscrowReleaseAttemptRecord = Object.freeze({
      id: this.createId('release_attempt'),
      escrowId: escrow.id,
      challengeId: input.challengeId,
      method: input.method,
      status: input.status,
      idempotencyKey: input.idempotencyKey,
      actorId: input.actorId,
      failureReason: input.failureReason,
      settlement: input.settlement,
      feeEntry: input.feeEntry,
      metadata: input.metadata ? Object.freeze({ ...input.metadata }) : undefined,
      createdAt: new Date().toISOString(),
    });

    this.rememberReleaseAttempt(attempt);
    await this.persistAttempt(attempt);
    this.audit?.log({
      actorId: input.actorId,
      action: `escrow.release_attempt.${input.status}`,
      entityType: 'escrow_release_attempt',
      entityId: attempt.id,
      metadata: {
        escrowId: escrow.id,
        method: input.method,
        status: input.status,
        failureReason: input.failureReason,
        idempotencyKey: input.idempotencyKey,
        settlementRecorded: Boolean(input.settlement),
        feeRecorded: Boolean(input.feeEntry),
      },
    });
    return attempt;
  }

  private snapshotTrustSignals(escrow: ProtectedTransactionRecord, stage: string) {
    for (const signal of this.buildTrustSignals({
      mode: escrow.protectionMode,
      useEscrow: true,
      entityType: escrow.entityType,
      entityId: escrow.entityId,
      verifiedTransaction: escrow.status === 'funded_held' || escrow.status === 'released',
    })) {
      const snapshot: TrustSignalSnapshotRecord = Object.freeze({
        id: this.createId('trust_signal'),
        escrowId: escrow.id,
        entityType: escrow.entityType,
        entityId: escrow.entityId,
        signal,
        active: true,
        metadata: Object.freeze({ stage, escrowStatus: escrow.status }),
        createdAt: new Date().toISOString(),
      });
      this.trustSignals.set(snapshot.id, snapshot);
      void this.persistTrustSignal(snapshot).catch(() => undefined);
    }
  }

  private buildTrustSignals(input: {
    mode: TransactionProtectionMode;
    useEscrow: boolean;
    entityType: ProtectedTransactionEntityType;
    entityId: string;
    verifiedTransaction?: boolean;
  }): TrustSignalCode[] {
    const signals = new Set<TrustSignalCode>();

    if (input.mode === 'escrow_optional' || input.mode === 'escrow_required' || input.useEscrow) {
      signals.add('escrow_available');
    }

    if (input.useEscrow) {
      signals.add('protected_checkout');
    }

    if (input.entityType === 'consultation' || input.entityType === 'provider_service') {
      signals.add('trusted_provider');
    }

    if (input.verifiedTransaction) {
      signals.add('verified_transaction');
    }

    return [...signals];
  }

  private async emitLifecycle(
    eventName: string,
    escrow: ProtectedTransactionRecord,
    actorId?: string,
    metadata: Record<string, unknown> = {},
  ) {
    this.analytics?.trackEvent({
      eventName,
      userId: actorId || escrow.buyerId,
      entityId: escrow.id,
      entityType: 'transaction' as any,
      value: escrow.totalPaymentAmount,
      metadata: {
        protectedTransactionId: escrow.id,
        entityType: escrow.entityType,
        entityId: escrow.entityId,
        status: escrow.status,
        escrowFeeAmount: escrow.escrowFeeAmount,
        principalAmount: escrow.principalAmount,
        ...metadata,
      },
    });

    if (eventName.indexOf('dispute') >= 0) {
      await this.enqueueLifecycleNotification({
        userId: escrow.buyerId,
        type: 'moderation_alert',
        title: 'Protected transaction review',
        body: 'A protected transaction dispute is under review.',
        priority: 'high',
        tags: ['payment', 'moderation'],
        metadata: { protectedTransactionId: escrow.id, eventName, ...metadata },
      });
      return;
    }

    await this.enqueueLifecycleNotification({
      userId: escrow.buyerId,
      type: escrow.entityType === 'consultation' ? 'consultation_update' : 'order_update',
      title: 'Protected transaction update',
      body: 'Your protected checkout status changed.',
      tags: ['payment', escrow.entityType === 'consultation' ? 'consultation' : 'commerce'],
      metadata: { protectedTransactionId: escrow.id, eventName, status: escrow.status },
    });
  }

  private async enqueueLifecycleNotification(input: Parameters<NotificationService['enqueueDurable']>[0]) {
    if (!this.notifications) {
      return;
    }

    try {
      await this.notifications.enqueueDurable(input);
    } catch {
      // Lifecycle notification failures must not interrupt protected money movement.
    }
  }

  private openDisputeForEscrow(escrowId: string) {
    return Array.from(this.disputes.values()).find((dispute) => {
      return (
        dispute.escrowId === escrowId &&
        ACTIVE_DISPUTE_STATUSES.includes(dispute.status)
      );
    });
  }

  private async findActiveDisputeForEscrow(escrowId: string) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowDispute?.findFirst) {
      return undefined;
    }

    const row = await prisma.escrowDispute.findFirst({
      where: {
        escrowId,
        status: { in: ACTIVE_DISPUTE_STATUSES },
      },
      orderBy: { createdAt: 'asc' },
    });

    if (!row) {
      return undefined;
    }

    const dispute: EscrowDisputeRecord = Object.freeze({
      id: row.id,
      escrowId: row.escrowId,
      openedById: row.openedById,
      status: row.status,
      reason: row.reason,
      severity: row.severity,
      escalationTier: this.optionalString(row.escalationTier),
      resolution: this.recordFromJson(row.resolution),
      metadata: this.recordFromJson(row.metadata),
      createdAt: this.isoFromPrisma(row.createdAt),
      updatedAt: this.isoFromPrisma(row.updatedAt),
      resolvedAt: row.resolvedAt ? this.isoFromPrisma(row.resolvedAt) : undefined,
    });
    this.disputes.set(dispute.id, dispute);
    return dispute;
  }

  private canAttemptRelease(status: EscrowTransactionStatus) {
    return RELEASABLE_ESCROW_STATUSES.includes(status);
  }

  private latestAcceptedReleaseAttempt(escrowId: string) {
    return Array.from(this.attempts.values())
      .filter((attempt) => attempt.escrowId === escrowId && attempt.status === 'accepted')
      .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))[0];
  }

  private rememberReleaseAttempt(attempt: EscrowReleaseAttemptRecord) {
    this.attempts.set(attempt.idempotencyKey, attempt);
    return attempt;
  }

  private async findReleaseAttemptByIdempotencyKey(idempotencyKey: string) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowReleaseAttempt?.findUnique) {
      return undefined;
    }

    const row = await prisma.escrowReleaseAttempt.findUnique({ where: { idempotencyKey } });
    if (!row) {
      return undefined;
    }

    return this.rememberReleaseAttempt(this.attemptFromPrisma(row));
  }

  private async transitionExistsForIdempotency(
    idempotencyKey: string,
    escrowId: string,
    toStatus: EscrowTransactionStatus,
  ) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowTransition?.findUnique) {
      return false;
    }

    const transition = await prisma.escrowTransition.findUnique({ where: { idempotencyKey } });
    return transition?.escrowId === escrowId && transition?.toStatus === toStatus;
  }

  private releaseAttemptStatusForError(error: unknown): EscrowReleaseAttemptStatus {
    const message = error instanceof Error ? error.message.toLowerCase() : '';
    if (message.includes('expired')) {
      return 'expired';
    }
    if (message.includes('already used') || message.includes('attempt limit')) {
      return 'blocked';
    }
    return 'rejected';
  }

  private assertEscrowAccess(
    escrow: ProtectedTransactionRecord,
    actorId?: string,
    actorRole?: string,
  ): void {
    if (!actorId || this.isPrivilegedRole(actorRole) || this.isEscrowParticipant(escrow, actorId)) {
      return;
    }

    throw new ForbiddenException('Protected transaction is not visible to this actor.');
  }

  private assertReleaseActor(
    escrow: ProtectedTransactionRecord,
    actorId: string | undefined,
    actorRole: string | undefined,
    method: EscrowReleaseMethod,
  ): void {
    if (method === 'admin_override' || method === 'auto_release') {
      if (method === 'auto_release' || this.isPrivilegedRole(actorRole)) {
        return;
      }

      throw new ForbiddenException('Admin override release requires an admin or moderator actor.');
    }

    if (actorId && actorId === escrow.buyerId) {
      return;
    }

    throw new ForbiddenException('Release challenge and verification require the buyer actor.');
  }

  private isEscrowParticipant(escrow: ProtectedTransactionRecord, actorId?: string): boolean {
    return Boolean(actorId && (actorId === escrow.buyerId || actorId === escrow.recipientId));
  }

  private isPrivilegedRole(role?: string): boolean {
    return role === 'admin' || role === 'moderator';
  }

  private publicChallenge(challenge: EscrowReleaseChallengeRecord) {
    const { secretHash, ...safeChallenge } = challenge;
    void secretHash;
    return Object.freeze({ ...safeChallenge });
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

  // Maps an escrow entity type to the wallet settlement purpose, which the
  // wallet turns into a commission category. Distinct healthcare purposes let
  // each be priced independently (e.g. consultations vs. institution bookings)
  // instead of all falling through to the marketplace 'order' rate.
  private settlementPurposeFor(entityType: ProtectedTransactionEntityType) {
    if (entityType === 'consultation' || entityType === 'provider_service') {
      return 'consultation' as const;
    }
    if (entityType === 'healthcare_booking') {
      return 'healthcare_booking' as const;
    }
    if (entityType === 'lab_test_order') {
      return 'lab_order' as const;
    }
    if (entityType === 'content_license') {
      return 'content_license' as const;
    }

    return 'order' as const;
  }

  private policyFor(scope: TransactionProtectionPolicyScope, scopeId: string) {
    return this.policies.get(this.policyKey(scope, scopeId));
  }

  private policyKey(scope: TransactionProtectionPolicyScope, scopeId: string) {
    return `${scope}:${scopeId}`;
  }

  private normalizePolicy(input: TransactionProtectionPolicyConfig): TransactionProtectionPolicyConfig {
    const scope = this.assertPolicyScope(input.scope);
    const scopeId = this.requiredString(input.scopeId, 'scopeId');
    const mode = this.assertMode(input.mode);
    return Object.freeze({
      scope,
      scopeId,
      mode,
      metadata: input.metadata ? Object.freeze({ ...input.metadata }) : undefined,
    });
  }

  private normalizeFeeTier(input: EscrowFeeTierConfig): EscrowFeeTierConfig {
    this.assertPositiveAmount(input.feeAmount);

    if (!Number.isFinite(input.minAmount) || input.minAmount < 0) {
      throw new BadRequestException('Escrow fee tier minAmount must be zero or greater.');
    }

    if (input.maxAmount !== undefined && input.maxAmount < input.minAmount) {
      throw new BadRequestException('Escrow fee tier maxAmount must be greater than minAmount.');
    }

    return Object.freeze({
      id: input.id || this.createId('escrow_fee_tier'),
      minAmount: this.roundMoney(input.minAmount),
      maxAmount: input.maxAmount === undefined ? undefined : this.roundMoney(input.maxAmount),
      feeAmount: this.roundMoney(input.feeAmount),
      currency: this.normalizeCurrency(input.currency),
      active: input.active !== false,
    });
  }

  private loadFeeTiers(): EscrowFeeTierConfig[] {
    const raw = process.env.ESCROW_FEE_TIERS_JSON;
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map((tier) => this.normalizeFeeTier(tier));
        }
      } catch {
        // The default table keeps the API usable when env config is malformed.
      }
    }

    return DEFAULT_FEE_TIERS.map((tier) => this.normalizeFeeTier(tier));
  }

  private rememberTransaction(transaction: ProtectedTransactionRecord) {
    const stored = this.cloneTransaction(transaction);
    this.transactions.set(stored.id, stored);

    if (stored.paymentReference) {
      this.transactionsByPaymentReference.set(stored.paymentReference, stored.id);
    }

    return stored;
  }

  private async hydrateFromPrisma() {
    const prisma = this.prisma as any;
    if (!prisma) {
      return;
    }

    await this.hydrateFeeTiersFromPrisma(prisma);
    await this.hydratePoliciesFromPrisma(prisma);
    await this.hydrateTransactionsFromPrisma(prisma);
    await this.hydrateReleaseChallengesFromPrisma(prisma);
    await this.hydrateReleaseAttemptsFromPrisma(prisma);
    await this.hydrateDisputesFromPrisma(prisma);
    await this.hydrateTrustSignalsFromPrisma(prisma);
    await this.hydrateReconciliationReportsFromPrisma(prisma);
  }

  private async hydrateFeeTiersFromPrisma(prisma: any) {
    if (!prisma?.escrowFeeTier) {
      return;
    }

    const rows = await prisma.escrowFeeTier.findMany({
      where: { active: true },
      orderBy: [{ currency: 'asc' }, { minAmount: 'asc' }],
    });

    if (!rows.length) {
      return;
    }

    this.feeTiers = rows.map((row: any) =>
      this.normalizeFeeTier({
        id: row.id,
        minAmount: this.numberFromPrisma(row.minAmount),
        maxAmount: row.maxAmount === null ? undefined : this.numberFromPrisma(row.maxAmount),
        feeAmount: this.numberFromPrisma(row.feeAmount),
        currency: row.currency,
        active: row.active,
      }),
    );
  }

  private async hydratePoliciesFromPrisma(prisma: any) {
    if (!prisma?.transactionProtectionPolicy) {
      return;
    }

    const rows = await prisma.transactionProtectionPolicy.findMany();
    for (const row of rows) {
      const policy = this.normalizePolicy({
        scope: row.scope,
        scopeId: row.scopeId,
        mode: row.mode,
        metadata: this.recordFromJson(row.metadata),
      });
      this.policies.set(this.policyKey(policy.scope, policy.scopeId), policy);
    }
  }

  private async hydrateTransactionsFromPrisma(prisma: any) {
    if (!prisma?.escrowTransaction) {
      return;
    }

    const rows = await prisma.escrowTransaction.findMany({
      orderBy: { createdAt: 'asc' },
    });

    for (const row of rows) {
      this.rememberTransaction(this.transactionFromPrisma(row));
    }
  }

  private async hydrateReconciliationReportsFromPrisma(prisma: any) {
    if (!prisma?.escrowReconciliationReport?.findMany) {
      return;
    }

    const rows = await prisma.escrowReconciliationReport.findMany({
      orderBy: { createdAt: 'asc' },
    });

    for (const row of Array.isArray(rows) ? rows : []) {
      const report = {
        id: row.id,
        generatedAt: this.isoFromPrisma(row.createdAt),
        filters: this.recordFromJson(row.filters) ?? {},
        summary: this.recordFromJson(row.summary) ?? {},
      };
      this.reconciliationReports.set(report.id, report);
    }
  }

  private async hydrateReleaseChallengesFromPrisma(prisma: any) {
    if (!prisma?.escrowReleaseChallenge) {
      return;
    }

    const rows = await prisma.escrowReleaseChallenge.findMany({
      where: {
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'asc' },
    });

    for (const row of rows) {
      const challenge: EscrowReleaseChallengeRecord = Object.freeze({
        id: row.id,
        escrowId: row.escrowId,
        method: row.method,
        secretHash: row.secretHash,
        expiresAt: this.isoFromPrisma(row.expiresAt),
        usedAt: row.usedAt ? this.isoFromPrisma(row.usedAt) : undefined,
        attempts: Number(row.attempts || 0),
        actorId: this.optionalString(row.actorId),
        metadata: this.recordFromJson(row.metadata),
        createdAt: this.isoFromPrisma(row.createdAt),
      });
      this.challenges.set(challenge.id, challenge);
    }
  }

  private async hydrateReleaseAttemptsFromPrisma(prisma: any) {
    if (!prisma?.escrowReleaseAttempt?.findMany) {
      return;
    }

    const rows = await prisma.escrowReleaseAttempt.findMany({
      orderBy: { createdAt: 'desc' },
      take: RELEASE_ATTEMPT_HYDRATE_LIMIT,
    });

    for (const row of Array.isArray(rows) ? rows : []) {
      this.rememberReleaseAttempt(this.attemptFromPrisma(row));
    }
  }

  private async hydrateDisputesFromPrisma(prisma: any) {
    if (!prisma?.escrowDispute) {
      return;
    }

    const rows = await prisma.escrowDispute.findMany({
      where: {
        status: { in: ACTIVE_DISPUTE_STATUSES },
      },
      orderBy: { createdAt: 'asc' },
    });

    for (const row of rows) {
      const dispute: EscrowDisputeRecord = Object.freeze({
        id: row.id,
        escrowId: row.escrowId,
        openedById: row.openedById,
        status: row.status,
        reason: row.reason,
        severity: row.severity,
        escalationTier: this.optionalString(row.escalationTier),
        resolution: this.recordFromJson(row.resolution),
        metadata: this.recordFromJson(row.metadata),
        createdAt: this.isoFromPrisma(row.createdAt),
        updatedAt: this.isoFromPrisma(row.updatedAt),
        resolvedAt: row.resolvedAt ? this.isoFromPrisma(row.resolvedAt) : undefined,
      });
      this.disputes.set(dispute.id, dispute);
    }
  }

  private async hydrateTrustSignalsFromPrisma(prisma: any) {
    if (!prisma?.trustSignalSnapshot) {
      return;
    }

    const rows = await prisma.trustSignalSnapshot.findMany({
      where: { active: true },
      orderBy: { createdAt: 'asc' },
    });

    for (const row of rows) {
      const signal: TrustSignalSnapshotRecord = Object.freeze({
        id: row.id,
        escrowId: this.optionalString(row.escrowId),
        entityType: row.entityType,
        entityId: row.entityId,
        signal: row.signal,
        active: row.active !== false,
        metadata: this.recordFromJson(row.metadata),
        createdAt: this.isoFromPrisma(row.createdAt),
      });
      this.trustSignals.set(signal.id, signal);
    }
  }

  private async hydrateTimeoutCandidatesFromPrisma(now: number) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowTransaction?.findMany) {
      return;
    }

    const dueAt = new Date(now);
    const rows = await prisma.escrowTransaction.findMany({
      where: {
        OR: [
          {
            status: 'awaiting_payment',
            paymentExpiresAt: { lte: dueAt },
          },
          {
            status: 'funded_held',
            autoReleaseAt: { lte: dueAt },
          },
        ],
      },
      orderBy: { createdAt: 'asc' },
    });

    for (const row of Array.isArray(rows) ? rows : []) {
      this.rememberTransaction(this.transactionFromPrisma(row));
    }
  }

  private transactionFromPrisma(row: any): ProtectedTransactionRecord {
    return Object.freeze({
      id: row.id,
      protectedReference: row.protectedReference,
      paymentReference: this.optionalString(row.paymentReference),
      buyerId: row.buyerId,
      recipientId: row.recipientId,
      recipientType: row.recipientType,
      entityType: row.entityType,
      entityId: row.entityId,
      status: row.status,
      protectionMode: row.protectionMode,
      principalAmount: this.numberFromPrisma(row.principalAmount),
      escrowFeeAmount: this.numberFromPrisma(row.escrowFeeAmount),
      totalPaymentAmount: this.numberFromPrisma(row.totalPaymentAmount),
      currency: this.normalizeCurrency(row.currency),
      autoReleaseAt: row.autoReleaseAt ? this.isoFromPrisma(row.autoReleaseAt) : undefined,
      paymentExpiresAt: row.paymentExpiresAt ? this.isoFromPrisma(row.paymentExpiresAt) : undefined,
      fundedAt: row.fundedAt ? this.isoFromPrisma(row.fundedAt) : undefined,
      releasedAt: row.releasedAt ? this.isoFromPrisma(row.releasedAt) : undefined,
      disputedAt: row.disputedAt ? this.isoFromPrisma(row.disputedAt) : undefined,
      metadata: this.recordFromJson(row.metadata),
      createdAt: this.isoFromPrisma(row.createdAt),
      updatedAt: this.isoFromPrisma(row.updatedAt),
    });
  }

  private attemptFromPrisma(row: any): EscrowReleaseAttemptRecord {
    const metadata = this.recordFromJson(row.metadata);
    return Object.freeze({
      id: row.id,
      escrowId: row.escrowId,
      challengeId: this.optionalString(row.challengeId),
      method: row.method,
      status: row.status,
      idempotencyKey: row.idempotencyKey,
      actorId: this.optionalString(row.actorId),
      failureReason: this.optionalString(row.failureReason),
      settlement: (metadata as any)?.settlement,
      feeEntry: (metadata as any)?.feeEntry,
      metadata,
      createdAt: this.isoFromPrisma(row.createdAt),
    });
  }

  private requireTransaction(id: string) {
    const transaction = this.transactions.get(id);
    if (!transaction) {
      throw new NotFoundException('Protected transaction was not found.');
    }
    return transaction;
  }

  private requireDispute(id: string) {
    const dispute = this.disputes.get(id);
    if (!dispute) {
      throw new NotFoundException('Escrow dispute was not found.');
    }
    return dispute;
  }

  private rateLimit(key: string, limit: number, windowMs: number) {
    const result = this.security?.checkRateLimit(key, limit, windowMs);
    if (result && !result.allowed) {
      throw new ForbiddenException({
        message: 'Rate limit exceeded.',
        retryAfter: result.resetAt,
      });
    }
  }

  private assertMode(mode: string): TransactionProtectionMode {
    if (mode !== 'direct' && mode !== 'escrow_optional' && mode !== 'escrow_required') {
      throw new BadRequestException('Transaction protection mode is invalid.');
    }
    return mode;
  }

  private assertPolicyScope(scope: string): TransactionProtectionPolicyScope {
    if (scope !== 'platform' && scope !== 'category' && scope !== 'provider' && scope !== 'product') {
      throw new BadRequestException('Transaction protection policy scope is invalid.');
    }
    return scope;
  }

  private assertDisputeStatus(status: string): EscrowDisputeStatus {
    const statuses: EscrowDisputeStatus[] = [
      'open',
      'evidence_requested',
      'under_review',
      'escalated',
      'resolved_released',
      'resolved_refunded',
      'resolved_split',
      'rejected',
      'cancelled',
    ];
    if (!statuses.includes(status as EscrowDisputeStatus)) {
      throw new BadRequestException('Dispute status is invalid.');
    }
    return status as EscrowDisputeStatus;
  }

  private assertPositiveAmount(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('Amount must be a positive number.');
    }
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

  private metadataString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private normalizeCurrency(currency?: string): string {
    return (currency || 'NGN').trim().toUpperCase();
  }

  private roundMoney(amount: number): number {
    return Math.round(amount * 100) / 100;
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${randomBytes(5).toString('hex')}`;
  }

  private hashSecret(secret: string): string {
    return createHash('sha256').update(secret).digest('hex');
  }

  private hoursToMs(hours: number): number {
    return Math.max(1, hours) * 60 * 60 * 1000;
  }

  private minutesToMs(minutes: number): number {
    return Math.max(1, minutes) * 60 * 1000;
  }

  private inDateRange(createdAt: string, from?: string, to?: string) {
    const created = Date.parse(createdAt);
    if (from && created < Date.parse(from)) {
      return false;
    }
    if (to && created > Date.parse(to)) {
      return false;
    }
    return true;
  }

  private numberFromPrisma(value: unknown): number {
    if (typeof value === 'number') {
      return this.roundMoney(value);
    }

    if (typeof value === 'string') {
      return this.roundMoney(Number(value));
    }

    if (value && typeof value === 'object' && 'toString' in value) {
      return this.roundMoney(Number(String(value)));
    }

    return 0;
  }

  private isoFromPrisma(value: unknown): string {
    if (value instanceof Date) {
      return value.toISOString();
    }

    if (typeof value === 'string') {
      return new Date(value).toISOString();
    }

    return new Date().toISOString();
  }

  private recordFromJson(value: unknown): Readonly<Record<string, unknown>> | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    return Object.freeze(JSON.parse(JSON.stringify(value)));
  }

  private cloneTransaction(transaction: ProtectedTransactionRecord): ProtectedTransactionRecord {
    return Object.freeze({
      ...transaction,
      metadata: transaction.metadata ? Object.freeze({ ...transaction.metadata }) : undefined,
    });
  }

  private cloneReconciliationReport(report: {
    id: string;
    generatedAt: string;
    filters: Record<string, unknown>;
    summary: Record<string, unknown>;
    records?: ReadonlyArray<ProtectedTransactionRecord>;
  }) {
    return Object.freeze({
      id: report.id,
      generatedAt: report.generatedAt,
      filters: Object.freeze({ ...report.filters }),
      summary: Object.freeze(JSON.parse(JSON.stringify(report.summary))),
      records: report.records
        ? Object.freeze(report.records.map((record) => this.cloneTransaction(record)))
        : undefined,
    });
  }

  private async persistFeeTiers(tiers: EscrowFeeTierConfig[]) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowFeeTier) {
      return;
    }
    for (const tier of tiers) {
      await prisma.escrowFeeTier.upsert({
        where: { id: tier.id },
        update: tier,
        create: tier,
      });
    }
  }

  private async persistPolicy(policy: TransactionProtectionPolicyConfig) {
    const prisma = this.prisma as any;
    if (!prisma?.transactionProtectionPolicy) {
      return;
    }
    await prisma.transactionProtectionPolicy.upsert({
      where: { scope_scopeId: { scope: policy.scope, scopeId: policy.scopeId } },
      update: policy,
      create: policy,
    });
  }

  private async persistTransaction(transaction: ProtectedTransactionRecord) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowTransaction) {
      return;
    }
    const write = async (client: any) => {
      await client.escrowTransaction.upsert({
        where: { id: transaction.id },
        update: this.prismaEscrowData(transaction),
        create: this.prismaEscrowData(transaction),
      });
      await this.emitEscrowOutbox('transaction.persisted', transaction.id, {
        protectedReference: transaction.protectedReference,
        paymentReference: transaction.paymentReference,
        status: transaction.status,
        entityType: transaction.entityType,
        entityId: transaction.entityId,
        buyerId: transaction.buyerId,
        recipientId: transaction.recipientId,
        principalAmount: transaction.principalAmount,
        escrowFeeAmount: transaction.escrowFeeAmount,
      }, `escrow:${transaction.id}:persisted:${transaction.status}`, client);
    };

    if (typeof prisma.$transaction === 'function') {
      await prisma.$transaction((tx: any) => write(tx));
      return;
    }

    await write(prisma);
  }

  private prismaEscrowData(transaction: ProtectedTransactionRecord) {
    return {
      id: transaction.id,
      protectedReference: transaction.protectedReference,
      paymentReference: transaction.paymentReference,
      buyerId: transaction.buyerId,
      recipientId: transaction.recipientId,
      recipientType: transaction.recipientType,
      entityType: transaction.entityType,
      entityId: transaction.entityId,
      status: transaction.status,
      protectionMode: transaction.protectionMode,
      principalAmount: transaction.principalAmount,
      escrowFeeAmount: transaction.escrowFeeAmount,
      totalPaymentAmount: transaction.totalPaymentAmount,
      currency: transaction.currency,
      autoReleaseAt: transaction.autoReleaseAt ? new Date(transaction.autoReleaseAt) : undefined,
      paymentExpiresAt: transaction.paymentExpiresAt ? new Date(transaction.paymentExpiresAt) : undefined,
      fundedAt: transaction.fundedAt ? new Date(transaction.fundedAt) : undefined,
      releasedAt: transaction.releasedAt ? new Date(transaction.releasedAt) : undefined,
      disputedAt: transaction.disputedAt ? new Date(transaction.disputedAt) : undefined,
      metadata: transaction.metadata ? JSON.parse(JSON.stringify(transaction.metadata)) : undefined,
    };
  }

  private async persistTransition(transition: (typeof this.transitions)[number]) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowTransition) {
      return;
    }
    const write = async (client: any) => {
      await client.escrowTransition.upsert({
        where: { id: transition.id },
        update: transition,
        create: transition,
      });
      await this.emitEscrowOutbox('transition.persisted', transition.escrowId, {
        transitionId: transition.id,
        fromStatus: transition.fromStatus,
        toStatus: transition.toStatus,
        actorId: transition.actorId,
        reason: transition.reason,
        metadata: transition.metadata,
      }, transition.idempotencyKey
        ? `escrow:${transition.escrowId}:transition:${transition.idempotencyKey}`
        : `escrow:${transition.escrowId}:transition:${transition.id}`, client);
    };

    if (typeof prisma.$transaction === 'function') {
      await prisma.$transaction((tx: any) => write(tx));
      return;
    }

    await write(prisma);
  }

  private async persistChallenge(challenge: EscrowReleaseChallengeRecord) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowReleaseChallenge) {
      return;
    }
    await prisma.escrowReleaseChallenge.upsert({
      where: { id: challenge.id },
      update: {
        ...challenge,
        expiresAt: new Date(challenge.expiresAt),
        usedAt: challenge.usedAt ? new Date(challenge.usedAt) : undefined,
        createdAt: new Date(challenge.createdAt),
      },
      create: {
        ...challenge,
        expiresAt: new Date(challenge.expiresAt),
        usedAt: challenge.usedAt ? new Date(challenge.usedAt) : undefined,
        createdAt: new Date(challenge.createdAt),
      },
    });
  }

  private async persistAttempt(attempt: EscrowReleaseAttemptRecord) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowReleaseAttempt) {
      return;
    }
    const data = {
      id: attempt.id,
      escrowId: attempt.escrowId,
      challengeId: attempt.challengeId,
      method: attempt.method,
      status: attempt.status,
      idempotencyKey: attempt.idempotencyKey,
      actorId: attempt.actorId,
      failureReason: attempt.failureReason,
      metadata: JSON.parse(JSON.stringify({
        ...(attempt.metadata || {}),
        settlement: attempt.settlement,
        feeEntry: attempt.feeEntry,
      })),
      createdAt: new Date(attempt.createdAt),
    };
    const write = async (client: any) => {
      await client.escrowReleaseAttempt.upsert({
        where: { idempotencyKey: attempt.idempotencyKey },
        update: data,
        create: data,
      });
      await this.emitEscrowOutbox('release_attempt.persisted', attempt.escrowId, {
        attemptId: attempt.id,
        status: attempt.status,
        method: attempt.method,
        actorId: attempt.actorId,
        failureReason: attempt.failureReason,
        settlementRecorded: Boolean(attempt.settlement),
        feeRecorded: Boolean(attempt.feeEntry),
      }, `escrow:${attempt.escrowId}:release_attempt:${attempt.idempotencyKey}`, client);
    };

    if (typeof prisma.$transaction === 'function') {
      await prisma.$transaction((tx: any) => write(tx));
      return;
    }

    await write(prisma);
  }

  private async persistDispute(dispute: EscrowDisputeRecord) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowDispute) {
      return;
    }
    const write = async (client: any) => {
      await client.escrowDispute.upsert({
        where: { id: dispute.id },
        update: this.prismaDisputeData(dispute),
        create: this.prismaDisputeData(dispute),
      });
      await this.emitEscrowOutbox('dispute.persisted', dispute.escrowId, {
        disputeId: dispute.id,
        status: dispute.status,
        openedById: dispute.openedById,
        severity: dispute.severity,
        resolvedAt: dispute.resolvedAt,
      }, `escrow:${dispute.escrowId}:dispute:${dispute.id}:${dispute.status}`, client);
    };

    if (typeof prisma.$transaction === 'function') {
      await prisma.$transaction((tx: any) => write(tx));
      return;
    }

    await write(prisma);
  }

  private prismaDisputeData(dispute: EscrowDisputeRecord) {
    return {
      ...dispute,
      activeKey: ACTIVE_DISPUTE_STATUSES.includes(dispute.status)
        ? `active:${dispute.escrowId}`
        : null,
      resolution: dispute.resolution ? JSON.parse(JSON.stringify(dispute.resolution)) : undefined,
      metadata: dispute.metadata ? JSON.parse(JSON.stringify(dispute.metadata)) : undefined,
      createdAt: new Date(dispute.createdAt),
      updatedAt: new Date(dispute.updatedAt),
      resolvedAt: dispute.resolvedAt ? new Date(dispute.resolvedAt) : undefined,
    };
  }

  private async persistEvidence(evidence: {
    id: string;
    disputeId: string;
    submittedById: string;
    evidenceType: string;
    storageObjectKey?: string;
    metadata?: Readonly<Record<string, unknown>>;
    createdAt: string;
  }) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowDisputeEvidence) {
      return;
    }
    await prisma.escrowDisputeEvidence.upsert({
      where: { id: evidence.id },
      update: {
        ...evidence,
        metadata: evidence.metadata ? JSON.parse(JSON.stringify(evidence.metadata)) : undefined,
        createdAt: new Date(evidence.createdAt),
      },
      create: {
        ...evidence,
        metadata: evidence.metadata ? JSON.parse(JSON.stringify(evidence.metadata)) : undefined,
        createdAt: new Date(evidence.createdAt),
      },
    });
  }

  private async persistTrustSignal(signal: TrustSignalSnapshotRecord) {
    const prisma = this.prisma as any;
    if (!prisma?.trustSignalSnapshot) {
      return;
    }
    const data = {
      ...signal,
      metadata: signal.metadata ? JSON.parse(JSON.stringify(signal.metadata)) : undefined,
      createdAt: new Date(signal.createdAt),
    };
    const write = async (client: any) => {
      await client.trustSignalSnapshot.upsert({
        where: { id: signal.id },
        update: data,
        create: data,
      });
      await this.emitEscrowOutbox('trust_signal.persisted', signal.entityId, {
        signalId: signal.id,
        escrowId: signal.escrowId,
        entityType: signal.entityType,
        entityId: signal.entityId,
        signal: signal.signal,
        active: signal.active,
        metadata: signal.metadata,
      }, `trust:${signal.entityType}:${signal.entityId}:${signal.signal}:${signal.escrowId}`, client);
      await this.emitDiscoveryInvalidation('trust.visibility.invalidate', signal.entityId, {
        entityType: signal.entityType,
        entityId: signal.entityId,
        signal: signal.signal,
        reason: 'trust_signal_persisted',
      }, `discovery:trust:${signal.entityType}:${signal.entityId}:${signal.signal}:${signal.escrowId}`, client);
    };

    if (typeof prisma.$transaction === 'function') {
      await prisma.$transaction((tx: any) => write(tx));
      return;
    }

    await write(prisma);
  }

  private async persistReconciliationReport(report: {
    id: string;
    filters: Record<string, unknown>;
    summary: Record<string, unknown>;
    generatedAt: string;
  }) {
    const prisma = this.prisma as any;
    if (!prisma?.escrowReconciliationReport) {
      return;
    }
    const write = async (client: any) => {
      await client.escrowReconciliationReport.upsert({
        where: { id: report.id },
        update: {
          filters: report.filters,
          summary: report.summary,
          createdAt: new Date(report.generatedAt),
        },
        create: {
          id: report.id,
          filters: report.filters,
          summary: report.summary,
          createdAt: new Date(report.generatedAt),
        },
      });
      await this.emitEscrowOutbox('reconciliation_report.persisted', report.id, {
        filters: report.filters,
        summary: report.summary,
      }, `escrow:reconciliation:${report.id}:persisted`, client);
    };

    if (typeof prisma.$transaction === 'function') {
      await prisma.$transaction((tx: any) => write(tx));
      return;
    }

    await write(prisma);
  }

  private async emitEscrowOutbox(
    action: string,
    aggregateId: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
    client?: any,
  ): Promise<void> {
    await this.outbox?.enqueueDomainEvent('escrow', action, aggregateId, {
      ...payload,
      emittedAt: new Date().toISOString(),
    }, {
      aggregateType: 'escrow',
      idempotencyKey,
      correlationId: this.metadataString(payload.protectedReference)
        || this.metadataString(payload.paymentReference)
        || idempotencyKey,
      causationId: this.metadataString(payload.transitionId)
        || this.metadataString(payload.attemptId)
        || this.metadataString(payload.disputeId),
      client,
    });
  }

  private async emitDiscoveryInvalidation(
    action: string,
    aggregateId: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
    client?: any,
  ): Promise<void> {
    await this.outbox?.enqueueDomainEvent('discovery', action, aggregateId, {
      ...payload,
      emittedAt: new Date().toISOString(),
    }, {
      aggregateType: 'discovery_invalidation',
      idempotencyKey,
      correlationId: idempotencyKey,
      client,
    });
  }
}
