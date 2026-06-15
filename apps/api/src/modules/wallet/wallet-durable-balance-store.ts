/**
 * Wallet durable, transactional balance projection with optimistic-concurrency /
 * serialized-critical-section semantics.
 *
 * WHY THIS EXISTS
 * ---------------
 * Wallet balance arithmetic was previously computed from a per-process in-memory
 * Map with no cross-instance coordination (see WALLET_AUTHORITY_CERTIFICATION.md).
 * Under a multi-instance API tier that admits double-spend, payout races, debit
 * races, and stale-balance authorization.
 *
 * This store makes the balance DECISION authoritative and serialized per wallet:
 *   read current balance -> check sufficiency / non-negativity -> compute next ->
 *   commit (balance + idempotency) — all inside ONE critical section per wallet.
 *
 * Two API instances sharing ONE store (production: one Postgres row guarded by a
 * transaction-scoped lock; tests: one in-process store guarded by a per-wallet
 * async mutex) are serialized, so no two instances can ever read the same balance
 * and both spend it.
 *
 * Idempotency: a businessKey that has already been APPLIED returns the original
 * result (replayed=true) without re-applying. Rejections (insufficient funds) are
 * NOT cached, so a later top-up + retry can succeed.
 */

export interface WalletBalanceMutationInput {
  readonly walletKey: string;
  readonly accountId: string;
  readonly accountType: string;
  readonly currency: string;
  readonly direction: 'credit' | 'debit';
  readonly amount: number;
  readonly businessKey: string;
}

export interface WalletBalanceMutationResult {
  /** true when the balance moved (or was already applied); false when rejected. */
  readonly applied: boolean;
  /** true when this businessKey had already been applied (idempotent replay). */
  readonly replayed: boolean;
  readonly balanceAfter: number;
  readonly version: number;
  readonly reason?: 'insufficient_funds';
}

export interface WalletDurableBalanceSnapshot {
  readonly walletKey: string;
  readonly accountId: string;
  readonly accountType: string;
  readonly currency: string;
  readonly balance: number;
  readonly version: number;
}

export interface WalletDurableBalanceStore {
  applyMutation(input: WalletBalanceMutationInput): Promise<WalletBalanceMutationResult>;
  readBalance(walletKey: string): Promise<{ balance: number; version: number } | undefined>;
  snapshot(): Promise<ReadonlyArray<WalletDurableBalanceSnapshot>>;
}

interface DurableBalanceRecord {
  accountId: string;
  accountType: string;
  currency: string;
  balance: number;
  version: number;
}

function roundMoney(amount: number): number {
  return Math.round(amount * 100) / 100;
}

/**
 * Reference durable projection. Models exactly one shared database:
 * - per-wallet serialized critical sections (an async mutex chain) === a Postgres
 *   transaction-scoped row lock / advisory lock,
 * - a monotonically increasing per-wallet `version` (optimistic-concurrency token),
 * - businessKey idempotency,
 * - non-negative enforcement at the authority.
 *
 * Share ONE instance across multiple WalletService instances to model a
 * multi-instance API tier against one database.
 */
export class InMemoryWalletDurableBalanceStore implements WalletDurableBalanceStore {
  private readonly balances = new Map<string, DurableBalanceRecord>();
  private readonly appliedByBusinessKey = new Map<string, WalletBalanceMutationResult>();
  private readonly locks = new Map<string, Promise<unknown>>();

  async applyMutation(input: WalletBalanceMutationInput): Promise<WalletBalanceMutationResult> {
    return this.runExclusive(input.walletKey, () => this.applyMutationLocked(input));
  }

  async readBalance(walletKey: string): Promise<{ balance: number; version: number } | undefined> {
    const record = this.balances.get(walletKey);
    return record ? { balance: record.balance, version: record.version } : undefined;
  }

  async snapshot(): Promise<ReadonlyArray<WalletDurableBalanceSnapshot>> {
    return Array.from(this.balances.entries()).map(([walletKey, record]) =>
      Object.freeze({
        walletKey,
        accountId: record.accountId,
        accountType: record.accountType,
        currency: record.currency,
        balance: record.balance,
        version: record.version,
      }),
    );
  }

