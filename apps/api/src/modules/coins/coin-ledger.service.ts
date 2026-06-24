import { createHash, randomUUID } from 'crypto';
import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  type CoinDurableBalanceStore,
  type CoinDurableLedgerRow,
  PrismaCoinDurableBalanceStore,
} from './coin-durable-balance-store';

export type CoinLedgerDirection = 'credit' | 'debit';

export type CoinLedgerReason =
  | 'reel_post'
  | 'reel_boost'
  | 'bonus_grant'
  | 'admin_grant'
  | 'admin_deduction'
  | 'reversal'
  | 'expiry'
  | 'purchase'
  | 'purchase_reversal'
  | 'conversion'
  | 'tip_sent'
  | 'tip_received';

export interface CoinLedgerEntry {
  readonly id: string;
  readonly userId: string;
  readonly direction: CoinLedgerDirection;
  readonly amount: number;
  readonly reason: CoinLedgerReason;
  readonly referenceId?: string;
  readonly idempotencyKey: string;
  readonly balanceAfter: number;
  readonly previousHash: string;
  readonly entryHash: string;
  readonly createdAt: string;
}

export interface CoinBalance {
  readonly userId: string;
  readonly balance: number;
  readonly lifetimeEarned: number;
  readonly lifetimeSpent: number;
}

export interface CoinMovementInput {
  readonly userId: string;
  readonly amount: number;
  readonly reason: CoinLedgerReason;
  readonly idempotencyKey: string;
  readonly referenceId?: string;
}

interface MutableCoinWallet {
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  entries: CoinLedgerEntry[];
}

const GENESIS_HASH = 'coin-genesis';

/**
 * Authoritative, hash-chained coin ledger.
 *
 * SINGLE AUTHORITY (P0-2): when a Prisma client is present the balance DECISION is
 * owned by a durable {@link CoinDurableBalanceStore} — a per-user advisory-locked,
 * version-stamped read-modify-write that commits the CoinWallet balance, the
 * CoinBalanceMutation idempotency marker, and the CoinLedgerEntry in ONE
 * transaction. The in-memory `wallets` Map is a PROJECTION (cache) only; it never
 * decides a balance and never blind-overwrites the durable balance. Without a
 * Prisma client (single-instance unit tests) the in-memory chain is the authority.
 *
 * Invariants preserved from the original design:
 *   - every balance change is an append-only, sha256 hash-chained entry;
 *   - each entry carries a unique idempotencyKey so a replayed credit/debit (e.g. a
 *     duplicate payment webhook) is a no-op, never a double-credit;
 *   - debits can never drive the balance negative.
 */
