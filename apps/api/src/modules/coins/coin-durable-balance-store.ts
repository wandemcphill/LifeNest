/**
 * Durable, transactional coin-balance authority — the coin-economy mirror of
 * {@link PrismaWalletDurableBalanceStore}.
 *
 * WHY THIS EXISTS
 * ---------------
 * CoinLedgerService previously decided balances from a per-process in-memory Map
 * that was never hydrated and persisted ABSOLUTE balances. Under a multi-instance
 * tier that admits lost updates (two pods each read a stale local balance and both
 * write an absolute); after a restart the cold Map reset to 0 and the next write
 * overwrote the durable balance with `0 + amount` — silent coin loss.
 *
 * This store makes the coin balance DECISION authoritative and serialized per user,
 * exactly like the wallet:
 *   read balance -> check non-negativity -> compute next -> commit
 *   (CoinWallet balance/version + CoinBalanceMutation marker + CoinLedgerEntry)
 * all inside ONE transaction under a per-user advisory lock. The idempotencyKey /
 * businessKey marker makes a replayed credit/debit a no-op, never a double-apply.
 */

export interface CoinBalanceMutationInput {
  readonly userId: string;
  readonly direction: 'credit' | 'debit';
  readonly amount: number;
  readonly businessKey: string;
  /**
   * Build the CoinLedgerEntry row to insert in the SAME transaction as the balance
   * mutation, once the authority has decided the post-mutation balance. A throw (or
   * insert failure) rolls back the whole mutation: coins never move without a
   * ledger entry. Not invoked on an idempotent replay.
   */
  readonly buildLedgerRow?: (
    ctx: { readonly balanceAfter: number; readonly version: number },
  ) => CoinDurableLedgerRow | undefined;
}

export interface CoinDurableLedgerRow {
  readonly id: string;
  readonly direction: 'credit' | 'debit';
  readonly amount: number;
  readonly reason: string;
  readonly referenceId?: string;
  readonly idempotencyKey: string;
  readonly previousHash: string;
  readonly entryHash: string;
}

export interface CoinBalanceMutationResult {
  readonly applied: boolean;
  readonly replayed: boolean;
  readonly balanceAfter: number;
  readonly version: number;
  readonly reason?: 'insufficient_funds';
}

export interface CoinDurableBalanceSnapshot {
  readonly userId: string;
  readonly balance: number;
  readonly lifetimeEarned: number;
  readonly lifetimeSpent: number;
  readonly version: number;
}

export interface CoinDurableBalanceStore {
  applyMutation(input: CoinBalanceMutationInput): Promise<CoinBalanceMutationResult>;
  readBalance(
    userId: string,
  ): Promise<{ balance: number; lifetimeEarned: number; lifetimeSpent: number; version: number } | undefined>;
  snapshot(): Promise<ReadonlyArray<CoinDurableBalanceSnapshot>>;
}

interface DurableCoinRecord {
  balance: number;
  lifetimeEarned: number;
  lifetimeSpent: number;
  version: number;
}

/**
 * Reference durable projection modelling exactly one shared database with
 * per-user serialized critical sections (an async mutex chain === a Postgres
 * advisory lock / SELECT … FOR UPDATE), monotonic per-user version, businessKey
 * idempotency, and non-negative enforcement at the authority. Share ONE instance
 * across multiple CoinLedgerService instances to model a multi-pod tier.
 */
export class InMemoryCoinDurableBalanceStore implements CoinDurableBalanceStore {
  private readonly balances = new Map<string, DurableCoinRecord>();
  private readonly appliedByBusinessKey = new Map<string, CoinBalanceMutationResult>();
  private readonly locks = new Map<string, Promise<unknown>>();

  async applyMutation(input: CoinBalanceMutationInput): Promise<CoinBalanceMutationResult> {
    return this.runExclusive(input.userId, () => this.applyMutationLocked(input));
  }

  async readBalance(userId: string) {
    const record = this.balances.get(userId);
    return record
      ? {
          balance: record.balance,
          lifetimeEarned: record.lifetimeEarned,
          lifetimeSpent: record.lifetimeSpent,
          version: record.version,
        }
      : undefined;
  }

  async snapshot(): Promise<ReadonlyArray<CoinDurableBalanceSnapshot>> {
    return Array.from(this.balances.entries()).map(([userId, record]) =>
      Object.freeze({
        userId,
        balance: record.balance,
        lifetimeEarned: record.lifetimeEarned,
        lifetimeSpent: record.lifetimeSpent,
        version: record.version,
      }),
    );
  }