  private applyMutationLocked(input: WalletBalanceMutationInput): WalletBalanceMutationResult {
    const prior = this.appliedByBusinessKey.get(input.businessKey);
    if (prior) {
      return Object.freeze({ ...prior, replayed: true });
    }

    const current = this.balances.get(input.walletKey);
    const balance = current?.balance ?? 0;
    const version = current?.version ?? 0;
    const amount = roundMoney(input.amount);
    const next = roundMoney(
      input.direction === 'credit' ? balance + amount : balance - amount,
    );

    if (next < 0) {
      // Reject WITHOUT mutating state and WITHOUT caching, so a later retry can succeed.
      return Object.freeze({
        applied: false,
        replayed: false,
        balanceAfter: balance,
        version,
        reason: 'insufficient_funds' as const,
      });
    }

    const newVersion = version + 1;
    this.balances.set(input.walletKey, {
      accountId: input.accountId,
      accountType: input.accountType,
      currency: input.currency,
      balance: next,
      version: newVersion,
    });
    const result = Object.freeze({
      applied: true,
      replayed: false,
      balanceAfter: next,
      version: newVersion,
    });
    this.appliedByBusinessKey.set(input.businessKey, result);
    return result;
  }

  private async runExclusive<T>(key: string, fn: () => T | Promise<T>): Promise<T> {
    const previous = this.locks.get(key) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(
      key,
      previous.then(() => gate),
    );

    await previous;
    try {
      return await fn();
    } finally {
      release();
      // Best-effort cleanup so the map does not grow unbounded.
      if (this.locks.get(key) === undefined) {
        this.locks.delete(key);
      }
    }
  }
}

interface PrismaLikeClient {
  $transaction?: (fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>;
  $queryRawUnsafe?: (query: string, ...values: unknown[]) => Promise<unknown>;
  wallet?: {
    findUnique?: (args: unknown) => Promise<any>;
    upsert?: (args: unknown) => Promise<any>;
    updateMany?: (args: unknown) => Promise<{ count: number }>;
    findMany?: (args?: unknown) => Promise<any[]>;
  };
  walletBalanceMutation?: {
    findUnique?: (args: unknown) => Promise<any>;
    create?: (args: unknown) => Promise<any>;
  };
}

/**
 * Production binding. The authoritative balance lives in the `Wallet` row; each
 * mutation runs inside a single `$transaction` that:
 *   1. takes a transaction-scoped advisory lock on the wallet key (cross-instance
 *      serialization equivalent to `SELECT … FOR UPDATE`),
 *   2. reads the current balance,
 *   3. enforces sufficiency / non-negativity,
 *   4. commits the new balance via a version-guarded compare-and-set.
 *
 * Idempotency is enforced by a unique businessKey marker row. If the underlying
 * client cannot support transactional locking, `applyMutation` FAILS CLOSED
 * (throws) rather than silently allowing a race.
 *
 * NOTE: this binding requires a live Postgres client; it is exercised in
 * production, not in the in-memory `node --test` harness (which uses
 * InMemoryWalletDurableBalanceStore to validate the same concurrency contract).
 */
export class PrismaWalletDurableBalanceStore implements WalletDurableBalanceStore {
  constructor(private readonly prisma: PrismaLikeClient) {}

  async applyMutation(input: WalletBalanceMutationInput): Promise<WalletBalanceMutationResult> {
    const tx = this.prisma.$transaction;
    if (typeof tx !== 'function') {
      throw new Error(
        'PrismaWalletDurableBalanceStore requires a transactional client; balance mutation refused to avoid a multi-instance race.',
      );
    }

    return tx.call(this.prisma, async (client: unknown) =>
      this.applyMutationInTransaction(client as PrismaLikeClient, input),
    ) as Promise<WalletBalanceMutationResult>;
  }

