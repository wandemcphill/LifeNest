import type { OnModuleInit } from '@nestjs/common';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { createHash } from 'crypto';
import {
  compactCorrelation,
  correlationFromRecord,
  logRuntimeEvent,
} from '../../common/observability/runtime-logger';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { HealthcarePilotOperationsService } from '../healthcare-marketplace-ops/healthcare-pilot-operations.service';
import { OperationalOutboxService } from '../operational-outbox/operational-outbox.service';
import { RealtimeEventService } from '../realtime/realtime-event.service';
import {
  CommissionCategory,
  CommissionPolicyService,
} from '../commission-policy/commission-policy.service';
import {
  WALLET_DURABLE_BALANCE_STORE,
  type WalletDurableBalanceStore,
} from './wallet-durable-balance-store.token';

export type WalletAccountType =
  | 'customer'
  | 'creator'
  | 'professional'
  | 'store'
  | 'storefront'
  | 'platform';

export type WalletLedgerDirection = 'credit' | 'debit';

export type WalletLedgerReason =
  | 'payment_split'
  | 'manual_credit'
  | 'withdrawal'
  | 'refund'
  | 'adjustment';

export type WalletSettlementPurpose =
  | 'order'
  | 'consultation'
  | 'lab_order'
  | 'healthcare_booking'
  | 'subscription'
  | 'room_rental'
  | 'room_access'
  | 'content_license'
  | 'tip'
  | 'wallet_topup'
  | 'other';

export type WalletPayoutStatus =
  | 'requested'
  | 'approved'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'cancelled';

