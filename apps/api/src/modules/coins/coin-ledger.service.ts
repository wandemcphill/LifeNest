import { createHash, randomUUID } from 'crypto';
import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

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
 * Authoritative, hash-chained coin ledger. Mirrors {@link WalletService}'s
 * integrity model for the coin economy:
 *   - every balance change is an append-only, sha256 hash-chained entry;
 *   - each entry carries a unique idempotencyKey so a replayed credit/debit
 *     (e.g. a duplicate payment webhook) is a no-op, never a double-credit;
 *   - debits can never drive the balance negative.
 *
 * In-memory state is authoritative for reads; when a Prisma client is present we
 * persist durably under a transaction-scoped advisory lock (cross-instance
 * serialization) with the CoinLedgerEntry.idempotencyKey unique constraint as the
 * durable replay guard — the same approach the wallet balance store uses.
 */
@Injectable()
export class CoinLedgerService {
  private readonly wallets = new Map<string, MutableCoinWallet>();
  private readonly seenKeys = new Map<string, CoinLedgerEntry>();

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly audit?: AuditService,
  ) {}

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

    // Idempotent replay: a previously applied key returns its original entry.
    const replay = this.seenKeys.get(input.idempotencyKey);
    if (replay) {
      if (replay.direction !== direction || replay.amount !== input.amount || replay.userId !== input.userId) {
        throw new Error(`Coin ledger idempotency conflict for key ${input.idempotencyKey}`);
      }
      return replay;
    }

    const wallet = this.walletFor(input.userId);
    const balanceAfter =
      direction === 'credit' ? wallet.balance + input.amount : wallet.balance - input.amount;
    if (balanceAfter < 0) {
      throw new Error('Coin ledger cannot create a negative balance');
    }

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
    const entry: CoinLedgerEntry = Object.freeze({ ...unsigned, entryHash: this.hashEntry(unsigned) });

    wallet.entries.push(entry);
    wallet.balance = balanceAfter;
    if (direction === 'credit') {
      wallet.lifetimeEarned += input.amount;
    } else {
      wallet.lifetimeSpent += input.amount;
    }
    this.seenKeys.set(entry.idempotencyKey, entry);

    await this.persist(entry).catch(() => undefined);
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

  private walletFor(userId: string): MutableCoinWallet {
    let wallet = this.wallets.get(userId);
    if (!wallet) {
      wallet = { balance: 0, lifetimeEarned: 0, lifetimeSpent: 0, entries: [] };
      this.wallets.set(userId, wallet);
    }
    return wallet;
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

  /**
   * Durable mirror: upsert the CoinWallet and append the CoinLedgerEntry under a
   * transaction-scoped advisory lock. The CoinLedgerEntry.idempotencyKey unique
   * constraint is the cross-instance replay guard — a duplicate key is swallowed.
   */
  private async persist(entry: CoinLedgerEntry): Promise<void> {
    const client: any = this.prisma;
    if (!client?.coinWallet?.upsert || !client?.coinLedgerEntry?.create) {
      return;
    }

    const write = async (tx: any) => {
      if (typeof tx.$queryRawUnsafe === 'function') {
        await tx.$queryRawUnsafe(
          'SELECT 1 AS locked FROM (SELECT pg_advisory_xact_lock(hashtext($1))) AS _lock',
          `coin:${entry.userId}`,
        );
      }

      const existing = await tx.coinLedgerEntry
        .findUnique({ where: { idempotencyKey: entry.idempotencyKey } })
        .catch(() => null);
      if (existing) {
        return;
      }

      const wallet = await tx.coinWallet.upsert({
        where: { userId: entry.userId },
        update: {
          balance: entry.balanceAfter,
          ...(entry.direction === 'credit'
            ? { lifetimeEarned: { increment: entry.amount } }
            : { lifetimeSpent: { increment: entry.amount } }),
        },
        create: {
          userId: entry.userId,
          balance: entry.balanceAfter,
          lifetimeEarned: entry.direction === 'credit' ? entry.amount : 0,
          lifetimeSpent: entry.direction === 'debit' ? entry.amount : 0,
        },
      });

      await tx.coinLedgerEntry.create({
        data: {
          id: entry.id,
          walletId: wallet.id,
          direction: entry.direction,
          amount: entry.amount,
          reason: entry.reason,
          referenceId: entry.referenceId ?? null,
          idempotencyKey: entry.idempotencyKey,
          previousHash: entry.previousHash,
          entryHash: entry.entryHash,
        },
      });
    };

    if (typeof client.$transaction === 'function') {
      await client.$transaction((tx: any) => write(tx));
    } else {
      await write(client);
    }
  }
}