@Injectable()
export class CoinLedgerService implements OnModuleInit {
  private readonly wallets = new Map<string, MutableCoinWallet>();
  private readonly seenKeys = new Map<string, CoinLedgerEntry>();
  private readonly durableStore?: CoinDurableBalanceStore;
  // Per-user serialization so the in-memory projection chain stays consistent across
  // the durable store's transaction await boundary.
  private readonly userLocks = new Map<string, Promise<unknown>>();

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly audit?: AuditService,
    @Optional() durableStore?: CoinDurableBalanceStore,
  ) {
    // Build a durable authority from the Prisma client when one is available, so any
    // wiring that has a database gets multi-instance / restart-safe coin balances.
    this.durableStore =
      durableStore ?? (prisma ? new PrismaCoinDurableBalanceStore(prisma as any) : undefined);
  }

  onModuleInit(): void {
    // Fail closed: a real deployment (DATABASE_URL present) MUST have a durable
    // coin balance authority. Otherwise CoinLedgerService would silently run in
    // the single-instance in-memory mode (appendInMemory), which is neither
    // multi-instance nor restart safe. Refuse to start rather than corrupt coins.
    if (process.env.DATABASE_URL && !this.durableStore) {
      throw new Error(
        'CoinLedgerService refusing to start: DATABASE_URL is set but no durable ' +
          'coin balance store is configured. Refusing to run in legacy in-memory ' +
          'mode, which is not multi-instance safe.',
      );
    }
  }

  /** True when a durable, cross-instance coin balance authority is wired. */
  isDurableAuthoritative(): boolean {
    return Boolean(this.durableStore);
  }

  async credit(input: CoinMovementInput): Promise<CoinLedgerEntry> {
    return this.append('credit', input);
  }

  async debit(input: CoinMovementInput): Promise<CoinLedgerEntry> {
    return this.append('debit', input);
  }

  getBalance(userId: string): CoinBalance {
    const wallet = this.wallets.get(userId);
    return Object.freeze({
      userId,
      balance: wallet?.balance ?? 0,
      lifetimeEarned: wallet?.lifetimeEarned ?? 0,
      lifetimeSpent: wallet?.lifetimeSpent ?? 0,
    });
  }

  /**
   * Hydrate the in-memory projection for a user from the durable authority. Call
   * after a restart (or on a fresh pod) so synchronous {@link getBalance} reflects
   * the durable balance. A no-op without a durable store.
   */
  async hydrate(userId: string): Promise<CoinBalance> {
    if (this.durableStore) {
      const durable = await this.durableStore.readBalance(userId);
      if (durable) {
        const wallet = this.walletFor(userId);
        wallet.balance = durable.balance;
        wallet.lifetimeEarned = durable.lifetimeEarned;
        wallet.lifetimeSpent = durable.lifetimeSpent;
      }
    }
    return this.getBalance(userId);
  }

  /** Durable-authority balance read (always current); falls back to the projection. */
  async getDurableBalance(userId: string): Promise<CoinBalance> {
    if (this.durableStore) {
      const durable = await this.durableStore.readBalance(userId);
      if (durable) {
        return Object.freeze({
          userId,
          balance: durable.balance,
          lifetimeEarned: durable.lifetimeEarned,
          lifetimeSpent: durable.lifetimeSpent,
        });
      }
    }
    return this.getBalance(userId);
  }

  listEntries(userId: string): ReadonlyArray<CoinLedgerEntry> {
    return Object.freeze([...(this.wallets.get(userId)?.entries ?? [])]);
  }

  /** Returns true when the per-user hash chain is intact and balances reconcile. */
  verifyIntegrity(userId: string): boolean {
    const wallet = this.wallets.get(userId);
    if (!wallet) {
      return true;
    }
    let previousHash = GENESIS_HASH;
    let running = 0;
    for (const entry of wallet.entries) {
      if (entry.previousHash !== previousHash) {
        return false;
      }
      if (entry.entryHash !== this.hashEntry(this.unsigned(entry))) {
        return false;
      }
      running = entry.direction === 'credit' ? running + entry.amount : running - entry.amount;
      if (entry.balanceAfter !== running) {
        return false;
      }
      previousHash = entry.entryHash;
    }
    return running === wallet.balance;
  }

  private async append(direction: CoinLedgerDirection, input: CoinMovementInput): Promise<CoinLedgerEntry> {
    this.assertPositiveInteger(input.amount);
    if (!input.idempotencyKey || !input.idempotencyKey.trim()) {
      throw new Error('Coin ledger entries require an idempotencyKey');
    }

    if (!this.durableStore) {
      return this.appendInMemory(direction, input);
    }

    return this.runUserExclusive(input.userId, async () => {
      const replay = this.seenKeys.get(input.idempotencyKey);
      if (replay) {
        if (replay.direction !== direction || replay.amount !== input.amount || replay.userId !== input.userId) {
          throw new Error(`Coin ledger idempotency conflict for key ${input.idempotencyKey}`);
        }
        return replay;
      }

      let composed: CoinLedgerEntry | undefined;
      const mutation = await this.durableStore!.applyMutation({
        userId: input.userId,
        direction,
        amount: input.amount,
        businessKey: input.idempotencyKey,
        buildLedgerRow: ({ balanceAfter }) => {
          composed = this.composeEntry(direction, input, balanceAfter);
          return this.toDurableRow(composed);
        },
      });

      if (!mutation.applied) {
        // Fail closed: a rejected debit (insufficient funds) never moves coins.
        throw new Error('Coin ledger cannot create a negative balance');
      }

      if (mutation.replayed) {
        // Idempotent replay: the durable row already exists. Reuse the in-process
        // entry, or reconcile a cold projection from the authority's balance.
        const entry = this.seenKeys.get(input.idempotencyKey) ?? this.reconcileReplay(direction, input, mutation.balanceAfter);
        return entry;
      }

      this.commitProjection(composed!, direction);
      this.audit?.log({
        action: direction === 'credit' ? 'coin.ledger.credited' : 'coin.ledger.debited',
        entityType: 'coin_ledger_entry',
        entityId: composed!.id,
        metadata: {
          userId: composed!.userId,
          amount: composed!.amount,
          reason: composed!.reason,
          referenceId: composed!.referenceId,
          balanceAfter: composed!.balanceAfter,
          entryHash: composed!.entryHash,
        },
      });
      return composed!;
    });
  }

  /** Single-instance (no database) authority: the in-memory chain decides balances. */
  private appendInMemory(direction: CoinLedgerDirection, input: CoinMovementInput): CoinLedgerEntry {
    const replay = this.seenKeys.get(input.idempotencyKey);
    if (replay) {
      if (replay.direction !== direction || replay.amount !== input.amount || replay.userId !== input.userId) {
        throw new Error(`Coin ledger idempotency conflict for key ${input.idempotencyKey}`);
      }
      return replay;
    }

    const wallet = this.walletFor(input.userId);
    const balanceAfter = direction === 'credit' ? wallet.balance + input.amount : wallet.balance - input.amount;
    if (balanceAfter < 0) {
      throw new Error('Coin ledger cannot create a negative balance');
    }

    const entry = this.composeEntry(direction, input, balanceAfter);
    this.commitProjection(entry, direction);
    this.audit?.log({
      action: direction === 'credit' ? 'coin.ledger.credited' : 'coin.ledger.debited',
      entityType: 'coin_ledger_entry',
      entityId: entry.id,
      metadata: {
        userId: entry.userId,
        amount: entry.amount,
        reason: entry.reason,
        referenceId: entry.referenceId,
        balanceAfter: entry.balanceAfter,
        entryHash: entry.entryHash,
      },
    });
    return entry;
  }

  /** Build a frozen, hash-chained entry against the CURRENT projection chain head. */
  private composeEntry(
    direction: CoinLedgerDirection,
    input: CoinMovementInput,
    balanceAfter: number,
  ): CoinLedgerEntry {
    const wallet = this.walletFor(input.userId);
    const previousHash =
      wallet.entries.length > 0 ? wallet.entries[wallet.entries.length - 1].entryHash : GENESIS_HASH;
    const unsigned = {
      id: randomUUID(),
      userId: input.userId,
      direction,
      amount: input.amount,
      reason: input.reason,
      referenceId: input.referenceId,
      idempotencyKey: input.idempotencyKey,
      balanceAfter,
      previousHash,
      createdAt: new Date().toISOString(),
    };
    return Object.freeze({ ...unsigned, entryHash: this.hashEntry(unsigned) });
  }

  /** Commit a composed entry to the in-memory projection (chain + balances). */
  private commitProjection(entry: CoinLedgerEntry, direction: CoinLedgerDirection): void {
    const wallet = this.walletFor(entry.userId);
    wallet.entries.push(entry);
    wallet.balance = entry.balanceAfter;
    if (direction === 'credit') {
      wallet.lifetimeEarned += entry.amount;
    } else {
      wallet.lifetimeSpent += entry.amount;
    }
    this.seenKeys.set(entry.idempotencyKey, entry);
  }

  /** Catch a cold projection up from the durable authority on a cross-pod replay. */
  private reconcileReplay(
    direction: CoinLedgerDirection,
    input: CoinMovementInput,
    balanceAfter: number,
  ): CoinLedgerEntry {
    const entry = this.composeEntry(direction, input, balanceAfter);
    this.commitProjection(entry, direction);
    return entry;
  }

  private toDurableRow(entry: CoinLedgerEntry): CoinDurableLedgerRow {
    return {
      id: entry.id,
      direction: entry.direction,
      amount: entry.amount,
      reason: entry.reason,
      referenceId: entry.referenceId,
      idempotencyKey: entry.idempotencyKey,
      previousHash: entry.previousHash,
      entryHash: entry.entryHash,
    };
  }

  private walletFor(userId: string): MutableCoinWallet {
    let wallet = this.wallets.get(userId);
    if (!wallet) {
      wallet = { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0, entries: [] };
      this.wallets.set(userId, wallet);
    }
    return wallet;
  }

  private async runUserExclusive<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.userLocks.get(userId) ?? Promise.resolve();
    const run = previous.then(fn, fn);
    this.userLocks.set(
      userId,
      run.then(
        () => undefined,
        () => undefined,
      ),
    );
    return run;
  }

  private hashEntry(entry: Record<string, unknown>): string {
    return createHash('sha256').update(this.stableStringify(entry)).digest('hex');
  }

  private unsigned(entry: CoinLedgerEntry): Record<string, unknown> {
    const { entryHash: _entryHash, ...rest } = entry;
    return rest;
  }

  private stableStringify(value: unknown): string {
    if (Array.isArray(value)) {
      return `[${value.map((item) => this.stableStringify(item)).join(',')}]`;
    }
    if (value && typeof value === 'object') {
      const record = value as Record<string, unknown>;
      return `{${Object.keys(record)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${this.stableStringify(record[key])}`)
        .join(',')}}`;
    }
    return JSON.stringify(value);
  }

  private assertPositiveInteger(amount: number): void {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new Error('Coin amount must be a positive integer');
    }
  }
}