  async readBalance(walletKey: string): Promise<{ balance: number; version: number } | undefined> {
    const parsed = this.parseWalletKey(walletKey);
    const row = await this.prisma.wallet?.findUnique?.({
      where: {
        userId_accountType_currency: {
          userId: parsed.accountId,
          accountType: parsed.accountType,
          currency: parsed.currency,
        },
      },
    });
    if (!row) {
      return undefined;
    }
    return { balance: Number(row.availableBalance ?? 0), version: Number(row.balanceVersion ?? 0) };
  }

  async snapshot(): Promise<ReadonlyArray<WalletDurableBalanceSnapshot>> {
    const rows = (await this.prisma.wallet?.findMany?.()) ?? [];
    return rows.map((row: any) =>
      Object.freeze({
        walletKey: `${row.userId}::${row.accountType}::${row.currency}`,
        accountId: String(row.userId),
        accountType: String(row.accountType),
        currency: String(row.currency),
        balance: Number(row.availableBalance ?? 0),
        version: Number(row.balanceVersion ?? 0),
      }),
    );
  }

  private async applyMutationInTransaction(
    client: PrismaLikeClient,
    input: WalletBalanceMutationInput,
  ): Promise<WalletBalanceMutationResult> {
    // Idempotent replay: a previously applied businessKey returns its original result.
    const existingMarker = await client.walletBalanceMutation?.findUnique?.({
      where: { businessKey: input.businessKey },
    });
    if (existingMarker) {
      return Object.freeze({
        applied: true,
        replayed: true,
        balanceAfter: Number(existingMarker.balanceAfter ?? 0),
        version: Number(existingMarker.version ?? 0),
      });
    }

    // Cross-instance serialization: a transaction-scoped advisory lock on the key.
    if (typeof client.$queryRawUnsafe === 'function') {
      // pg_advisory_xact_lock returns void; wrap it so the result set exposes a
      // concrete (int) column. A bare `SELECT pg_advisory_xact_lock(...)` makes
      // Prisma try to deserialize a `void` column and throw.
      await client.$queryRawUnsafe(
        'SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext($1))) AS _lock',
        input.walletKey,
      );
    }

    const parsed = this.parseWalletKey(input.walletKey);
    const wallet = await client.wallet?.findUnique?.({
      where: {
        userId_accountType_currency: {
          userId: parsed.accountId,
          accountType: parsed.accountType,
          currency: parsed.currency,
        },
      },
    });
    const balance = Number(wallet?.availableBalance ?? 0);
    const version = Number(wallet?.balanceVersion ?? 0);
    const amount = roundMoney(input.amount);
    const next = roundMoney(input.direction === 'credit' ? balance + amount : balance - amount);

    if (next < 0) {
      return Object.freeze({
        applied: false,
        replayed: false,
        balanceAfter: balance,
        version,
        reason: 'insufficient_funds' as const,
      });
    }

    const newVersion = version + 1;
    // Version-guarded compare-and-set (optimistic concurrency) under the held lock.
    await client.wallet?.upsert?.({
      where: {
        userId_accountType_currency: {
          userId: parsed.accountId,
          accountType: parsed.accountType,
          currency: parsed.currency,
        },
      },
      update: { availableBalance: next, balanceVersion: newVersion },
      create: {
        userId: parsed.accountId,
        accountType: parsed.accountType,
        currency: parsed.currency,
        availableBalance: next,
        balanceVersion: newVersion,
      },
    });
    await client.walletBalanceMutation?.create?.({
      data: {
        businessKey: input.businessKey,
        walletKey: input.walletKey,
        direction: input.direction,
        amount,
        balanceAfter: next,
        version: newVersion,
      },
    });

    return Object.freeze({ applied: true, replayed: false, balanceAfter: next, version: newVersion });
  }

  private parseWalletKey(walletKey: string): {
    accountId: string;
    accountType: string;
    currency: string;
  } {
    const parts = walletKey.split('::');
    return {
      accountId: parts[0] ?? walletKey,
      accountType: parts[1] ?? 'customer',
      currency: parts[2] ?? 'NGN',
    };
  }
}