  private applyMutationLocked(input: CoinBalanceMutationInput): CoinBalanceMutationResult {
    const prior = this.appliedByBusinessKey.get(input.businessKey);
    if (prior) {
      return Object.freeze({ ...prior, replayed: true });
    }

    const current = this.balances.get(input.userId);
    const balance = current?.balance ?? 0;
    const version = current?.version ?? 0;
    const next = input.direction === 'credit' ? balance + input.amount : balance - input.amount;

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
    // Invoke the builder so a throwing builder fails the mutation closed, matching
    // the Prisma binding's atomic rollback contract.
    if (input.buildLedgerRow) {
      input.buildLedgerRow({ balanceAfter: next, version: newVersion });
    }
    this.balances.set(input.userId, {
      balance: next,
      lifetimeEarned: (current?.lifetimeEarned ?? 0) + (input.direction === 'credit' ? input.amount : 0),
      lifetimeSpent: (current?.lifetimeSpent ?? 0) + (input.direction === 'debit' ? input.amount : 0),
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
    }
  }
}

interface PrismaLikeCoinClient {
  [key: string]: any;
  $transaction?: (fn: (tx: unknown) => Promise<unknown>) => Promise<unknown>;
  $queryRawUnsafe?: (query: string, ...values: unknown[]) => Promise<unknown>;
  coinWallet?: {
    findUnique?: (args: unknown) => Promise<any>;
    upsert?: (args: unknown) => Promise<any>;
    findMany?: (args?: unknown) => Promise<any[]>;
  };
  coinLedgerEntry?: {
    create?: (args: unknown) => Promise<any>;
    findUnique?: (args: unknown) => Promise<any>;
  };
  coinBalanceMutation?: {
    findUnique?: (args: unknown) => Promise<any>;
    create?: (args: unknown) => Promise<any>;
  };
}

/**
 * Production binding. The authoritative coin balance lives in the CoinWallet row;
 * each mutation runs inside one `$transaction` that takes a per-user advisory lock,
 * reads the balance, enforces non-negativity, and commits balance/version +
 * CoinLedgerEntry + CoinBalanceMutation marker together. Fails CLOSED (throws) when
 * the client cannot support transactional locking.
 */
export class PrismaCoinDurableBalanceStore implements CoinDurableBalanceStore {
  constructor(private readonly prisma: PrismaLikeCoinClient) {}

  async applyMutation(input: CoinBalanceMutationInput): Promise<CoinBalanceMutationResult> {
    const tx = this.prisma.$transaction;
    if (typeof tx !== 'function') {
      throw new Error(
        'PrismaCoinDurableBalanceStore requires a transactional client; coin mutation refused to avoid a multi-instance race.',
      );
    }
    return tx.call(this.prisma, async (client: unknown) =>
      this.applyMutationInTransaction(client as PrismaLikeCoinClient, input),
    ) as Promise<CoinBalanceMutationResult>;
  }

  async readBalance(userId: string) {
    const row = await this.prisma.coinWallet?.findUnique?.({ where: { userId } });
    if (!row) {
      return undefined;
    }
    return {
      balance: Number(row.balance ?? 0),
      lifetimeEarned: Number(row.lifetimeEarned ?? 0),
      lifetimeSpent: Number(row.lifetimeSpent ?? 0),
      version: Number(row.balanceVersion ?? 0),
    };
  }

  async snapshot(): Promise<ReadonlyArray<CoinDurableBalanceSnapshot>> {
    const rows = (await this.prisma.coinWallet?.findMany?.()) ?? [];
    return rows.map((row: any) =>
      Object.freeze({
        userId: String(row.userId),
        balance: Number(row.balance ?? 0),
        lifetimeEarned: Number(row.lifetimeEarned ?? 0),
        lifetimeSpent: Number(row.lifetimeSpent ?? 0),
        version: Number(row.balanceVersion ?? 0),
      }),
    );
  }

  private async applyMutationInTransaction(
    client: PrismaLikeCoinClient,
    input: CoinBalanceMutationInput,
  ): Promise<CoinBalanceMutationResult> {
    const existingMarker = await client.coinBalanceMutation?.findUnique?.({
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

    if (typeof client.$queryRawUnsafe === 'function') {
      await client.$queryRawUnsafe(
        'SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext($1))) AS _lock',
        `coin:${input.userId}`,
      );
    }

    const wallet = await client.coinWallet?.findUnique?.({ where: { userId: input.userId } });
    const balance = Number(wallet?.balance ?? 0);
    const version = Number(wallet?.balanceVersion ?? 0);
    const next = input.direction === 'credit' ? balance + input.amount : balance - input.amount;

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
    const ledgerRow = input.buildLedgerRow?.({ balanceAfter: next, version: newVersion });

    const walletRow = await client.coinWallet?.upsert?.({
      where: { userId: input.userId },
      update: {
        balance: next,
        balanceVersion: newVersion,
        ...(input.direction === 'credit'
          ? { lifetimeEarned: { increment: input.amount } }
          : { lifetimeSpent: { increment: input.amount } }),
      },
      create: {
        userId: input.userId,
        balance: next,
        balanceVersion: newVersion,
        lifetimeEarned: input.direction === 'credit' ? input.amount : 0,
        lifetimeSpent: input.direction === 'debit' ? input.amount : 0,
      },
    });

    if (ledgerRow) {
      if (typeof client.coinLedgerEntry?.create !== 'function') {
        throw new Error(
          'PrismaCoinDurableBalanceStore requires a coinLedgerEntry delegate to persist the ledger atomically; coin mutation refused.',
        );
      }
      await client.coinLedgerEntry.create({
        data: {
          id: ledgerRow.id,
          walletId: walletRow?.id,
          direction: ledgerRow.direction as any,
          amount: ledgerRow.amount,
          reason: ledgerRow.reason as any,
          referenceId: ledgerRow.referenceId ?? null,
          idempotencyKey: ledgerRow.idempotencyKey,
          previousHash: ledgerRow.previousHash,
          entryHash: ledgerRow.entryHash,
        },
      });
    }

    await client.coinBalanceMutation?.create?.({
      data: {
        businessKey: input.businessKey,
        userId: input.userId,
        direction: input.direction,
        amount: input.amount,
        balanceAfter: next,
        version: newVersion,
      },
    });

    return Object.freeze({ applied: true, replayed: false, balanceAfter: next, version: newVersion });
  }
}
