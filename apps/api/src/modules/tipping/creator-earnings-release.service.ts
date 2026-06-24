import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { WalletService, type WalletAccountType } from '../wallet/wallet.service';

/**
 * R5 — Creator earnings release saga.
 *
 * CreatorEarningsEntry rows are written by tipping with status='pending' and a
 * `holdUntil` (a 7-day hold). Nothing previously credited the creator: the money
 * was recorded but never paid. This service is the missing release path.
 *
 * FLOW (per due entry)
 * --------------------
 *   1. CAS claim: `pending -> releasing` (or re-acquire a `releasing` row whose
 *      lease has expired — a crashed worker). updateMany returns count 1 to
 *      exactly one worker; everyone else moves on. This is the same single-winner
 *      transition proven for escrow release (R3.E).
 *   2. Credit the creator wallet `creatorAmount` through the authoritative
 *      `WalletService.recordCredit` with the DETERMINISTIC reference
 *      `earnings:<id>:release`. The wallet durable store dedupes by business key,
 *      so the creator is credited AT MOST ONCE no matter how many workers, retries,
 *      or restarts re-issue this credit (proven by R3.P / R6.B / R6.C).
 *   3. Finalize: `releasing -> released`, stamp `availableAt`/`releasedAt` and the
 *      release ledger entry id, clear the lease.
 *
 * CRASH / RESTART SAFETY
 * ----------------------
 * A crash at any point leaves the entry either still 'pending' (claim never
 * committed) or 'releasing' with a lease. The next sweep re-drives it: re-issuing
 * the credit replays the original wallet mutation (no double credit), then
 * finalizes. No work is lost and nothing is paid twice.
 *
 * MULTI-INSTANCE SAFETY
 * ---------------------
 * The claim is a DB CAS and the money guard is the DB-backed wallet authority's
 * businessKey idempotency. No in-memory lock is involved.
 */

const DEFAULT_LEASE_MS = 60 * 1000;
const DEFAULT_BATCH = 200;

export interface CreatorEarningsReleaseOptions {
  readonly leaseMs?: number;
  readonly limit?: number;
  readonly owner?: string;
  readonly now?: () => number;
}

export interface CreatorEarningsReleaseReport {
  readonly scanned: number;
  readonly released: number;
  readonly skipped: number; // claimed by another worker, or already released
}

type ReleaseOutcome = 'released' | 'skipped';

@Injectable()
export class CreatorEarningsReleaseService {
  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly wallets?: WalletService,
  ) {}

  /** Release every earnings entry whose hold has elapsed (plus crashed claims). */
  async releaseDue(
    options: CreatorEarningsReleaseOptions = {},
  ): Promise<CreatorEarningsReleaseReport> {
    const prisma = this.requirePrisma();
    const wallets = this.requireWallets();
    const now = options.now ?? (() => Date.now());
    const leaseMs = options.leaseMs ?? DEFAULT_LEASE_MS;
    const limit = options.limit ?? DEFAULT_BATCH;
    const owner = options.owner ?? `earnings-release:${process.pid}`;
    const nowDate = new Date(now());

    const candidates: any[] = await prisma.creatorEarningsEntry.findMany({
      where: {
        OR: [
          { status: 'pending', holdUntil: { lte: nowDate } },
          // Recover a claim abandoned by a crashed worker (lease expired).
          { status: 'releasing', releaseLeaseUntil: { lte: nowDate } },
        ],
      },
      orderBy: { holdUntil: 'asc' },
      take: limit,
    });

    let released = 0;
    let skipped = 0;
    for (const entry of candidates) {
      const outcome = await this.releaseOne(prisma, wallets, entry.id, {
        leaseMs,
        owner,
        now,
      });
      if (outcome === 'released') released += 1;
      else skipped += 1;
    }

    return Object.freeze({ scanned: candidates.length, released, skipped });
  }

  /**
   * Release a single earnings entry. Safe to call concurrently and repeatedly —
   * the CAS claim plus the wallet authority's businessKey idempotency guarantee
   * exactly-once crediting.
   */
  async releaseOne(
    prismaArg: any,
    walletsArg: WalletService,
    entryId: string,
    ctx: { leaseMs: number; owner: string; now: () => number },
  ): Promise<ReleaseOutcome> {
    const prisma = prismaArg ?? this.requirePrisma();
    const wallets = walletsArg ?? this.requireWallets();
    const nowMs = ctx.now();
    const leaseUntil = new Date(nowMs + ctx.leaseMs);

    // CAS claim: pending -> releasing, or re-acquire an expired releasing lease.
    const claimed = await prisma.creatorEarningsEntry.updateMany({
      where: {
        id: entryId,
        OR: [
          { status: 'pending' },
          { status: 'releasing', releaseLeaseUntil: { lte: new Date(nowMs) } },
        ],
      },
      data: {
        status: 'releasing',
        releaseLeaseOwner: ctx.owner,
        releaseLeaseUntil: leaseUntil,
        releaseAttempts: { increment: 1 },
      },
    });
    if (claimed.count !== 1) {
      return 'skipped'; // already released, or a live lease held by another worker
    }

    const entry = await prisma.creatorEarningsEntry.findUnique({ where: { id: entryId } });
    if (!entry) {
      return 'skipped';
    }

    const releaseReference = `earnings:${entryId}:release`;
    const creatorAmount = this.toNumber(entry.creatorAmount);
    const credit = await wallets.recordCredit({
      accountId: entry.recipientId,
      accountType: this.toWalletAccountType(entry.recipientType),
      amount: creatorAmount,
      currency: String(entry.currency ?? 'NGN'),
      reference: releaseReference,
      reason: 'payment_split',
      metadata: {
        creatorEarningsRelease: true,
        earningsId: entryId,
        tipId: entry.tipId,
      },
    });

    await prisma.creatorEarningsEntry.update({
      where: { id: entryId },
      data: {
        status: 'released',
        availableAt: new Date(nowMs),
        releasedAt: new Date(nowMs),
        releaseReference,
        releaseLedgerEntryId: credit.id,
        releaseLeaseOwner: null,
        releaseLeaseUntil: null,
      },
    });

    return 'released';
  }

  private toWalletAccountType(recipientType: unknown): WalletAccountType {
    return (String(recipientType) === 'professional' ? 'professional' : 'creator') as WalletAccountType;
  }

  private toNumber(value: unknown): number {
    if (value == null) return 0;
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  private requirePrisma(): any {
    if (!this.prisma) {
      throw new Error('CreatorEarningsReleaseService requires Prisma.');
    }
    return this.prisma as any;
  }

  private requireWallets(): WalletService {
    if (!this.wallets) {
      throw new Error('CreatorEarningsReleaseService requires WalletService.');
    }
    return this.wallets;
  }
}