export interface WalletLedgerEntry {
  readonly id: string;
  readonly sequence: number;
  readonly accountId: string;
  readonly accountType: WalletAccountType;
  readonly direction: WalletLedgerDirection;
  readonly amount: number;
  readonly currency: string;
  readonly balanceAfter: number;
  readonly reference: string;
  readonly reason: WalletLedgerReason;
  readonly previousHash: string;
  readonly hash: string;
  readonly createdAt: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface WalletSettlementPreview {
  readonly grossAmount: number;
  readonly platformFee: number;
  readonly creatorAmount: number;
  // Widened from the old literal 40/60 — the split is now resolved per category
  // by CommissionPolicyService. Defaults remain 40/60 until a category is re-priced.
  readonly platformPercentage: number;
  readonly recipientPercentage: number;
}

export interface WalletSettlementInput {
  readonly amount: number;
  readonly recipientId: string;
  readonly recipientType: WalletAccountType;
  readonly reference?: string;
  readonly currency?: string;
  readonly purpose?: WalletSettlementPurpose;
  readonly actorId?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface WalletCreditInput {
  readonly accountId: string;
  readonly accountType?: WalletAccountType;
  readonly amount: number;
  readonly currency?: string;
  readonly reference?: string;
  readonly reason?: WalletLedgerReason;
  readonly actorId?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface WalletDebitInput {
  readonly accountId: string;
  readonly accountType?: WalletAccountType;
  readonly amount: number;
  readonly currency?: string;
  readonly reference: string;
  readonly reason?: WalletLedgerReason;
  readonly actorId?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface WalletReversalInput extends WalletDebitInput {
  readonly originalReference?: string;
}

export interface WalletReversalResult {
  readonly reference: string;
  readonly accountId: string;
  readonly accountType: WalletAccountType;
  readonly currency: string;
  readonly requestedAmount: number;
  readonly reversedAmount: number;
  readonly shortfallAmount: number;
  readonly entry?: WalletLedgerEntry;
}

export interface WalletSettlementReversalInput extends WalletSettlementInput {
  readonly reference: string;
  readonly reversalReference?: string;
}

export interface WalletSettlementReversalResult extends WalletSettlementPreview {
  readonly originalReference: string;
  readonly reversalReference: string;
  readonly currency: string;
  readonly platformEntry?: WalletLedgerEntry;
  readonly recipientEntry?: WalletLedgerEntry;
  readonly platformShortfallAmount: number;
  readonly recipientShortfallAmount: number;
  readonly fullyReversed: boolean;
}

export interface WalletSettlementCommandInput extends WalletSettlementInput {
  readonly subscriptionId?: string;
  readonly roomRentalId?: string;
  readonly commandId?: string;
}

export interface WalletSettlementResult extends WalletSettlementPreview {
  readonly reference: string;
  readonly currency: string;
  readonly platformEntry: WalletLedgerEntry;
  readonly recipientEntry: WalletLedgerEntry;
}

export interface WalletPayoutRequestInput {
  readonly accountId: string;
  readonly accountType?: WalletAccountType;
  readonly amount: number;
  readonly currency?: string;
  readonly reference?: string;
  readonly provider?: string;
  readonly providerReference?: string;
  readonly actorId?: string;
  readonly destination?: Record<string, unknown>;
  readonly metadata?: Record<string, unknown>;
}

export interface WalletPayoutTransitionInput {
  readonly payoutId?: string;
  readonly reference?: string;
  readonly status: WalletPayoutStatus;
  readonly providerReference?: string;
  readonly failureReason?: string;
  readonly actorId?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface EscrowProtectionFeeInput {
  readonly amount: number;
  readonly currency?: string;
  readonly reference?: string;
  readonly actorId?: string;
  readonly metadata?: Record<string, unknown>;
}

export interface WalletPayoutHistoryEntry {
  readonly status: WalletPayoutStatus;
  readonly at: string;
  readonly providerReference?: string;
  readonly failureReason?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface WalletPayout {
  readonly id: string;
  readonly reference: string;
  readonly accountId: string;
  readonly accountType: WalletAccountType;
  readonly amount: number;
  readonly currency: string;
  readonly status: WalletPayoutStatus;
  readonly provider?: string;
  readonly providerReference?: string;
  readonly destination?: Readonly<Record<string, unknown>>;
  readonly requestedAt: string;
  readonly updatedAt: string;
  readonly ledgerEntry: WalletLedgerEntry;
  readonly reversalEntry?: WalletLedgerEntry;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly history: ReadonlyArray<WalletPayoutHistoryEntry>;
}

export interface WalletPayoutRejection {
  readonly success: false;
  readonly accountId: string;
  readonly amount: number;
  readonly currency: string;
  readonly status: 'rejected';
  readonly reason: 'insufficient_funds';
  readonly availableBalance: number;
  readonly reference: string;
}

export interface WalletLedgerIntegrityReport {
  readonly valid: boolean;
  readonly checkedAt: string;
  readonly entryCount: number;
  readonly lastHash: string;
  readonly failures: ReadonlyArray<string>;
}

export interface WalletLedgerReconciliationAccount {
  readonly accountId: string;
  readonly accountType: WalletAccountType;
  readonly currency: string;
  readonly storedBalance: number;
  readonly replayedBalance: number;
  readonly entryCount: number;
  readonly matches: boolean;
  readonly updatedAt?: string;
}

export interface WalletLedgerReconciliationReport {
  readonly valid: boolean;
  readonly checkedAt: string;
  readonly entryCount: number;
  readonly lastHash: string;
  readonly failureCount: number;
  readonly failures: ReadonlyArray<string>;
  readonly durableBalanceMismatchCount: number;
  readonly durableBalanceMismatches: ReadonlyArray<string>;
  readonly hydrationWarningCount: number;
  readonly hydrationWarnings: ReadonlyArray<string>;
  readonly accountCount: number;
  readonly mismatchedAccountCount: number;
  readonly accounts: ReadonlyArray<WalletLedgerReconciliationAccount>;
}

export interface WalletDurableHydrationReport {
  readonly hydrated: boolean;
  readonly hydratedAt: string;
  readonly walletCount: number;
  readonly ledgerEntryCount: number;
  readonly payoutCount: number;
  readonly warningCount: number;
  readonly warnings: ReadonlyArray<string>;
}

interface WalletBalanceRecord {
  readonly accountId: string;
  readonly accountType: WalletAccountType;
  readonly currency: string;
  readonly availableBalance: number;
  readonly updatedAt: string;
}

const PLATFORM_ACCOUNT_ID = 'platform:fees';
const GENESIS_HASH = 'genesis';

@Injectable()
export class WalletService implements OnModuleInit {
  private readonly ledger: WalletLedgerEntry[] = [];
  private readonly balances = new Map<string, WalletBalanceRecord>();
  private readonly durableBalances = new Map<string, WalletBalanceRecord>();
  private readonly settlements = new Map<string, WalletSettlementResult>();
  private readonly payouts = new Map<string, WalletPayout>();
  private readonly payoutReferenceIndex = new Map<string, string>();
  private readonly platformFeeEntriesByReference = new Map<string, WalletLedgerEntry>();
  private readonly reversalResults = new Map<string, WalletReversalResult>();
  private hydrationWarnings: string[] = [];
  // Serializes durable appends so the single global ledger hash chain stays
  // consistent across the store transaction's await boundary.
  private durableAppendChain: Promise<unknown> = Promise.resolve();

  // The take-rate resolver. Defaulted so `new WalletService()` (and the direct
  // tests) keep working; DI supplies the shared singleton in production.
  private readonly commissionPolicy: CommissionPolicyService;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly outbox?: OperationalOutboxService,
    @Optional() private readonly pilot?: HealthcarePilotOperationsService,
    @Optional() private readonly realtime?: RealtimeEventService,
    @Optional()
    @Inject(WALLET_DURABLE_BALANCE_STORE)
    private readonly durableStore?: WalletDurableBalanceStore,
    @Optional() commissionPolicy?: CommissionPolicyService,
  ) {
    this.commissionPolicy = commissionPolicy ?? new CommissionPolicyService();
  }

  /**
   * True when a durable, cross-instance balance authority is configured. In this
   * mode the balance DECISION is owned by the durable store (serialized + CAS),
   * not by the per-process in-memory Map, making wallet writes multi-instance safe.
   */
  private get durableAuthoritative(): boolean {
    return Boolean(this.durableStore);
  }

  private durableWalletKey(
    accountId: string,
    accountType: WalletAccountType,
    currency: string,
  ): string {
    return `${accountId}::${accountType}::${this.normalizeCurrency(currency)}`;
  }

  /**
   * Append a ledger entry whose balance is decided by the durable authority when
   * one is configured. When the durable store rejects a debit for insufficient
   * funds, `applied` is false and no in-memory entry is created. Without a store
   * this is exactly the legacy single-instance in-memory append.
   */
  private async appendDurable(input: {
    readonly accountId: string;
    readonly accountType: WalletAccountType;
    readonly direction: WalletLedgerDirection;
    readonly amount: number;
    readonly currency: string;
    readonly reference: string;
    readonly reason: WalletLedgerReason;
    readonly metadata?: Record<string, unknown>;
  }): Promise<{
    readonly entry?: WalletLedgerEntry;
    readonly applied: boolean;
    readonly replayed: boolean;
    readonly balanceAfter: number;
    readonly reason?: 'insufficient_funds';
  }> {
    const normalized = {
      ...input,
      amount: this.roundMoney(input.amount),
      currency: this.normalizeCurrency(input.currency),
      reference: this.normalizeReference(input.reference),
    };

    if (!this.durableStore) {
      const entry = this.appendEntry(normalized, { persist: false });
      return { entry, applied: true, replayed: false, balanceAfter: entry.balanceAfter };
    }

    const businessKey = this.walletLedgerBusinessKey(normalized);
    const store = this.durableStore;

    // The in-memory ledger is a single global hash chain. Serialize durable appends
    // in this process so the chain head we compose against (inside the store
    // transaction) is still the head when we commit the projection afterward.
    return this.runDurableAppendExclusive(async () => {
      const replayEntry = this.findEntryByBusinessKey(normalized);

      // The Wallet→User FK is RESTRICT: a platform-owned ledger row needs its system
      // user provisioned before the wallet row is upserted inside the mutation
      // transaction. Regular users must already exist; a missing owner makes the
      // ledger insert (and therefore the whole mutation) fail closed.
      if (normalized.accountType === 'platform' && normalized.accountId === PLATFORM_ACCOUNT_ID) {
        await this.ensurePlatformLedgerUser();
      }

      let composed: WalletLedgerEntry | undefined;
      const mutation = await store.applyMutation({
        walletKey: this.durableWalletKey(
          normalized.accountId,
          normalized.accountType,
          normalized.currency,
        ),
        accountId: normalized.accountId,
        accountType: normalized.accountType,
        currency: normalized.currency,
        direction: normalized.direction,
        amount: normalized.amount,
        businessKey,
        buildLedgerRow: ({ balanceAfter }) => {
          composed = this.composeLedgerEntry(normalized, balanceAfter);
          return this.toDurableLedgerRow(composed, businessKey);
        },
        emitLedgerOutbox: async (client, row) => {
          if (composed) {
            await this.emitLedgerEntryOutbox(composed, row, client);
          }
        },
      });

      if (!mutation.applied) {
        return {
          applied: false as const,
          replayed: mutation.replayed,
          balanceAfter: mutation.balanceAfter,
          reason: mutation.reason,
        };
      }

      if (mutation.replayed) {
        // The durable row already exists; never re-persist. Reuse the in-process
        // entry, or catch the projection up from the authority's balance.
        const entry =
          replayEntry ??
          this.appendEntry(normalized, {
            persist: false,
            overrideBalanceAfter: mutation.balanceAfter,
          });
        return { entry, applied: true as const, replayed: true, balanceAfter: mutation.balanceAfter };
      }

      // Durable row + balance committed atomically; advance the in-memory projection.
      this.pushLedgerEntry(composed!);
      return {
        entry: this.cloneEntry(composed!),
        applied: true as const,
        replayed: false,
        balanceAfter: mutation.balanceAfter,
      };
    });
  }

  /**
   * Convert a composed in-memory ledger entry into the durable row inserted INSIDE
   * the balance-mutation transaction. The durable reference/idempotency/metadata
   * shape mirrors the legacy persistence path so replay reconciliation stays stable.
   */
  private toDurableLedgerRow(
    entry: WalletLedgerEntry,
    businessKey: string,
  ): import('./wallet-durable-balance-store').WalletDurableLedgerRow {
    return {
      businessKey,
      reference: `${entry.reference}:${entry.id}`,
      idempotencyKey: entry.id,
      entryType: this.toPrismaLedgerEntryType(entry),
      direction: entry.direction,
      amount: entry.amount,
      currency: entry.currency,
      runningBalance: entry.balanceAfter,
      metadata: this.jsonObject({
        ...(entry.metadata || {}),
        sourceLedgerId: entry.id,
        sourceSequence: entry.sequence,
        sourceCreatedAt: entry.createdAt,
        originalReference: entry.reference,
        accountType: entry.accountType,
        walletLedgerBusinessKey: businessKey,
        durableWalletLedger: this.ledgerEntryPayload(entry),
      }),
      previousHash: entry.previousHash,
      entryHash: entry.hash,
      walletLastEntryHash: entry.hash,
    };
  }

  /** Enqueue the ledger outbox event inside the mutation transaction. */
  private async emitLedgerEntryOutbox(
    entry: WalletLedgerEntry,
    row: import('./wallet-durable-balance-store').WalletDurableLedgerRow,
    client: unknown,
  ): Promise<void> {
    await this.emitWalletOutbox(
      'ledger_entry.persisted',
      entry.id,
      {
        businessKey: row.businessKey,
        accountId: entry.accountId,
        accountType: entry.accountType,
        direction: entry.direction,
        amount: entry.amount,
        currency: entry.currency,
        reference: entry.reference,
        reason: entry.reason,
        balanceAfter: entry.balanceAfter,
        previousHash: entry.previousHash,
        entryHash: entry.hash,
      },
      `wallet:ledger:${row.businessKey}:${entry.id}`,
      client,
    );
  }

  /** Global in-process serializer for durable wallet appends (single chain head). */
  private runDurableAppendExclusive<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.durableAppendChain.then(fn, fn);
    // Keep the chain alive but swallow the value/rejection for the NEXT waiter only;
    // the real result/rejection is returned to THIS caller via `run`.
    this.durableAppendChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async onModuleInit() {
    this.assertDurableAuthorityConfigured();
    await this.hydrateFromPrisma().catch(() => undefined);
  }

  /** True when a durable, cross-instance balance authority is wired (production). */
  isDurableAuthoritative(): boolean {
    return this.durableAuthoritative;
  }

  /**
   * Fail closed at boot: a real deployment (DATABASE_URL present) MUST have the
   * durable balance store wired. Otherwise WalletService would silently fall back
   * to the single-instance in-memory authority — not multi-instance safe — and
   * the legacy availableBalance writer in persistLedgerEntry would go live. We
   * refuse to start rather than serve money traffic from legacy mode.
   */
  private assertDurableAuthorityConfigured(): void {
    if (process.env.DATABASE_URL && !this.durableStore) {
      throw new Error(
        'WalletService refusing to start: DATABASE_URL is set but no durable balance ' +
          'store is configured (WALLET_DURABLE_BALANCE_STORE). Refusing to run in ' +
          'legacy in-memory mode, which is not multi-instance safe.',
      );
    }
  }

  async hydrateDurableState(): Promise<WalletDurableHydrationReport> {
    return this.hydrateFromPrisma();
  }

  async calculateSettlement(amount: number): Promise<WalletSettlementPreview> {
    return this.buildSettlement(amount);
  }

  calculateSplit(amount: number): WalletSettlementPreview {
    return this.buildSettlement(amount);
  }

  async settlePayment(input: WalletSettlementInput): Promise<WalletSettlementResult> {
    this.assertLedgerIntegrity();
    this.assertStoresCannotReceiveTips(input.purpose, input.recipientType);

    const settlement = this.buildSettlement(input.amount, input.purpose);
    const reference = this.normalizeReference(
      input.reference || this.createUniqueSettlementReference(),
    );
    const currency = this.normalizeCurrency(input.currency);
    const existing = this.settlements.get(reference);
    const settlementCorrelation = compactCorrelation({
      ...correlationFromRecord(input.metadata),
      transactionId: reference,
    });

    if (existing) {
      this.assertSameSettlement(existing, input, settlement, currency);
      await this.persistLedgerEntry(existing.platformEntry, existing.platformEntry.accountType);
      await this.persistLedgerEntry(existing.recipientEntry, existing.recipientEntry.accountType);
      logRuntimeEvent({
        event: 'wallet.settlement.replayed',
        correlation: settlementCorrelation,
        metadata: {
          reference,
          currency,
          recipientType: input.recipientType,
          purpose: input.purpose || 'other',
        },
      });
      return this.cloneSettlementResult(existing);
    }

    const metadata = {
      ...(input.metadata || {}),
      purpose: input.purpose || 'other',
      grossAmount: settlement.grossAmount,
      split: `${settlement.platformPercentage}/${settlement.recipientPercentage}`,
    };

    const platformEntry = (await this.appendDurable({
      accountId: PLATFORM_ACCOUNT_ID,
      accountType: 'platform',
      direction: 'credit',
      amount: settlement.platformFee,
      currency,
      reference,
      reason: 'payment_split',
      metadata,
    })).entry!;

    const recipientEntry = (await this.appendDurable({
      accountId: input.recipientId,
      accountType: input.recipientType,
      direction: 'credit',
      amount: settlement.creatorAmount,
      currency,
      reference,
      reason: 'payment_split',
      metadata,
    })).entry!;

    const result = Object.freeze({
      ...settlement,
      reference,
      currency,
      platformEntry,
      recipientEntry,
    });

    this.settlements.set(reference, result);
    await this.persistLedgerEntry(platformEntry, platformEntry.accountType);
    await this.persistLedgerEntry(recipientEntry, recipientEntry.accountType);
    logRuntimeEvent({
      event: 'wallet.settlement.recorded',
      correlation: settlementCorrelation,
      metadata: {
        reference,
        currency,
        grossAmount: settlement.grossAmount,
        platformFee: settlement.platformFee,
        recipientAmount: settlement.creatorAmount,
        recipientType: input.recipientType,
        purpose: input.purpose || 'other',
        platformLedgerEntryId: platformEntry.id,
        recipientLedgerEntryId: recipientEntry.id,
      },
    });
    this.auditWalletAction('wallet.settlement.recorded', input.actorId, 'wallet_settlement', reference, {
      reference,
      currency,
      grossAmount: settlement.grossAmount,
      platformFee: settlement.platformFee,
      recipientAmount: settlement.creatorAmount,
      recipientType: input.recipientType,
      purpose: input.purpose || 'other',
      protectedTransactionId: this.metadataString(input.metadata?.protectedTransactionId),
      paymentReference: this.metadataString(input.metadata?.paymentReference),
      platformLedgerEntryId: platformEntry.id,
      recipientLedgerEntryId: recipientEntry.id,
    });

    return this.cloneSettlementResult(result);
  }

  async recordSplitSettlement(input: WalletSettlementInput): Promise<WalletSettlementResult> {
    return this.settlePayment(input);
  }

  async settleSubscription(
    input: WalletSettlementCommandInput,
  ): Promise<WalletSettlementResult> {
    return this.settlePayment({
      ...input,
      purpose: 'subscription',
      metadata: {
        ...(input.metadata || {}),
        settlementCommand: 'subscription',
        subscriptionId: input.subscriptionId,
        commandId: input.commandId,
      },
    });
  }

  async settleRoomRental(
    input: WalletSettlementCommandInput,
  ): Promise<WalletSettlementResult> {
    return this.settlePayment({
      ...input,
      purpose: 'room_rental',
      metadata: {
        ...(input.metadata || {}),
        settlementCommand: 'room_rental',
        roomRentalId: input.roomRentalId,
        commandId: input.commandId,
      },
    });
  }

  async credit(
    accountId: string,
    amount: number,
    reason: WalletLedgerReason = 'manual_credit',
    metadata?: Record<string, unknown>,
    reference?: string,
  ): Promise<WalletLedgerEntry> {
    return this.recordCredit({
      accountId,
      amount,
      reason,
      metadata,
      reference,
    });
  }

  async recordCredit(input: WalletCreditInput): Promise<WalletLedgerEntry> {
    this.assertLedgerIntegrity();
    this.assertPositiveAmount(input.amount);

    const accountType = input.accountType || 'customer';
    const amount = this.roundMoney(input.amount);
    const currency = this.normalizeCurrency(input.currency);
    const reference = this.normalizeReference(input.reference || this.createId('wallet_credit'));
    const reason = input.reason || 'manual_credit';
    const metadata = input.metadata ? { ...input.metadata } : undefined;
    const existing = this.ledger.find((entry) => {
      return (
        entry.accountId === input.accountId &&
        entry.accountType === accountType &&
        entry.direction === 'credit' &&
        entry.reference === reference &&
        entry.reason === reason
      );
    });

    const entryInput = {
      accountId: input.accountId,
      accountType,
      direction: 'credit',
      amount,
      currency,
      reference,
      reason,
      metadata,
    } as const;

    if (existing) {
      this.assertSameLedgerEntry(existing, entryInput);
      await this.persistLedgerEntry(existing, existing.accountType);
      logRuntimeEvent({
        event: 'wallet.credit.replayed',
        correlation: compactCorrelation({
          ...correlationFromRecord(metadata),
          transactionId: reference,
        }),
        metadata: {
          accountId: input.accountId,
          accountType,
          amount,
          currency,
          reference,
          reason,
          ledgerEntryId: existing.id,
        },
      });
      return this.cloneEntry(existing);
    }

    const credited = await this.appendDurable(entryInput);
    const entry = credited.entry!;

    await this.persistLedgerEntry(entry, entry.accountType);
    this.auditWalletAction('wallet.credit.recorded', input.actorId || this.actorFromMetadata(metadata), 'wallet_ledger_entry', entry.id, {
      accountId: input.accountId,
      accountType: entry.accountType,
      amount: entry.amount,
      currency: entry.currency,
      reference: entry.reference,
      reason: entry.reason,
      balanceAfter: entry.balanceAfter,
      ledgerHash: entry.hash,
    });

    return entry;
  }

  async recordDebit(input: WalletDebitInput): Promise<WalletLedgerEntry> {
    this.assertLedgerIntegrity();
    this.assertPositiveAmount(input.amount);

    const accountType = input.accountType || 'customer';
    const amount = this.roundMoney(input.amount);
    const currency = this.normalizeCurrency(input.currency);
    const reference = this.normalizeReference(input.reference);
    const reason = input.reason || 'adjustment';
    const metadata = input.metadata ? { ...input.metadata } : undefined;
    const entryInput = {
      accountId: input.accountId,
      accountType,
      direction: 'debit' as const,
      amount,
      currency,
      reference,
      reason,
      metadata,
    };
    const existing = this.findEntryByBusinessKey(entryInput);

    if (existing) {
      this.assertSameLedgerEntry(existing, entryInput);
      await this.persistLedgerEntry(existing, existing.accountType);
      logRuntimeEvent({
        event: 'wallet.debit.replayed',
        correlation: compactCorrelation({
          ...correlationFromRecord(metadata),
          transactionId: reference,
        }),
        metadata: {
          accountId: input.accountId,
          accountType,
          amount,
          currency,
          reference,
          reason,
          ledgerEntryId: existing.id,
        },
      });
      return this.cloneEntry(existing);
    }

    const debited = await this.appendDurable(entryInput);
    if (!debited.applied) {
      throw new Error('Wallet ledger cannot create a negative available balance');
    }
    const entry = debited.entry!;

    await this.persistLedgerEntry(entry, entry.accountType);
    this.auditWalletAction('wallet.debit.recorded', input.actorId || this.actorFromMetadata(metadata), 'wallet_ledger_entry', entry.id, {
      accountId: input.accountId,
      accountType: entry.accountType,
      amount: entry.amount,
      currency: entry.currency,
      reference: entry.reference,
      reason: entry.reason,
      balanceAfter: entry.balanceAfter,
      ledgerHash: entry.hash,
    });

    return entry;
  }

  async reverseCredit(input: WalletReversalInput): Promise<WalletReversalResult> {
    this.assertLedgerIntegrity();
    this.assertPositiveAmount(input.amount);

    const accountType = input.accountType || 'customer';
    const requestedAmount = this.roundMoney(input.amount);
    const currency = this.normalizeCurrency(input.currency);
    const reference = this.normalizeReference(input.reference);
    const reason = input.reason || 'refund';
    const reversalKeyInput = {
      accountId: input.accountId,
      accountType,
      direction: 'debit',
      amount: requestedAmount,
      currency,
      reference,
      reason,
    } as const;
    const reversalKey = this.walletLedgerBusinessKey(reversalKeyInput);
    const replayed = this.reversalResults.get(reversalKey);
    if (replayed) {
      return replayed;
    }

    const existing = this.findEntryByBusinessKey(reversalKeyInput);

    if (existing) {
      const result = this.walletReversalResultFromEntry(existing, requestedAmount);
      this.reversalResults.set(reversalKey, result);
      return result;
    }

    const balance = this.getBalanceRecord(input.accountId, accountType, currency);
    const reversibleAmount = this.roundMoney(Math.min(requestedAmount, balance.availableBalance));
    const shortfallAmount = this.roundMoney(requestedAmount - reversibleAmount);

    if (reversibleAmount <= 0) {
      const result = Object.freeze({
        reference,
        accountId: input.accountId,
        accountType,
        currency,
        requestedAmount,
        reversedAmount: 0,
        shortfallAmount,
      });
      this.auditWalletAction('wallet.reversal.shortfall', input.actorId || this.actorFromMetadata(input.metadata), 'wallet_ledger_entry', reference, {
        accountId: input.accountId,
        accountType,
        requestedAmount,
        reversedAmount: 0,
        shortfallAmount,
        currency,
        originalReference: input.originalReference,
      });
      await this.emitWalletOutbox('reversal.shortfall', reference, {
        accountId: input.accountId,
        accountType,
        requestedAmount,
        reversedAmount: 0,
        shortfallAmount,
        currency,
        originalReference: input.originalReference,
      }, `wallet:reversal:${reference}:shortfall`);
      this.reversalResults.set(reversalKey, result);
      return result;
    }

    const entry = await this.recordDebit({
      accountId: input.accountId,
      accountType,
      amount: reversibleAmount,
      currency,
      reference,
      reason,
      actorId: input.actorId,
      metadata: {
        ...(input.metadata || {}),
        originalReference: input.originalReference,
        requestedAmount,
        reversedAmount: reversibleAmount,
        shortfallAmount,
        reversalKind: reason,
      },
    });

    const result = Object.freeze({
      reference,
      accountId: input.accountId,
      accountType,
      currency,
      requestedAmount,
      reversedAmount: entry.amount,
      shortfallAmount,
      entry,
    });
    this.reversalResults.set(reversalKey, result);
    return result;
  }

  async reverseSettlement(
    input: WalletSettlementReversalInput,
  ): Promise<WalletSettlementReversalResult> {
    this.assertLedgerIntegrity();
    this.assertStoresCannotReceiveTips(input.purpose, input.recipientType);

    const settlement = this.buildSettlement(input.amount, input.purpose);
    const originalReference = this.normalizeReference(input.reference);
    const reversalReference = this.normalizeReference(
      input.reversalReference || `${originalReference}:reversal`,
    );
    const currency = this.normalizeCurrency(input.currency);
    const metadata = {
      ...(input.metadata || {}),
      originalReference,
      reversalReference,
      purpose: input.purpose || 'other',
      grossAmount: settlement.grossAmount,
      split: `${settlement.platformPercentage}/${settlement.recipientPercentage}`,
    };
    const platform = await this.reverseCredit({
      accountId: PLATFORM_ACCOUNT_ID,
      accountType: 'platform',
      amount: settlement.platformFee,
      currency,
      reference: reversalReference,
      reason: 'refund',
      actorId: input.actorId,
      originalReference,
      metadata: {
        ...metadata,
        reversalAccount: 'platform',
      },
    });
    const recipient = await this.reverseCredit({
      accountId: input.recipientId,
      accountType: input.recipientType,
      amount: settlement.creatorAmount,
      currency,
      reference: reversalReference,
      reason: 'refund',
      actorId: input.actorId,
      originalReference,
      metadata: {
        ...metadata,
        reversalAccount: 'recipient',
      },
    });
    const result = Object.freeze({
      ...settlement,
      originalReference,
      reversalReference,
      currency,
      platformEntry: platform.entry,
      recipientEntry: recipient.entry,
      platformShortfallAmount: platform.shortfallAmount,
      recipientShortfallAmount: recipient.shortfallAmount,
      fullyReversed: platform.shortfallAmount === 0 && recipient.shortfallAmount === 0,
    });

    logRuntimeEvent({
      event: result.fullyReversed ? 'wallet.settlement.reversed' : 'wallet.settlement.reversal_shortfall',
      correlation: compactCorrelation({
        ...correlationFromRecord(input.metadata),
        transactionId: originalReference,
      }),
      metadata: {
        originalReference,
        reversalReference,
        currency,
        grossAmount: settlement.grossAmount,
        platformShortfallAmount: result.platformShortfallAmount,
        recipientShortfallAmount: result.recipientShortfallAmount,
      },
    });
    await this.emitWalletOutbox('settlement.reversed', reversalReference, {
      originalReference,
      reversalReference,
      currency,
      grossAmount: settlement.grossAmount,
      platformEntryId: platform.entry?.id,
      recipientEntryId: recipient.entry?.id,
      platformShortfallAmount: result.platformShortfallAmount,
      recipientShortfallAmount: result.recipientShortfallAmount,
      fullyReversed: result.fullyReversed,
    }, `wallet:settlement_reversal:${reversalReference}`);

    return result;
  }

  async reverseEscrowProtectionFee(
    input: EscrowProtectionFeeInput & { readonly reversalReference?: string },
  ): Promise<WalletReversalResult> {
    const amount = this.roundMoney(input.amount);
    const currency = this.normalizeCurrency(input.currency);
    const originalReference = this.normalizeReference(input.reference || this.createId('escrow_fee'));
    const reversalReference = this.normalizeReference(
      input.reversalReference || `${originalReference}:reversal`,
    );

    return this.reverseCredit({
      accountId: PLATFORM_ACCOUNT_ID,
      accountType: 'platform',
      amount,
      currency,
      reference: reversalReference,
      reason: 'refund',
      actorId: input.actorId,
      originalReference,
      metadata: {
        ...(input.metadata || {}),
        protectedRevenueType: 'escrow_fee',
        originalReference,
      },
    });
  }

  async recordEscrowProtectionFee(input: EscrowProtectionFeeInput): Promise<WalletLedgerEntry> {
    const amount = this.roundMoney(input.amount);
    const currency = this.normalizeCurrency(input.currency);
    const reference = this.normalizeReference(input.reference || this.createId('escrow_fee'));
    const existing = this.platformFeeEntriesByReference.get(reference);

    if (existing) {
      if (existing.amount !== amount || existing.currency !== currency) {
        throw new Error('Escrow fee reference already exists with different details');
      }

      await this.persistLedgerEntry(existing, existing.accountType);
      return this.cloneEntry(existing);
    }

    const entry = (await this.appendDurable({
      accountId: PLATFORM_ACCOUNT_ID,
      accountType: 'platform',
      direction: 'credit',
      amount,
      currency,
      reference,
      reason: 'adjustment',
      metadata: {
        ...(input.metadata || {}),
        protectedRevenueType: 'escrow_fee',
      },
    })).entry!;

    this.platformFeeEntriesByReference.set(reference, entry);
    await this.persistLedgerEntry(entry, entry.accountType);
    this.auditWalletAction('wallet.escrow_fee.recorded', input.actorId || this.actorFromMetadata(input.metadata), 'wallet_ledger_entry', entry.id, {
      amount,
      currency,
      reference,
      protectedTransactionId: this.metadataString(input.metadata?.protectedTransactionId),
      paymentReference: this.metadataString(input.metadata?.paymentReference),
      ledgerHash: entry.hash,
    });
    return this.cloneEntry(entry);
  }

  async requestPayout(
    input: WalletPayoutRequestInput,
  ): Promise<WalletPayout | WalletPayoutRejection> {
    this.pilot?.assertNotFrozen('freeze_payouts');
    this.assertLedgerIntegrity();
    this.assertPositiveAmount(input.amount);

    const accountId = input.accountId || 'anonymous';
    const accountType = input.accountType || 'customer';
    const amount = this.roundMoney(input.amount);
    const currency = this.normalizeCurrency(input.currency);
    const reference = this.normalizeReference(input.reference || this.createUniquePayoutReference());
    const existing = this.getPayoutByReference(reference);
    const payoutCorrelation = compactCorrelation({
      ...correlationFromRecord(input.metadata),
      transactionId: reference,
    });

    if (existing) {
      this.assertSamePayoutRequest(existing, {
        accountId,
        accountType,
        amount,
        currency,
      });

      await this.persistLedgerEntry(existing.ledgerEntry, existing.ledgerEntry.accountType);
      if (existing.reversalEntry) {
        await this.persistLedgerEntry(existing.reversalEntry, existing.reversalEntry.accountType);
      }
      await this.persistPayout(existing);
      logRuntimeEvent({
        event: 'wallet.payout.replayed',
        correlation: payoutCorrelation,
        metadata: {
          payoutId: existing.id,
          reference,
          accountId,
          accountType,
          amount,
          currency,
          status: existing.status,
        },
      });
      return this.clonePayout(existing);
    }

    const withdrawalInput = {
      accountId,
      accountType,
      direction: 'debit' as const,
      amount,
      currency,
      reference,
      reason: 'withdrawal' as const,
      metadata: {
        ...(input.metadata || {}),
        payoutStatus: 'requested',
      },
    };

    // Authoritative, serialized debit reservation. With a durable store this is a
    // cross-instance atomic check-and-debit (no stale-balance authorization); the
    // legacy path keeps the single-instance in-memory pre-check.
    let ledgerEntry!: WalletLedgerEntry;
    let rejectionBalance: number | undefined;
    if (this.durableStore) {
      const reserved = await this.appendDurable(withdrawalInput);
      if (reserved.applied) {
        ledgerEntry = reserved.entry!;
      } else {
        rejectionBalance = reserved.balanceAfter;
      }
    } else {
      const balance = this.getBalanceRecord(accountId, accountType, currency);
      if (balance.availableBalance < amount) {
        rejectionBalance = balance.availableBalance;
      } else {
        ledgerEntry = this.appendEntry(withdrawalInput, { persist: false });
      }
    }

    if (rejectionBalance !== undefined) {
      logRuntimeEvent({
        level: 'warn',
        event: 'wallet.payout.rejected',
        correlation: payoutCorrelation,
        metadata: {
          accountId,
          accountType,
          amount,
          currency,
          reference,
          reason: 'insufficient_funds',
          availableBalance: rejectionBalance,
        },
      });
      this.auditWalletAction('wallet.payout.rejected', input.actorId || this.actorFromMetadata(input.metadata), 'wallet_payout', reference, {
        accountId,
        accountType,
        amount,
        currency,
        reference,
        reason: 'insufficient_funds',
        availableBalance: rejectionBalance,
      });
      return Object.freeze({
        success: false as const,
        accountId,
        amount,
        currency,
        status: 'rejected' as const,
        reason: 'insufficient_funds' as const,
        availableBalance: rejectionBalance,
        reference,
      });
    }
    const now = new Date().toISOString();
    const payout = Object.freeze({
      id: this.createId('payout'),
      reference,
      accountId,
      accountType,
      amount,
      currency,
      status: 'requested' as const,
      provider: input.provider,
      providerReference: input.providerReference,
      destination: input.destination ? Object.freeze({ ...input.destination }) : undefined,
      requestedAt: now,
      updatedAt: now,
      ledgerEntry,
      metadata: input.metadata ? Object.freeze({ ...input.metadata }) : undefined,
      history: Object.freeze([
        Object.freeze({
          status: 'requested' as const,
          at: now,
          providerReference: input.providerReference,
          metadata: input.metadata ? Object.freeze({ ...input.metadata }) : undefined,
        }),
      ]),
    });

    this.payouts.set(payout.id, payout);
    this.payoutReferenceIndex.set(reference, payout.id);
    await this.persistLedgerEntry(ledgerEntry, ledgerEntry.accountType);
    await this.persistPayout(payout);
    logRuntimeEvent({
      event: 'wallet.payout.requested',
      correlation: payoutCorrelation,
      metadata: {
        payoutId: payout.id,
        accountId,
        accountType,
        amount,
        currency,
        reference,
        provider: input.provider,
        ledgerEntryId: ledgerEntry.id,
        balanceAfter: ledgerEntry.balanceAfter,
      },
    });
    this.auditWalletAction('wallet.payout.requested', input.actorId || this.actorFromMetadata(input.metadata), 'wallet_payout', payout.id, {
      accountId,
      accountType,
      amount,
      currency,
      reference,
      provider: input.provider,
      ledgerEntryId: ledgerEntry.id,
      balanceAfter: ledgerEntry.balanceAfter,
    });

    return this.clonePayout(payout);
  }

  async transitionPayout(input: WalletPayoutTransitionInput): Promise<WalletPayout> {
    this.pilot?.assertNotFrozen('freeze_payouts');
    this.assertLedgerIntegrity();

    const payout = this.findPayout(input);

    if (payout.status === input.status) {
      await this.persistPayout(payout);
      return this.clonePayout(payout);
    }

    this.assertPayoutTransition(payout.status, input.status);
    if (input.status === 'paid' && !(input.providerReference || payout.providerReference)) {
      throw new Error('Paid payout transitions require a provider reference from payout execution');
    }

    const now = new Date().toISOString();
    // A failed/cancelled payout refunds the reserved debit. This MUST flow through
    // the same durable authority as the original debit (deterministic businessKey
    // `${reference}:reversal` + 'refund'), so duplicate failure webhooks replay
    // idempotently and the durable balance — not just the in-memory projection — is
    // credited back. (P0-3)
    const reversalEntry =
      (input.status === 'failed' || input.status === 'cancelled') && !payout.reversalEntry
        ? (await this.appendDurable({
            accountId: payout.accountId,
            accountType: payout.accountType,
            direction: 'credit',
            amount: payout.amount,
            currency: payout.currency,
            reference: `${payout.reference}:reversal`,
            reason: 'refund',
            metadata: {
              payoutReference: payout.reference,
              payoutStatus: input.status,
              failureReason: input.failureReason,
            },
          })).entry!
        : payout.reversalEntry;
    const historyEntry = Object.freeze({
      status: input.status,
      at: now,
      providerReference: input.providerReference,
      failureReason: input.failureReason,
      metadata: input.metadata ? Object.freeze({ ...input.metadata }) : undefined,
    });
    const updated = Object.freeze({
      ...payout,
      status: input.status,
      providerReference: input.providerReference || payout.providerReference,
      reversalEntry,
      updatedAt: now,
      history: Object.freeze([...payout.history, historyEntry]),
    });

    this.payouts.set(updated.id, updated);
    if (reversalEntry && reversalEntry.id !== payout.reversalEntry?.id) {
      await this.persistLedgerEntry(reversalEntry, reversalEntry.accountType);
    }
    await this.persistPayout(updated);
    logRuntimeEvent({
      event: 'wallet.payout.transitioned',
      correlation: compactCorrelation({
        ...correlationFromRecord(input.metadata),
        transactionId: updated.reference,
      }),
      metadata: {
        payoutId: updated.id,
        accountId: updated.accountId,
        accountType: updated.accountType,
        amount: updated.amount,
        currency: updated.currency,
        reference: updated.reference,
        fromStatus: payout.status,
        toStatus: updated.status,
        providerReference: updated.providerReference,
        failureReason: input.failureReason,
        reversalLedgerEntryId: reversalEntry?.id,
      },
    });
    this.auditWalletAction('wallet.payout.transitioned', input.actorId || this.actorFromMetadata(input.metadata), 'wallet_payout', updated.id, {
      accountId: updated.accountId,
      accountType: updated.accountType,
      amount: updated.amount,
      currency: updated.currency,
      reference: updated.reference,
      fromStatus: payout.status,
      toStatus: updated.status,
      providerReference: updated.providerReference,
      failureReason: input.failureReason,
      reversalLedgerEntryId: reversalEntry?.id,
    });

    return this.clonePayout(updated);
  }

  listPayouts(accountId?: string): ReadonlyArray<WalletPayout> {
    const payouts = Array.from(this.payouts.values()).filter((payout) => {
      return !accountId || payout.accountId === accountId;
    });

    return Object.freeze(payouts.map((payout) => this.clonePayout(payout)));
  }

  getPayout(idOrReference: string): WalletPayout | undefined {
    const payout = this.getPayoutByIdOrReference(idOrReference);
    return payout ? this.clonePayout(payout) : undefined;
  }

  async withdraw(
    userId: string,
    amount: number,
    actorId?: string,
    reference?: string,
    accountType: WalletAccountType = 'customer',
  ) {
    const requested = await this.requestPayout({
      accountId: userId || 'anonymous',
      accountType,
      amount,
      actorId,
      reference,
    });

    if (!this.isPayout(requested)) {
      return requested;
    }

    const payout = await this.transitionPayout({
      payoutId: requested.id,
      status: 'processing',
      actorId,
    });

    return Object.freeze({
      success: true,
      userId: payout.accountId,
      amount: payout.amount,
      status: payout.status,
      availableBalance: payout.ledgerEntry.balanceAfter,
      ledgerEntry: payout.ledgerEntry,
      payout,
    });
  }

  getWallet(accountId = 'anonymous', accountType: WalletAccountType = 'customer') {
    this.assertLedgerIntegrity();

    const balance = this.getBalanceRecord(accountId, accountType, 'NGN');

    return Object.freeze({
      accountId: balance.accountId,
      accountType: balance.accountType,
      availableBalance: balance.availableBalance,
      pendingBalance: 0,
      currency: balance.currency,
      ledger: this.getLedger(accountId),
    });
  }

  getLedger(accountId?: string): ReadonlyArray<WalletLedgerEntry> {
    this.assertLedgerIntegrity();

    const entries = accountId
      ? this.ledger.filter((entry) => entry.accountId === accountId)
      : this.ledger;

    return Object.freeze(entries.map((entry) => this.cloneEntry(entry)));
  }

  /**
   * Snapshot of every known wallet balance (read-only). Used by the treasury
   * dashboard to aggregate platform funds and outstanding creator liabilities.
   */
  listBalances(): ReadonlyArray<{
    readonly accountId: string;
    readonly accountType: WalletAccountType;
    readonly currency: string;
    readonly availableBalance: number;
  }> {
    return Object.freeze(
      Array.from(this.balances.values()).map((balance) => ({
        accountId: balance.accountId,
        accountType: balance.accountType,
        currency: balance.currency,
        availableBalance: balance.availableBalance,
      })),
    );
  }

  verifyLedgerIntegrity(): WalletLedgerIntegrityReport {
    const failures = this.findLedgerIntegrityFailures();

    return Object.freeze({
      valid: failures.length === 0,
      checkedAt: new Date().toISOString(),
      entryCount: this.ledger.length,
      lastHash: this.ledger.length > 0 ? this.ledger[this.ledger.length - 1].hash : GENESIS_HASH,
      failures: Object.freeze([...failures]),
    });
  }

  async reconcileLedgerBalances(
    accountId?: string,
    actorId?: string,
  ): Promise<WalletLedgerReconciliationReport> {
    const integrity = this.verifyLedgerIntegrity();
    const replayedBalances = new Map<
      string,
      {
        accountId: string;
        accountType: WalletAccountType;
        currency: string;
        availableBalance: number;
        entryCount: number;
      }
    >();

    this.ledger.forEach((entry) => {
      if (accountId && entry.accountId !== accountId) {
        return;
      }

      const key = this.balanceKey(entry.accountId, entry.currency);
      const current = replayedBalances.get(key) || {
        accountId: entry.accountId,
        accountType: entry.accountType,
        currency: entry.currency,
        availableBalance: 0,
        entryCount: 0,
      };

      replayedBalances.set(key, {
        ...current,
        availableBalance: entry.balanceAfter,
        entryCount: current.entryCount + 1,
      });
    });

    const keys = new Set<string>(replayedBalances.keys());

    Array.from(this.balances.entries()).forEach(([key, balance]) => {
      if (!accountId || balance.accountId === accountId) {
        keys.add(key);
      }
    });

    const durableBalances = await this.getDurableBalanceSnapshots(accountId);
    durableBalances.forEach((balance, key) => {
      keys.add(key);
    });

    const accounts = Array.from(keys)
      .sort()
      .map((key) => {
        const replayed = replayedBalances.get(key);
        const stored = durableBalances.get(key) || this.balances.get(key);
        const storedBalance = stored?.availableBalance ?? 0;
        const replayedBalance = replayed?.availableBalance ?? 0;
        const parsedKey = this.parseBalanceKey(key);

        return Object.freeze({
          accountId: stored?.accountId || replayed?.accountId || parsedKey.accountId,
          accountType: stored?.accountType || replayed?.accountType || 'customer',
          currency: stored?.currency || replayed?.currency || parsedKey.currency,
          storedBalance,
          replayedBalance,
          entryCount: replayed?.entryCount ?? 0,
          matches: storedBalance === replayedBalance,
          updatedAt: stored?.updatedAt,
        });
      });
    const mismatchedAccountCount = accounts.filter((account) => !account.matches).length;
    const durableBalanceMismatches = this.findDurableBalanceMismatches(replayedBalances, durableBalances);

    const report = Object.freeze({
      valid:
        integrity.valid &&
        mismatchedAccountCount === 0 &&
        durableBalanceMismatches.length === 0,
      checkedAt: new Date().toISOString(),
      entryCount: integrity.entryCount,
      lastHash: integrity.lastHash,
      failureCount: integrity.failures.length,
      failures: Object.freeze([...integrity.failures]),
      durableBalanceMismatchCount: durableBalanceMismatches.length,
      durableBalanceMismatches: Object.freeze([...durableBalanceMismatches]),
      hydrationWarningCount: this.hydrationWarnings.length,
      hydrationWarnings: Object.freeze([...this.hydrationWarnings]),
      accountCount: accounts.length,
      mismatchedAccountCount,
      accounts: Object.freeze(accounts),
    });

    this.auditWalletAction('wallet.ledger.reconciled', actorId, 'wallet_ledger_reconciliation', accountId || 'all', {
      accountId,
      valid: report.valid,
      entryCount: report.entryCount,
      accountCount: report.accountCount,
      mismatchedAccountCount: report.mismatchedAccountCount,
      durableBalanceMismatchCount: report.durableBalanceMismatchCount,
      failureCount: report.failureCount,
      hydrationWarningCount: report.hydrationWarningCount,
    });
    await this.emitWalletOutbox('ledger.reconciled', accountId || 'all', {
      accountId,
      valid: report.valid,
      entryCount: report.entryCount,
      accountCount: report.accountCount,
      mismatchedAccountCount: report.mismatchedAccountCount,
      durableBalanceMismatchCount: report.durableBalanceMismatchCount,
      failureCount: report.failureCount,
      hydrationWarningCount: report.hydrationWarningCount,
      checkedAt: report.checkedAt,
    }, `wallet:reconciliation:${accountId || 'all'}:${report.checkedAt}`);

    return report;
  }

  private appendEntry(input: {
    readonly accountId: string;
    readonly accountType: WalletAccountType;
    readonly direction: WalletLedgerDirection;
    readonly amount: number;
    readonly currency: string;
    readonly reference: string;
    readonly reason: WalletLedgerReason;
    readonly metadata?: Record<string, unknown>;
  }, options: { readonly persist?: boolean; readonly overrideBalanceAfter?: number } = {}): WalletLedgerEntry {
    this.assertLedgerIntegrity();
    this.assertPositiveAmount(input.amount);

    const normalizedInput = {
      ...input,
      amount: this.roundMoney(input.amount),
      currency: this.normalizeCurrency(input.currency),
      reference: this.normalizeReference(input.reference),
    };
    const existing = this.findEntryByBusinessKey(normalizedInput);
    if (existing) {
      this.assertSameLedgerEntry(existing, normalizedInput);
      return this.cloneEntry(existing);
    }

    // When a durable balance authority decided the balance, trust its value: the
    // store already enforced sufficiency/non-negativity under a serialized,
    // cross-instance critical section. Otherwise compute from the local cache.
    const balanceAfter = options.overrideBalanceAfter !== undefined
      ? this.roundMoney(options.overrideBalanceAfter)
      : this.roundMoney(
          normalizedInput.direction === 'credit'
            ? this.getBalanceRecord(
                normalizedInput.accountId,
                normalizedInput.accountType,
                normalizedInput.currency,
              ).availableBalance + normalizedInput.amount
            : this.getBalanceRecord(
                normalizedInput.accountId,
                normalizedInput.accountType,
                normalizedInput.currency,
              ).availableBalance - normalizedInput.amount,
        );

    const entry = this.composeLedgerEntry(normalizedInput, balanceAfter);
    this.pushLedgerEntry(entry);
    // appendEntry is the in-memory projection ONLY (always called with persist:false).
    // Durable persistence flows through appendDurable, which writes the ledger inside
    // the balance-mutation transaction — never a fire-and-forget money write (rule #7).

    return this.cloneEntry(entry);
  }

  /**
   * Build a frozen, hash-chained ledger entry against the CURRENT global chain head
   * WITHOUT mutating any state. Pure: callers must {@link pushLedgerEntry} to commit
   * it. Because the durable balance authority inserts the same row inside its
   * transaction, the entry composed here and the row persisted there share one hash.
   */
  private composeLedgerEntry(
    normalizedInput: {
      readonly accountId: string;
      readonly accountType: WalletAccountType;
      readonly direction: WalletLedgerDirection;
      readonly amount: number;
      readonly currency: string;
      readonly reference: string;
      readonly reason: WalletLedgerReason;
      readonly metadata?: Record<string, unknown>;
    },
    balanceAfter: number,
  ): WalletLedgerEntry {
    const rounded = this.roundMoney(balanceAfter);
    if (rounded < 0) {
      throw new Error('Wallet ledger cannot create a negative available balance');
    }

    const sequence = this.ledger.length + 1;
    const previousHash =
      this.ledger.length > 0 ? this.ledger[this.ledger.length - 1].hash : GENESIS_HASH;
    const unsignedEntry = {
      id: this.createId('ledger'),
      sequence,
      accountId: normalizedInput.accountId,
      accountType: normalizedInput.accountType,
      direction: normalizedInput.direction,
      amount: normalizedInput.amount,
      currency: normalizedInput.currency,
      balanceAfter: rounded,
      reference: normalizedInput.reference,
      reason: normalizedInput.reason,
      previousHash,
      createdAt: new Date().toISOString(),
      metadata: normalizedInput.metadata ? Object.freeze({ ...normalizedInput.metadata }) : undefined,
    };
    return Object.freeze({
      ...unsignedEntry,
      hash: this.hashLedgerEntry(unsignedEntry),
    });
  }

  /** Commit a composed entry to the in-memory ledger + balance projection. */
  private pushLedgerEntry(entry: WalletLedgerEntry): void {
    this.ledger.push(entry);
    this.balances.set(this.balanceKey(entry.accountId, entry.currency), {
      accountId: entry.accountId,
      accountType: entry.accountType,
      currency: entry.currency,
      availableBalance: entry.balanceAfter,
      updatedAt: entry.createdAt,
    });
  }

  private getBalanceRecord(
    accountId: string,
    accountType: WalletAccountType,
    currency: string,
  ): WalletBalanceRecord {
    const key = this.balanceKey(accountId, currency);
    const balance = this.balances.get(key);

    if (balance) {
      return balance;
    }

    return {
      accountId,
      accountType,
      currency,
      availableBalance: 0,
      updatedAt: new Date().toISOString(),
    };
  }

  private buildSettlement(
    amount: number,
    purpose?: WalletSettlementPurpose,
  ): WalletSettlementPreview {
    this.assertPositiveAmount(amount);

    const grossAmount = this.roundMoney(amount);
    const category = this.categoryForPurpose(purpose);
    const outcome = this.commissionPolicy.resolve(category, grossAmount);
    const platformFee = this.roundMoney(outcome.platformAmount);
    const creatorAmount = this.roundMoney(grossAmount - platformFee);
    const platformPercentage =
      grossAmount > 0 ? this.roundMoney((platformFee / grossAmount) * 100) : 0;
    const settlement = Object.freeze({
      grossAmount,
      platformFee,
      creatorAmount,
      platformPercentage,
      recipientPercentage: this.roundMoney(100 - platformPercentage),
    });

    // resolve() already enforces the category ceiling for percent policies; here
    // we only guard value conservation (platform + recipient == gross).
    this.assertSettlementConserves(settlement);

    return settlement;
  }

  // Maps a settlement purpose to a commission category. Unknown/undefined →
  // 'other' (40% default), so callers without a purpose are unchanged.
  private categoryForPurpose(purpose?: WalletSettlementPurpose): CommissionCategory {
    switch (purpose) {
      case 'consultation':
        return 'consultation';
      case 'lab_order':
        return 'lab_order';
      case 'healthcare_booking':
        return 'healthcare_booking';
      case 'subscription':
        return 'subscription';
      case 'room_rental':
        return 'room_rental';
      case 'room_access':
        return 'room_access';
      case 'content_license':
        return 'content_license';
      case 'tip':
        return 'tip';
      case 'order':
        return 'order';
      default:
        return 'other';
    }
  }

  private assertStoresCannotReceiveTips(
    purpose: WalletSettlementPurpose | undefined,
    recipientType: WalletAccountType,
  ): void {
    if (purpose === 'tip' && (recipientType === 'store' || recipientType === 'storefront')) {
      throw new Error('Stores cannot receive tips; storefront revenue must come from orders');
    }
  }

  private assertPositiveAmount(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new Error('Amount must be a positive number');
    }
  }

  // The split percentage is now category-driven (CommissionPolicyService), but
  // value must still be conserved: platform + recipient always equals gross.
  private assertSettlementConserves(settlement: WalletSettlementPreview): void {
    if (
      this.roundMoney(settlement.platformFee + settlement.creatorAmount) !==
      settlement.grossAmount
    ) {
      throw new Error('Wallet settlement must balance to the gross amount');
    }
  }

  private assertSameSettlement(
    existing: WalletSettlementResult,
    input: WalletSettlementInput,
    settlement: WalletSettlementPreview,
    currency: string,
  ): void {
    if (
      existing.grossAmount !== settlement.grossAmount ||
      existing.platformFee !== settlement.platformFee ||
      existing.creatorAmount !== settlement.creatorAmount ||
      existing.currency !== currency ||
      existing.recipientEntry.accountId !== input.recipientId ||
      existing.recipientEntry.accountType !== input.recipientType
    ) {
      throw new Error('Wallet settlement reference already exists with different details');
    }
  }

  private assertSamePayoutRequest(
    existing: WalletPayout,
    input: {
      readonly accountId: string;
      readonly accountType: WalletAccountType;
      readonly amount: number;
      readonly currency: string;
    },
  ): void {
    if (
      existing.accountId !== input.accountId ||
      existing.accountType !== input.accountType ||
      existing.amount !== input.amount ||
      existing.currency !== input.currency
    ) {
      throw new Error('Wallet payout reference already exists with different details');
    }
  }

  private findEntryByBusinessKey(input: {
    readonly accountId: string;
    readonly accountType: WalletAccountType;
    readonly direction: WalletLedgerDirection;
    readonly amount: number;
    readonly currency: string;
    readonly reference: string;
    readonly reason: WalletLedgerReason;
  }): WalletLedgerEntry | undefined {
    const businessKey = this.walletLedgerBusinessKey(input);
    return this.ledger.find((entry) => this.walletLedgerBusinessKey(entry) === businessKey);
  }

  private assertSameLedgerEntry(
    existing: WalletLedgerEntry,
    input: {
      readonly amount: number;
      readonly currency: string;
      readonly reference: string;
      readonly reason: WalletLedgerReason;
    },
  ): void {
    if (
      existing.amount !== input.amount ||
      existing.currency !== input.currency ||
      existing.reference !== input.reference ||
      existing.reason !== input.reason
    ) {
      throw new Error('Wallet ledger mutation already exists with different details');
    }
  }

  private walletReversalResultFromEntry(
    entry: WalletLedgerEntry,
    requestedAmount: number,
  ): WalletReversalResult {
    const metadataRequestedAmount = this.numberFromPrisma(entry.metadata?.requestedAmount);
    const effectiveRequestedAmount = metadataRequestedAmount > 0
      ? metadataRequestedAmount
      : requestedAmount;
    if (entry.amount > effectiveRequestedAmount) {
      throw new Error('Wallet reversal reference already exists with different details');
    }

    return Object.freeze({
      reference: entry.reference,
      accountId: entry.accountId,
      accountType: entry.accountType,
      currency: entry.currency,
      requestedAmount: effectiveRequestedAmount,
      reversedAmount: entry.amount,
      shortfallAmount: this.roundMoney(effectiveRequestedAmount - entry.amount),
      entry: this.cloneEntry(entry),
    });
  }

  private assertPayoutTransition(
    currentStatus: WalletPayoutStatus,
    nextStatus: WalletPayoutStatus,
  ): void {
    const allowed: Record<WalletPayoutStatus, WalletPayoutStatus[]> = {
      requested: ['approved', 'processing', 'failed', 'cancelled'],
      approved: ['processing', 'failed', 'cancelled'],
      processing: ['paid', 'failed', 'cancelled'],
      paid: [],
      failed: [],
      cancelled: [],
    };

    if (allowed[currentStatus].indexOf(nextStatus) < 0) {
      throw new Error(`Cannot transition payout from ${currentStatus} to ${nextStatus}`);
    }
  }

  private assertLedgerIntegrity(): void {
    const failures = this.findLedgerIntegrityFailures();

    if (failures.length > 0) {
      throw new Error(`Wallet ledger integrity check failed: ${failures[0]}`);
    }
  }

  private findLedgerIntegrityFailures(): string[] {
    const failures: string[] = [];
    const replayedBalances = new Map<string, number>();
    let previousHash = GENESIS_HASH;

    this.ledger.forEach((entry, index) => {
      const expectedSequence = index + 1;

      if (entry.sequence !== expectedSequence) {
        failures.push(`entry ${entry.id} has sequence ${entry.sequence}, expected ${expectedSequence}`);
      }

      if (entry.previousHash !== previousHash) {
        failures.push(`entry ${entry.id} previous hash does not match ledger chain`);
      }

      const expectedHash = this.hashLedgerEntry({
        id: entry.id,
        sequence: entry.sequence,
        accountId: entry.accountId,
        accountType: entry.accountType,
        direction: entry.direction,
        amount: entry.amount,
        currency: entry.currency,
        balanceAfter: entry.balanceAfter,
        reference: entry.reference,
        reason: entry.reason,
        previousHash: entry.previousHash,
        createdAt: entry.createdAt,
        metadata: entry.metadata,
      });

      if (entry.hash !== expectedHash) {
        failures.push(`entry ${entry.id} hash does not match its payload`);
      }

      const balanceKey = this.balanceKey(entry.accountId, entry.currency);
      const priorBalance = replayedBalances.get(balanceKey) || 0;
      const expectedBalance = this.roundMoney(
        entry.direction === 'credit' ? priorBalance + entry.amount : priorBalance - entry.amount,
      );

      // Under a durable cross-instance authority each process holds only the
      // entries it wrote, so per-entry balanceAfter reflects the GLOBAL durable
      // balance rather than this process's partial replay. Balance integrity is
      // then owned by the durable store + reconcileLedgerBalances; here we keep
      // only the tamper-evident hash-chain/sequence checks above.
      if (!this.durableAuthoritative) {
        if (expectedBalance < 0) {
          failures.push(`entry ${entry.id} replays to a negative balance`);
        }

        if (entry.balanceAfter !== expectedBalance) {
          failures.push(
            `entry ${entry.id} balanceAfter ${entry.balanceAfter} does not match replayed ${expectedBalance}`,
          );
        }
      }

      replayedBalances.set(balanceKey, expectedBalance);
      previousHash = entry.hash;
    });

    return failures;
  }

  private findPayout(input: WalletPayoutTransitionInput): WalletPayout {
    const payout =
      (input.payoutId ? this.payouts.get(input.payoutId) : undefined) ||
      (input.reference ? this.getPayoutByReference(input.reference) : undefined);

    if (!payout) {
      throw new Error('Wallet payout was not found');
    }

    return payout;
  }

  private getPayoutByReference(reference: string): WalletPayout | undefined {
    const payoutId = this.payoutReferenceIndex.get(this.normalizeReference(reference));
    return payoutId ? this.payouts.get(payoutId) : undefined;
  }

  private getPayoutByIdOrReference(idOrReference: string): WalletPayout | undefined {
    return this.payouts.get(idOrReference) || this.getPayoutByReference(idOrReference);
  }

  private async hydrateFromPrisma(): Promise<WalletDurableHydrationReport> {
    const hydratedAt = new Date().toISOString();
    const warnings: string[] = [];
    const prisma = this.prisma as any;
    const walletDelegate = this.prismaDelegate(prisma, 'wallet');
    const ledgerDelegate = this.prismaDelegate(prisma, 'ledgerEntry');
    const payoutDelegate = this.prismaDelegate(prisma, 'payout');

    if (!walletDelegate && !ledgerDelegate && !payoutDelegate) {
      this.hydrationWarnings = [];
      return Object.freeze({
        hydrated: false,
        hydratedAt,
        walletCount: 0,
        ledgerEntryCount: 0,
        payoutCount: 0,
        warningCount: 0,
        warnings: Object.freeze([]),
      });
    }

    const walletRows = await this.findManySafely(walletDelegate, {
      orderBy: { createdAt: 'asc' },
    }, warnings, 'wallet');
    const ledgerRows = await this.findManySafely(ledgerDelegate, {
      include: {
        wallet: {
          select: {
            userId: true,
            accountType: true,
            currency: true,
            availableBalance: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    }, warnings, 'ledgerEntry');
    const payoutRows = await this.findManySafely(payoutDelegate, {
      include: {
        wallet: {
          select: {
            userId: true,
            accountType: true,
            currency: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    }, warnings, 'payout');

    this.resetDurableState();
    this.hydrateWalletRows(walletRows, warnings);
    ledgerRows.forEach((row, index) => {
      const entry = this.ledgerEntryFromPrisma(row, index, warnings);
      if (entry) {
        this.rememberHydratedLedgerEntry(entry);
      }
    });
    this.rebuildDerivedIndexesFromLedger();
    this.hydratePayoutRows(payoutRows, warnings);
    this.hydrationWarnings = warnings;

    const report = Object.freeze({
      hydrated: true,
      hydratedAt,
      walletCount: walletRows.length,
      ledgerEntryCount: this.ledger.length,
      payoutCount: this.payouts.size,
      warningCount: warnings.length,
      warnings: Object.freeze([...warnings]),
    });

    this.auditWalletAction('wallet.hydration.completed', undefined, 'wallet_hydration', 'startup', {
      walletCount: report.walletCount,
      ledgerEntryCount: report.ledgerEntryCount,
      payoutCount: report.payoutCount,
      warningCount: report.warningCount,
    });

    return report;
  }

  private prismaDelegate(prisma: any, name: string): any | undefined {
    try {
      const delegate = prisma?.[name];
      return delegate && typeof delegate === 'object' ? delegate : undefined;
    } catch {
      return undefined;
    }
  }

  private async findManySafely(
    delegate: any,
    args: Record<string, unknown>,
    warnings: string[],
    label: string,
  ): Promise<any[]> {
    if (!delegate || typeof delegate.findMany !== 'function') {
      return [];
    }

    try {
      const rows = await delegate.findMany(args);
      return Array.isArray(rows) ? rows : [];
    } catch (error) {
      warnings.push(`${label} hydration failed: ${error instanceof Error ? error.message : String(error)}`);
      return [];
    }
  }

  private resetDurableState(): void {
    this.ledger.splice(0, this.ledger.length);
    this.balances.clear();
    this.durableBalances.clear();
    this.settlements.clear();
    this.payouts.clear();
    this.payoutReferenceIndex.clear();
    this.platformFeeEntriesByReference.clear();
    this.reversalResults.clear();
  }

  private hydrateWalletRows(rows: any[], warnings: string[]): void {
    rows.forEach((row) => {
      const accountId = this.optionalString(row?.userId);
      if (!accountId) {
        warnings.push(`wallet row ${this.optionalString(row?.id) || 'unknown'} is missing userId`);
        return;
      }

      const currency = this.normalizeCurrency(this.optionalString(row?.currency));
      const balance: WalletBalanceRecord = {
        accountId,
        accountType: this.walletAccountTypeFromValue(row?.accountType),
        currency,
        availableBalance: this.numberFromPrisma(row?.availableBalance),
        updatedAt: this.isoFromPrisma(row?.updatedAt || row?.createdAt),
      };
      const key = this.balanceKey(accountId, currency);
      this.balances.set(key, balance);
      this.durableBalances.set(key, balance);
    });
  }

  private ledgerEntryFromPrisma(
    row: any,
    index: number,
    warnings: string[],
  ): WalletLedgerEntry | undefined {
    const metadata = this.recordFromJson(row?.metadata) || {};
    const durablePayload = this.recordFromJson((metadata as any).durableWalletLedger);
    if (durablePayload) {
      return this.ledgerEntryFromRecord(durablePayload, warnings, this.optionalString(row?.id) || `row-${index}`);
    }

    const wallet = row?.wallet && typeof row.wallet === 'object' ? row.wallet : {};
    const accountId =
      this.optionalString(wallet.userId) ||
      this.optionalString((metadata as any).accountId) ||
      this.optionalString(row?.userId);
    if (!accountId) {
      warnings.push(`ledger row ${this.optionalString(row?.id) || `row-${index}`} is missing wallet userId`);
      return undefined;
    }

    const reference =
      this.optionalString((metadata as any).originalReference) ||
      this.originalReferenceFromDurableReference(
        this.optionalString(row?.reference) || '',
        this.optionalString(row?.idempotencyKey),
      );
    if (!reference) {
      warnings.push(`ledger row ${this.optionalString(row?.id) || `row-${index}`} is missing reference`);
      return undefined;
    }

    const unsignedEntry = {
      id:
        this.optionalString((metadata as any).sourceLedgerId) ||
        this.optionalString(row?.idempotencyKey) ||
        this.optionalString(row?.id) ||
        this.createId('ledger_hydrated'),
      sequence: this.positiveInteger((metadata as any).sourceSequence, index + 1),
      accountId,
      accountType: this.walletAccountTypeFromValue((metadata as any).accountType || wallet.accountType),
      direction: this.ledgerDirectionFromValue(row?.direction),
      amount: this.numberFromPrisma(row?.amount),
      currency: this.normalizeCurrency(this.optionalString(row?.currency || wallet.currency)),
      balanceAfter: this.numberFromPrisma(row?.runningBalance),
      reference,
      reason: this.ledgerReasonFromPrisma(row?.entryType),
      previousHash: this.optionalString(row?.previousHash) || GENESIS_HASH,
      createdAt:
        this.optionalString((metadata as any).sourceCreatedAt) ||
        this.isoFromPrisma(row?.createdAt),
      metadata: this.originalLedgerMetadata(metadata),
    };

    return Object.freeze({
      ...unsignedEntry,
      hash: this.optionalString(row?.entryHash) || this.hashLedgerEntry(unsignedEntry),
    });
  }

  private ledgerEntryFromRecord(
    record: Readonly<Record<string, unknown>>,
    warnings: string[],
    label: string,
  ): WalletLedgerEntry | undefined {
    const id = this.optionalString(record.id);
    const accountId = this.optionalString(record.accountId);
    const reference = this.optionalString(record.reference);
    const previousHash = this.optionalString(record.previousHash);
    const hash = this.optionalString(record.hash);
    const createdAt = this.optionalString(record.createdAt);

    if (!id || !accountId || !reference || !previousHash || !hash || !createdAt) {
      warnings.push(`ledger row ${label} has an incomplete durable wallet payload`);
      return undefined;
    }

    return Object.freeze({
      id,
      sequence: this.positiveInteger(record.sequence, this.ledger.length + 1),
      accountId,
      accountType: this.walletAccountTypeFromValue(record.accountType),
      direction: this.ledgerDirectionFromValue(record.direction),
      amount: this.numberFromPrisma(record.amount),
      currency: this.normalizeCurrency(this.optionalString(record.currency)),
      balanceAfter: this.numberFromPrisma(record.balanceAfter),
      reference,
      reason: this.ledgerReasonFromValue(record.reason),
      previousHash,
      hash,
      createdAt,
      metadata: this.recordFromJson(record.metadata),
    });
  }

  private rememberHydratedLedgerEntry(entry: WalletLedgerEntry): void {
    if (this.findEntryByBusinessKey(entry)) {
      return;
    }

    this.ledger.push(entry);
    this.balances.set(this.balanceKey(entry.accountId, entry.currency), {
      accountId: entry.accountId,
      accountType: entry.accountType,
      currency: entry.currency,
      availableBalance: entry.balanceAfter,
      updatedAt: entry.createdAt,
    });
  }

  private rebuildDerivedIndexesFromLedger(): void {
    const settlementEntries = new Map<string, WalletLedgerEntry[]>();

    this.ledger.forEach((entry) => {
      if (
        entry.reason === 'adjustment' &&
        entry.accountType === 'platform' &&
        (entry.metadata as any)?.protectedRevenueType === 'escrow_fee'
      ) {
        this.platformFeeEntriesByReference.set(entry.reference, entry);
      }

      if (entry.reason === 'payment_split') {
        settlementEntries.set(entry.reference, [
          ...(settlementEntries.get(entry.reference) || []),
          entry,
        ]);
      }
    });

    settlementEntries.forEach((entries, reference) => {
      const platformEntry = entries.find((entry) => entry.accountType === 'platform');
      const recipientEntry = entries.find((entry) => entry.accountType !== 'platform');
      if (!platformEntry || !recipientEntry) {
        return;
      }

      const grossAmount =
        this.numberFromPrisma((platformEntry.metadata as any)?.grossAmount) ||
        this.roundMoney(platformEntry.amount + recipientEntry.amount);
      // Derive the percentage from the persisted amounts so a re-priced
      // settlement hydrates with its real split, not a hardcoded 40/60.
      const platformPercentage =
        grossAmount > 0 ? this.roundMoney((platformEntry.amount / grossAmount) * 100) : 0;
      const settlement = Object.freeze({
        grossAmount,
        platformFee: platformEntry.amount,
        creatorAmount: recipientEntry.amount,
        platformPercentage,
        recipientPercentage: this.roundMoney(100 - platformPercentage),
        reference,
        currency: platformEntry.currency,
        platformEntry,
        recipientEntry,
      });
      this.settlements.set(reference, settlement);
    });
  }

  private hydratePayoutRows(rows: any[], warnings: string[]): void {
    rows.forEach((row) => {
      const metadata = this.recordFromJson(row?.metadata) || {};
      const reference = this.optionalString(row?.reference);
      if (!reference) {
        warnings.push(`payout row ${this.optionalString(row?.id) || 'unknown'} is missing reference`);
        return;
      }

      const ledgerEntry = this.ledger.find(
        (entry) => entry.reference === reference && entry.reason === 'withdrawal',
      );
      if (!ledgerEntry) {
        warnings.push(`payout ${reference} is missing its withdrawal ledger entry`);
        return;
      }

      const status =
        this.walletPayoutStatusFromValue((metadata as any).walletPayoutStatus) ||
        this.walletPayoutStatusFromPaymentStatus(row?.status);
      const updatedAt = this.isoFromPrisma(row?.updatedAt || row?.createdAt);
      const providerReference = this.optionalString((metadata as any).providerReference);
      const payout: WalletPayout = Object.freeze({
        id: this.optionalString((metadata as any).walletPayoutId) || this.optionalString(row?.id) || this.createId('payout_hydrated'),
        reference,
        accountId: this.optionalString(row?.userId) || ledgerEntry.accountId,
        accountType: this.walletAccountTypeFromValue((metadata as any).accountType || row?.wallet?.accountType || ledgerEntry.accountType),
        amount: this.numberFromPrisma(row?.amount),
        currency: this.normalizeCurrency(this.optionalString(row?.currency)),
        status,
        provider: this.optionalString(row?.provider),
        providerReference,
        destination: this.recordFromJson((metadata as any).destination),
        requestedAt: this.isoFromPrisma(row?.createdAt),
        updatedAt,
        ledgerEntry,
        reversalEntry: this.ledger.find(
          (entry) => entry.reference === `${reference}:reversal` && entry.reason === 'refund',
        ),
        metadata: this.originalPayoutMetadata(metadata),
        history: this.payoutHistoryFromMetadata((metadata as any).history, status, updatedAt, providerReference),
      });

      this.payouts.set(payout.id, payout);
      this.payoutReferenceIndex.set(reference, payout.id);
    });
  }

  private async getDurableBalanceSnapshots(
    accountId?: string,
  ): Promise<Map<string, WalletBalanceRecord>> {
    const snapshots = new Map<string, WalletBalanceRecord>(this.durableBalances);
    const walletDelegate = this.prismaDelegate(this.prisma as any, 'wallet');

    if (!walletDelegate || typeof walletDelegate.findMany !== 'function') {
      return this.filterBalanceSnapshots(snapshots, accountId);
    }

    try {
      const rows = await walletDelegate.findMany({
        orderBy: { updatedAt: 'asc' },
      });
      if (Array.isArray(rows)) {
        this.rememberDurableWalletRows(rows);
      }
    } catch {
      return this.filterBalanceSnapshots(snapshots, accountId);
    }

    return this.filterBalanceSnapshots(this.durableBalances, accountId);
  }

  private rememberDurableWalletRows(rows: any[]): void {
    rows.forEach((row) => {
      const accountId = this.optionalString(row?.userId);
      if (!accountId) {
        return;
      }

      const currency = this.normalizeCurrency(this.optionalString(row?.currency));
      this.durableBalances.set(this.balanceKey(accountId, currency), {
        accountId,
        accountType: this.walletAccountTypeFromValue(row?.accountType),
        currency,
        availableBalance: this.numberFromPrisma(row?.availableBalance),
        updatedAt: this.isoFromPrisma(row?.updatedAt || row?.createdAt),
      });
    });
  }

  private filterBalanceSnapshots(
    source: Map<string, WalletBalanceRecord>,
    accountId?: string,
  ): Map<string, WalletBalanceRecord> {
    const filtered = new Map<string, WalletBalanceRecord>();
    source.forEach((balance, key) => {
      if (!accountId || balance.accountId === accountId) {
        filtered.set(key, balance);
      }
    });
    return filtered;
  }

  private findDurableBalanceMismatches(
    replayedBalances: Map<
      string,
      {
        accountId: string;
        accountType: WalletAccountType;
        currency: string;
        availableBalance: number;
        entryCount: number;
      }
    >,
    durableBalances: Map<string, WalletBalanceRecord>,
  ): string[] {
    const failures: string[] = [];

    durableBalances.forEach((stored, key) => {
      const replayed = replayedBalances.get(key);
      const replayedBalance = replayed?.availableBalance ?? 0;

      if (stored.availableBalance !== replayedBalance) {
        failures.push(
          `wallet ${stored.accountId} ${stored.currency} stored balance ${stored.availableBalance} does not match replayed ${replayedBalance}`,
        );
      }
    });

    return failures;
  }

  private async findPersistedLedgerEntryByBusinessKey(
    businessKey: string,
  ): Promise<any | undefined> {
    const ledgerDelegate = this.prismaDelegate(this.prisma as any, 'ledgerEntry');
    if (!ledgerDelegate || typeof ledgerDelegate.findUnique !== 'function') {
      return undefined;
    }

    return ledgerDelegate.findUnique({
      where: { businessKey },
      include: {
        wallet: {
          select: {
            userId: true,
            accountType: true,
            currency: true,
            availableBalance: true,
            updatedAt: true,
            createdAt: true,
          },
        },
      },
    });
  }

  private assertPersistedLedgerEntryMatches(entry: WalletLedgerEntry, row: any): void {
    const metadata = this.recordFromJson(row?.metadata) || {};
    const durablePayload = this.recordFromJson((metadata as any).durableWalletLedger);
    const persistedHash = this.optionalString(row?.entryHash) || this.optionalString(durablePayload?.hash);
    const persistedReference =
      this.optionalString((metadata as any).originalReference) ||
      this.originalReferenceFromDurableReference(
        this.optionalString(row?.reference) || '',
        this.optionalString(row?.idempotencyKey),
      );

    if (
      persistedHash !== entry.hash ||
      this.numberFromPrisma(row?.amount) !== entry.amount ||
      this.normalizeCurrency(this.optionalString(row?.currency)) !== entry.currency ||
      persistedReference !== entry.reference
    ) {
      throw new Error('Wallet durable ledger business key already exists with different lineage');
    }
  }

  private async persistLedgerEntry(
    entry: WalletLedgerEntry,
    accountType: WalletAccountType,
  ): Promise<void> {
    if (!this.prisma) {
      return;
    }

    // SINGLE AUTHORITY (P0-1): when a durable balance authority is configured, the
    // balance mutation, the WalletBalanceMutation marker, and THIS ledger row were
    // all written in one transaction by the store (via appendDurable). Re-persisting
    // here would be a second writer of Wallet.availableBalance — exactly the split
    // the audit flagged. So in durable mode persistLedgerEntry is projection-only:
    // it refreshes the balance cache and never writes balance or ledger again.
    if (this.durableAuthoritative) {
      const businessKey = this.walletLedgerBusinessKey(entry);
      const persisted = await this.findPersistedLedgerEntryByBusinessKey(businessKey);
      if (persisted) {
        this.assertPersistedLedgerEntryMatches(entry, persisted);
        this.rememberDurableWalletRows(persisted.wallet ? [persisted.wallet] : []);
      }
      return;
    }

    const businessKey = this.walletLedgerBusinessKey(entry);
    const persisted = await this.findPersistedLedgerEntryByBusinessKey(businessKey);
    if (persisted) {
      this.assertPersistedLedgerEntryMatches(entry, persisted);
      this.rememberDurableWalletRows(persisted.wallet ? [persisted.wallet] : []);
      return;
    }

    const user =
      entry.accountType === 'platform' && entry.accountId === PLATFORM_ACCOUNT_ID
        ? await this.ensurePlatformLedgerUser()
        : await this.prisma.user.findUnique({
            where: { id: entry.accountId },
            select: { id: true },
          });
    if (!user) {
      return;
    }

    const durableReference = `${entry.reference}:${entry.id}`;
    const metadata = this.jsonObject({
      ...(entry.metadata || {}),
      sourceLedgerId: entry.id,
      sourceSequence: entry.sequence,
      sourceCreatedAt: entry.createdAt,
      originalReference: entry.reference,
      accountType,
      walletLedgerBusinessKey: businessKey,
      durableWalletLedger: this.ledgerEntryPayload(entry),
    });

    const write = async (client: any) => {
      const wallet = await client.wallet.upsert({
        where: {
          userId_accountType_currency: {
            userId: user.id,
            accountType,
            currency: entry.currency,
          },
        },
        update: {
          availableBalance: entry.balanceAfter,
          lastEntryHash: entry.hash,
        },
        create: {
          userId: user.id,
          accountType,
          currency: entry.currency,
          availableBalance: entry.balanceAfter,
          lastEntryHash: entry.hash,
        },
      });

      await client.ledgerEntry.upsert({
        where: { businessKey },
        update: {
          walletId: wallet.id,
          businessKey,
        },
        create: {
          walletId: wallet.id,
          reference: durableReference,
          idempotencyKey: entry.id,
          businessKey,
          entryType: this.toPrismaLedgerEntryType(entry) as any,
          direction: entry.direction as any,
          amount: entry.amount,
          currency: entry.currency,
          runningBalance: entry.balanceAfter,
          metadata,
          previousHash: entry.previousHash,
          entryHash: entry.hash,
        },
      });

      await this.emitWalletOutbox('ledger_entry.persisted', entry.id, {
        walletId: wallet.id,
        businessKey,
        accountId: entry.accountId,
        accountType,
        direction: entry.direction,
        amount: entry.amount,
        currency: entry.currency,
        reference: entry.reference,
        reason: entry.reason,
        balanceAfter: entry.balanceAfter,
        previousHash: entry.previousHash,
        entryHash: entry.hash,
      }, `wallet:ledger:${businessKey}:${entry.id}`, client);

      return wallet;
    };

    const wallet = typeof (this.prisma as any).$transaction === 'function'
      ? await (this.prisma as any).$transaction((tx: any) => write(tx))
      : await write(this.prisma);
    this.rememberDurableWalletRows([wallet]);
  }

  private async persistPayout(payout: WalletPayout): Promise<void> {
    if (!this.prisma) {
      return;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payout.accountId },
      select: { id: true },
    });
    if (!user) {
      return;
    }

    const wallet = await this.prisma.wallet.findUnique({
      where: {
        userId_accountType_currency: {
          userId: user.id,
          accountType: payout.accountType,
          currency: payout.currency,
        },
      },
      select: { id: true },
    });

    const metadata = this.jsonObject({
      ...(payout.metadata || {}),
      walletPayoutId: payout.id,
      walletPayoutStatus: payout.status,
      accountType: payout.accountType,
      providerReference: payout.providerReference,
      destination: payout.destination,
      history: payout.history,
    });
    const write = async (client: any) => {
      await client.payout.upsert({
        where: { reference: payout.reference },
        update: {
          walletId: wallet?.id,
          amount: payout.amount,
          currency: payout.currency,
          provider: this.toPrismaPaymentProvider(payout.provider) as any,
          status: this.toPrismaPaymentStatus(payout.status) as any,
          metadata,
        },
        create: {
          userId: user.id,
          walletId: wallet?.id,
          amount: payout.amount,
          currency: payout.currency,
          provider: this.toPrismaPaymentProvider(payout.provider) as any,
          reference: payout.reference,
          status: this.toPrismaPaymentStatus(payout.status) as any,
          metadata,
        },
      });
      await this.emitWalletOutbox('payout.persisted', payout.id, {
        accountId: payout.accountId,
        accountType: payout.accountType,
        amount: payout.amount,
        currency: payout.currency,
        reference: payout.reference,
        status: payout.status,
        provider: payout.provider,
        providerReference: payout.providerReference,
        ledgerEntryId: payout.ledgerEntry.id,
        reversalEntryId: payout.reversalEntry?.id,
      }, `wallet:payout:${payout.reference}:${payout.status}`, client);
    };

    if (typeof (this.prisma as any).$transaction === 'function') {
      await (this.prisma as any).$transaction((tx: any) => write(tx));
      return;
    }

    await write(this.prisma);
  }

  private async ensurePlatformLedgerUser(): Promise<{ id: string } | undefined> {
    if (!this.prisma) {
      return undefined;
    }

    const id = PLATFORM_ACCOUNT_ID;
    return this.prisma.user.upsert({
      where: { id },
      update: {},
      create: {
        id,
        email: 'platform-ledger@lifenest.local',
        fullName: 'LifeNest Platform Ledger',
        displayName: 'Platform Ledger',
        passwordHash: 'system-account',
        role: 'admin' as any,
        isVerified: true,
        onboardingCompleted: true,
      },
      select: { id: true },
    });
  }

  private toPrismaLedgerEntryType(entry: WalletLedgerEntry): string {
    if (entry.reason === 'payment_split') {
      return entry.accountType === 'platform' ? 'platform_commission' : 'creator_settlement';
    }

    if (entry.reason === 'withdrawal') {
      return 'withdrawal';
    }

    if (entry.reason === 'manual_credit') {
      return 'manual_credit';
    }

    if (entry.reason === 'refund') {
      return 'refund';
    }

    return 'adjustment';
  }

  private toPrismaPaymentProvider(provider?: string): string {
    return provider === 'korapay' ? 'korapay' : 'paystack';
  }

  private toPrismaPaymentStatus(status: WalletPayoutStatus): string {
    switch (status) {
      case 'approved':
      case 'processing':
        return 'processing';
      case 'paid':
        return 'completed';
      case 'failed':
        return 'failed';
      case 'cancelled':
        return 'reversed';
      case 'requested':
      default:
        return 'pending';
    }
  }

  private walletPayoutStatusFromPaymentStatus(status: unknown): WalletPayoutStatus {
    switch (status) {
      case 'processing':
        return 'processing';
      case 'completed':
        return 'paid';
      case 'failed':
        return 'failed';
      case 'reversed':
        return 'cancelled';
      case 'pending':
      default:
        return 'requested';
    }
  }

  private walletPayoutStatusFromValue(status: unknown): WalletPayoutStatus | undefined {
    const statuses: WalletPayoutStatus[] = [
      'requested',
      'approved',
      'processing',
      'paid',
      'failed',
      'cancelled',
    ];
    return statuses.includes(status as WalletPayoutStatus)
      ? (status as WalletPayoutStatus)
      : undefined;
  }

  private ledgerReasonFromPrisma(entryType: unknown): WalletLedgerReason {
    switch (entryType) {
      case 'platform_commission':
      case 'creator_settlement':
      case 'tip':
      case 'subscription':
      case 'room_rental':
      case 'storefront_subscription':
      case 'consultation_payment':
      case 'order_payment':
        return 'payment_split';
      case 'withdrawal':
      case 'payout':
        return 'withdrawal';
      case 'manual_credit':
      case 'wallet_topup':
        return 'manual_credit';
      case 'refund':
        return 'refund';
      case 'adjustment':
      default:
        return 'adjustment';
    }
  }

  private ledgerReasonFromValue(reason: unknown): WalletLedgerReason {
    const reasons: WalletLedgerReason[] = [
      'payment_split',
      'manual_credit',
      'withdrawal',
      'refund',
      'adjustment',
    ];
    return reasons.includes(reason as WalletLedgerReason)
      ? (reason as WalletLedgerReason)
      : 'adjustment';
  }

  private ledgerDirectionFromValue(direction: unknown): WalletLedgerDirection {
    return direction === 'debit' ? 'debit' : 'credit';
  }

  private walletAccountTypeFromValue(accountType: unknown): WalletAccountType {
    const accountTypes: WalletAccountType[] = [
      'customer',
      'creator',
      'professional',
      'store',
      'storefront',
      'platform',
    ];
    return accountTypes.includes(accountType as WalletAccountType)
      ? (accountType as WalletAccountType)
      : 'customer';
  }

  private payoutHistoryFromMetadata(
    value: unknown,
    status: WalletPayoutStatus,
    updatedAt: string,
    providerReference?: string,
  ): ReadonlyArray<WalletPayoutHistoryEntry> {
    if (Array.isArray(value)) {
      const history = value.flatMap((entry) => {
        if (!entry || typeof entry !== 'object') {
          return [];
        }
        const historyStatus = this.walletPayoutStatusFromValue((entry as any).status);
        if (!historyStatus) {
          return [];
        }
        return [
          Object.freeze({
            status: historyStatus,
            at: this.optionalString((entry as any).at) || updatedAt,
            providerReference: this.optionalString((entry as any).providerReference),
            failureReason: this.optionalString((entry as any).failureReason),
            metadata: this.recordFromJson((entry as any).metadata),
          }),
        ];
      });

      if (history.length > 0) {
        return Object.freeze(history);
      }
    }

    return Object.freeze([
      Object.freeze({
        status,
        at: updatedAt,
        providerReference,
      }),
    ]);
  }

  private originalLedgerMetadata(
    metadata: Readonly<Record<string, unknown>>,
  ): Readonly<Record<string, unknown>> | undefined {
    const clone = { ...metadata };
    delete clone.durableWalletLedger;
    delete clone.sourceLedgerId;
    delete clone.sourceSequence;
    delete clone.sourceCreatedAt;
    delete clone.originalReference;
    delete clone.accountType;
    delete clone.walletLedgerBusinessKey;
    return Object.keys(clone).length > 0 ? Object.freeze(clone) : undefined;
  }

  private originalPayoutMetadata(
    metadata: Readonly<Record<string, unknown>>,
  ): Readonly<Record<string, unknown>> | undefined {
    const clone = { ...metadata };
    delete clone.walletPayoutId;
    delete clone.walletPayoutStatus;
    delete clone.accountType;
    delete clone.providerReference;
    delete clone.destination;
    delete clone.history;
    return Object.keys(clone).length > 0 ? Object.freeze(clone) : undefined;
  }

  private ledgerEntryPayload(entry: WalletLedgerEntry): Record<string, unknown> {
    return {
      id: entry.id,
      sequence: entry.sequence,
      accountId: entry.accountId,
      accountType: entry.accountType,
      direction: entry.direction,
      amount: entry.amount,
      currency: entry.currency,
      balanceAfter: entry.balanceAfter,
      reference: entry.reference,
      reason: entry.reason,
      previousHash: entry.previousHash,
      hash: entry.hash,
      createdAt: entry.createdAt,
      metadata: entry.metadata ? JSON.parse(JSON.stringify(entry.metadata)) : undefined,
    };
  }

  private jsonObject(value: Record<string, unknown>): Record<string, unknown> {
    return JSON.parse(JSON.stringify(value));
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
      const parsed = new Date(value);
      return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
    }

    return new Date().toISOString();
  }

  private recordFromJson(value: unknown): Readonly<Record<string, unknown>> | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return undefined;
    }

    return Object.freeze(JSON.parse(JSON.stringify(value)));
  }

  private optionalString(value: unknown): string | undefined {
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  }

  private metadataString(value: unknown): string | undefined {
    return this.optionalString(value);
  }

  private positiveInteger(value: unknown, fallback: number): number {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }

  private originalReferenceFromDurableReference(
    reference: string,
    idempotencyKey?: string,
  ): string {
    if (idempotencyKey && reference.endsWith(`:${idempotencyKey}`)) {
      return reference.slice(0, -(idempotencyKey.length + 1));
    }

    return reference;
  }

  private walletLedgerBusinessKey(input: {
    readonly accountId: string;
    readonly accountType: WalletAccountType;
    readonly direction: WalletLedgerDirection;
    readonly currency: string;
    readonly reference: string;
    readonly reason: WalletLedgerReason;
  }): string {
    return [
      input.accountId,
      input.accountType,
      input.direction,
      this.normalizeCurrency(input.currency),
      input.reason,
      this.normalizeReference(input.reference),
    ].join('|');
  }

  private actorFromMetadata(metadata?: Readonly<Record<string, unknown>>): string | undefined {
    return (
      this.metadataString(metadata?.actorId) ||
      this.metadataString(metadata?.releaseActorId) ||
      this.metadataString(metadata?.adminActorId) ||
      this.metadataString(metadata?.requestedById)
    );
  }

  private auditWalletAction(
    action: string,
    actorId: string | undefined,
    entityType: string,
    entityId: string,
    metadata: Record<string, unknown>,
  ): void {
    this.audit?.log({
      actorId,
      action,
      entityType,
      entityId,
      metadata: this.jsonObject(metadata),
    });
  }

  private async emitWalletOutbox(
    action: string,
    aggregateId: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
    client?: any,
  ): Promise<void> {
    this.publishWalletRealtime(action, aggregateId, payload, idempotencyKey);
    await this.outbox?.enqueueDomainEvent('wallet', action, aggregateId, {
      ...payload,
      emittedAt: new Date().toISOString(),
    }, {
      aggregateType: 'wallet',
      idempotencyKey,
      correlationId: this.metadataString(payload.reference) || idempotencyKey,
      causationId: this.metadataString(payload.ledgerEntryId)
        || this.metadataString(payload.reversalEntryId),
      client,
    });
  }

  private publishWalletRealtime(
    action: string,
    aggregateId: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
  ): void {
    try {
      this.realtime?.publish({
        domain: 'wallet',
        event: `wallet.${action}`,
        userIds: [
          this.metadataString(payload.userId),
          this.metadataString(payload.actorId),
          this.metadataString(payload.accountId),
          this.metadataString(payload.recipientId),
          aggregateId,
        ].filter((id): id is string => Boolean(id)),
        aggregateType: 'wallet',
        aggregateId,
        idempotencyKey,
        correlationId: this.metadataString(payload.reference) || idempotencyKey,
        causationId:
          this.metadataString(payload.ledgerEntryId) ||
          this.metadataString(payload.reversalEntryId),
        payload: {
          ...payload,
          action,
          aggregateId,
        },
      });
    } catch {
      // Wallet REST/reconciliation remains authoritative if realtime fanout fails.
    }
  }

  private isPayout(value: WalletPayout | WalletPayoutRejection): value is WalletPayout {
    return (value as WalletPayout).id !== undefined;
  }

  private cloneEntry(entry: Readonly<WalletLedgerEntry>): WalletLedgerEntry {
    return Object.freeze({
      ...entry,
      metadata: entry.metadata ? Object.freeze({ ...entry.metadata }) : undefined,
    });
  }

  private cloneSettlementResult(settlement: WalletSettlementResult): WalletSettlementResult {
    return Object.freeze({
      ...settlement,
      platformEntry: this.cloneEntry(settlement.platformEntry),
      recipientEntry: this.cloneEntry(settlement.recipientEntry),
    });
  }

  private clonePayout(payout: WalletPayout): WalletPayout {
    return Object.freeze({
      ...payout,
      destination: payout.destination ? Object.freeze({ ...payout.destination }) : undefined,
      ledgerEntry: this.cloneEntry(payout.ledgerEntry),
      reversalEntry: payout.reversalEntry ? this.cloneEntry(payout.reversalEntry) : undefined,
      metadata: payout.metadata ? Object.freeze({ ...payout.metadata }) : undefined,
      history: Object.freeze(
        payout.history.map((entry) =>
          Object.freeze({
            ...entry,
            metadata: entry.metadata ? Object.freeze({ ...entry.metadata }) : undefined,
          }),
        ),
      ),
    });
  }

  private hashLedgerEntry(entry: Omit<WalletLedgerEntry, 'hash'>): string {
    return createHash('sha256').update(this.stableStringify(entry)).digest('hex');
  }

  private stableStringify(value: unknown): string {
    if (Array.isArray(value)) {
      return `[${value.map((item) => this.stableStringify(item)).join(',')}]`;
    }

    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      return `{${Object.keys(record)
        .sort()
        // Skip keys whose value is `undefined`. A JSON column drops such keys on
        // persistence, so hashing them would make an entry's write-time hash
        // diverge from its post-hydration hash and fail the integrity check.
        .filter((key) => record[key] !== undefined)
        .map((key) => `${JSON.stringify(key)}:${this.stableStringify(record[key])}`)
        .join(',')}}`;
    }

    return JSON.stringify(value);
  }

  private balanceKey(accountId: string, currency: string): string {
    return `${accountId}:${this.normalizeCurrency(currency)}`;
  }

  private parseBalanceKey(key: string): { accountId: string; currency: string } {
    const separator = key.lastIndexOf(':');

    if (separator < 0) {
      return { accountId: key, currency: 'NGN' };
    }

    return {
      accountId: key.slice(0, separator),
      currency: key.slice(separator + 1),
    };
  }

  private normalizeReference(reference: string): string {
    if (!reference || !reference.trim()) {
      throw new Error('Wallet reference is required');
    }

    return reference.trim();
  }

  private normalizeCurrency(currency?: string): string {
    return (currency || 'NGN').trim().toUpperCase();
  }

  private roundMoney(amount: number): number {
    return Math.round(amount * 100) / 100;
  }

  private createUniqueSettlementReference(): string {
    let reference = '';

    do {
      reference = this.createId('wallet_settlement');
    } while (this.settlements.has(reference));

    return reference;
  }

  private createUniquePayoutReference(): string {
    let reference = '';

    do {
      reference = this.createId('wallet_payout');
    } while (this.payoutReferenceIndex.has(reference));

    return reference;
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
