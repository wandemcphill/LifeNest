import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { WalletService } from '../wallet/wallet.service';
import { runWithTipIdempotencyLock } from './tip-reconciliation-lock';

/**
 * R4 — Tipping orphaned-debit reconciliation sweeper.
 *
 * THE WINDOW
 * ----------
 * `TippingService.sendAppreciation` moves money in three steps that are NOT one
 * transaction (the wallet durable store opens its own transaction per mutation):
 *   1. wallet sender debit   (`tip:<k>:sender_debit`)   — committed
 *   2. wallet platform credit(`tip:<k>:platform_fee`)   — committed
 *   3. Tip + CreatorEarningsEntry + idempotency record  — separate transaction
 *
 * A crash after (1) or (2) but before (3) leaves durable wallet ledger entries
 * with NO Tip row. The sender has been charged for an appreciation that never
 * materialised.
 *
 * THE FIX — REVERSE, DON'T RECONSTRUCT (the safer option)
 * -------------------------------------------------------
 * We REVERSE the money rather than reconstruct the tip:
 *   - reconstructing would require re-running recipient eligibility + content
 *     safety (the content may have become unsafe since), and fabricating
 *     receipts/audit/earnings from ledger metadata — high blast radius;
 *   - reversing is a pure money unwind: re-credit the sender the gross, debit the
 *     platform back its fee. Net zero. The sender simply wasn't charged for an
 *     incomplete tip — the correct outcome — and no domain state is invented.
 *
 * IDEMPOTENCY / CRASH / MULTI-INSTANCE SAFETY
 * -------------------------------------------
 * Two independent durable guards, either of which alone prevents a double refund:
 *   - the `TipReconciliation` row (unique businessKey = appreciation
 *     idempotencyKey) is an atomic claim with a lease; only one worker reverses,
 *     and a crashed worker's lease expires so a later sweep re-drives;
 *   - the actual money movement goes through `WalletService.recordCredit` /
 *     `recordDebit` with DETERMINISTIC references (`tip:<k>:sender_reversal`,
 *     `tip:<k>:platform_reversal`). The wallet durable store dedupes by business
 *     key, so re-issuing a reversal replays the original mutation — at most one
 *     credit and one debit ever commit, no matter how many workers or retries.
 *
 * No in-memory lock decides anything: the claim is a DB row, the money guard is
 * the DB-backed wallet authority.
 */

const PLATFORM_ACCOUNT_ID = 'platform:fees';
const DEFAULT_GRACE_MS = 5 * 60 * 1000; // 5 min: longer than any in-flight tip.
const DEFAULT_LEASE_MS = 60 * 1000;
const DEFAULT_BATCH = 200;

export interface TipReconciliationOptions {
  /** Only consider sender debits older than this (avoid racing an in-flight tip). */
  readonly graceMs?: number;
  /** Lease held on a reconciliation claim before another worker may take over. */
  readonly leaseMs?: number;
  /** Max debits scanned per sweep. */
  readonly limit?: number;
  /** Stable owner id for this worker/instance (for the lease). */
  readonly owner?: string;
  /** Injectable clock for deterministic tests. */
  readonly now?: () => number;
}

export interface TipReconciliationReport {
  readonly scanned: number;
  readonly reversed: number;
  readonly resolved: number; // a Tip turned up — nothing to do
  readonly skipped: number; // owned by another worker's live lease
}

type ReconcileOutcome = 'reversed' | 'resolved' | 'already' | 'skipped';

@Injectable()
export class TipReconciliationService {
  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly wallets?: WalletService,
  ) {}

  async sweep(options: TipReconciliationOptions = {}): Promise<TipReconciliationReport> {
    const prisma = this.requirePrisma();
    const wallets = this.requireWallets();
    const now = options.now ?? (() => Date.now());
    const graceMs = options.graceMs ?? DEFAULT_GRACE_MS;
    const leaseMs = options.leaseMs ?? DEFAULT_LEASE_MS;
    const limit = options.limit ?? DEFAULT_BATCH;
    const owner = options.owner ?? `tip-recon:${process.pid}`;
    const cutoff = new Date(now() - graceMs);

    const debits: any[] = await prisma.ledgerEntry.findMany({
      where: {
        reference: { contains: ':sender_debit' },
        createdAt: { lte: cutoff },
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });

    let reversed = 0;
    let resolved = 0;
    let skipped = 0;

    for (const debit of debits) {
      const outcome = await this.reconcileOne(prisma, wallets, debit, {
        leaseMs,
        owner,
        now,
      });
      if (outcome === 'reversed') reversed += 1;
      else if (outcome === 'resolved') resolved += 1;
      else if (outcome === 'skipped') skipped += 1;
    }

    return Object.freeze({ scanned: debits.length, reversed, resolved, skipped });
  }

  private async reconcileOne(
    prisma: any,
    wallets: WalletService,
    debit: any,
    ctx: { leaseMs: number; owner: string; now: () => number },
  ): Promise<ReconcileOutcome> {
    const meta = (debit.metadata ?? {}) as Record<string, unknown>;
    const businessKey = String(meta.idempotencyKey ?? '').trim();
    if (!businessKey) {
      // Cannot key the reversal safely — leave it for human review rather than
      // guess. (Should never happen: sendAppreciation always stamps the key.)
      return 'skipped';
    }

    // A completed Tip means the debit is legitimate; never reverse it.
    const tip = await prisma.tip.findUnique({ where: { idempotencyKey: businessKey } });
    if (tip) {
      await this.markResolved(prisma, businessKey);
      return 'resolved';
    }

    const senderId = String(meta.senderId ?? '').trim();
    const senderAccountType = String(meta.senderAccountType ?? 'customer');
    const currency = String(meta.currency ?? debit.currency ?? 'NGN');
    const grossAmount = this.toNumber(debit.amount);
    if (!senderId || grossAmount <= 0) {
      return 'skipped';
    }

    const claim = await this.claim(prisma, debit, businessKey, {
      senderId,
      currency,
      grossAmount,
      platformFee: this.toNumber(meta.platformFee),
      leaseMs: ctx.leaseMs,
      owner: ctx.owner,
      now: ctx.now,
    });
    if (claim.kind === 'skip') {
      return 'skipped'; // another worker holds a live lease
    }
    if (claim.kind === 'resolved') {
      // The SECOND tip-existence check (taken under the reconciliation lock) found a
      // Tip that completed since the first check — completion won the race. Never
      // reverse: that is the path that would leave a tip both reversed and accepted.
      return 'resolved';
    }
    if (claim.kind === 'already') {
      return 'already';
    }

    // 1) Re-credit the sender the full gross debit (idempotent by reference).
    const senderReversalReference = `tip:${businessKey}:sender_reversal`;
    await wallets.recordCredit({
      accountId: senderId,
      accountType: senderAccountType as any,
      amount: grossAmount,
      currency,
      reference: senderReversalReference,
      reason: 'refund',
      metadata: {
        reconciliation: 'tip_orphaned_debit_reversal',
        idempotencyKey: businessKey,
        reversedDebitReference: meta.originalReference ?? debit.reference,
      },
    });

    // 2) Unwind the platform fee credit ONLY if it actually committed (a crash
    //    between step 1 and step 2 of sendAppreciation leaves no platform credit).
    const platformCredit = await this.findPlatformCredit(prisma, businessKey);
    let platformReversalReference: string | undefined;
    if (platformCredit) {
      platformReversalReference = `tip:${businessKey}:platform_reversal`;
      await wallets.recordDebit({
        accountId: PLATFORM_ACCOUNT_ID,
        accountType: 'platform' as any,
        amount: this.toNumber(platformCredit.amount),
        currency,
        reference: platformReversalReference,
        reason: 'refund',
        metadata: {
          reconciliation: 'tip_orphaned_platform_fee_reversal',
          idempotencyKey: businessKey,
        },
      });
    }

    // 3) Mark the claim reversed (and release the lease).
    await prisma.tipReconciliation.update({
      where: { businessKey },
      data: {
        status: 'reversed',
        reversedAt: new Date(ctx.now()),
        senderReversalReference,
        platformReversalReference: platformReversalReference ?? null,
        leaseOwner: null,
        leaseUntil: null,
      },
    });

    return 'reversed';
  }

  /**
   * Atomic, lease-based claim, taken UNDER the per-idempotencyKey reconciliation
   * lock (process chain + Postgres advisory lock). Inside the lock it performs a
   * SECOND Tip-existence check: if a Tip materialised since the first (unlocked)
   * check, completion won the race and we must NOT reverse — the single guard that
   * closes M-1 (a tip can never be both reversed and accepted). Crash-safe: an
   * expired lease (crashed owner) is re-acquired; a marker already 'reversed' or
   * 'resolved' short-circuits.
   */
  private async claim(
    prisma: any,
    debit: any,
    businessKey: string,
    info: {
      senderId: string;
      currency: string;
      grossAmount: number;
      platformFee: number;
      leaseMs: number;
      owner: string;
      now: () => number;
    },
  ): Promise<{ kind: 'claimed' | 'already' | 'resolved' | 'skip' }> {
    const reference = String(
      (debit.metadata?.originalReference ?? debit.reference) || debit.reference,
    );

    return runWithTipIdempotencyLock(prisma, businessKey, async (tx) => {
      const nowMs = info.now();
      const leaseUntil = new Date(nowMs + info.leaseMs);

      // SECOND Tip check — now serialized against sendAppreciation. A Tip here means
      // the appreciation completed; reversing it would double-pay. Stand down.
      const racedTip = await tx.tip.findUnique({ where: { idempotencyKey: businessKey } });
      if (racedTip) {
        await this.ensureResolvedMarker(tx, businessKey, info, reference);
        return { kind: 'resolved' as const };
      }

      const existing = await tx.tipReconciliation.findUnique({ where: { businessKey } });
      if (existing) {
        if (existing.status === 'reversed') {
          return { kind: 'already' as const };
        }
        if (existing.status === 'resolved') {
          return { kind: 'resolved' as const };
        }
        // status 'reversing' — owned by another worker unless its lease expired.
        const expired =
          !existing.leaseUntil || new Date(existing.leaseUntil).getTime() <= nowMs;
        if (!expired) {
          return { kind: 'skip' as const };
        }
        const reclaimed = await tx.tipReconciliation.updateMany({
          where: {
            businessKey,
            status: 'reversing',
            OR: [{ leaseUntil: null }, { leaseUntil: { lte: new Date(nowMs) } }],
          },
          data: { leaseOwner: info.owner, leaseUntil },
        });
        return reclaimed.count === 1
          ? { kind: 'claimed' as const }
          : { kind: 'skip' as const };
      }

      // No marker yet — create the reversing claim. Under the lock this cannot race;
      // the unique-violation catch is defence-in-depth only.
      try {
        await tx.tipReconciliation.create({
          data: {
            businessKey,
            senderId: info.senderId,
            reference,
            grossAmount: info.grossAmount,
            platformFee: info.platformFee,
            currency: info.currency,
            status: 'reversing',
            leaseOwner: info.owner,
            leaseUntil,
          },
        });
        return { kind: 'claimed' as const };
      } catch (error) {
        if (!this.isUniqueViolation(error)) {
          throw error;
        }
        return { kind: 'skip' as const };
      }
    });
  }

  /**
   * Record a 'resolved' marker when a Tip turned up (so the no-op is auditable and
   * future completion sees a non-blocking status). Never overwrites a 'reversed'
   * marker — that would mask a genuine inconsistency.
   */
  private async ensureResolvedMarker(
    tx: any,
    businessKey: string,
    info: { senderId: string; currency: string; grossAmount: number; platformFee: number },
    reference: string,
  ): Promise<void> {
    const existing = await tx.tipReconciliation.findUnique({ where: { businessKey } });
    if (existing) {
      if (existing.status === 'reversing') {
        await tx.tipReconciliation
          .update({
            where: { businessKey },
            data: { status: 'resolved', leaseOwner: null, leaseUntil: null },
          })
          .catch(() => undefined);
      }
      return;
    }
    await tx.tipReconciliation
      .create({
        data: {
          businessKey,
          senderId: info.senderId,
          reference,
          grossAmount: info.grossAmount,
          platformFee: info.platformFee,
          currency: info.currency,
          status: 'resolved',
        },
      })
      .catch(() => undefined);
  }

  private async markResolved(prisma: any, businessKey: string): Promise<void> {
    const existing = await prisma.tipReconciliation.findUnique({ where: { businessKey } });
    if (!existing || existing.status === 'reversed' || existing.status === 'resolved') {
      return;
    }
    await prisma.tipReconciliation
      .update({ where: { businessKey }, data: { status: 'resolved', leaseOwner: null, leaseUntil: null } })
      .catch(() => undefined);
  }

  private async findPlatformCredit(prisma: any, businessKey: string): Promise<any> {
    if (typeof prisma.ledgerEntry.findFirst === 'function') {
      return prisma.ledgerEntry.findFirst({
        where: { reference: { contains: `tip:${businessKey}:platform_fee` } },
      });
    }
    const rows: any[] = await prisma.ledgerEntry.findMany({
      where: { reference: { contains: `tip:${businessKey}:platform_fee` } },
    });
    return rows[0];
  }

  private toNumber(value: unknown): number {
    if (value == null) return 0;
    const n = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  private isUniqueViolation(error: unknown): boolean {
    return (
      !!error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    );
  }

  private requirePrisma(): any {
    if (!this.prisma) {
      throw new Error('TipReconciliationService requires Prisma to scan the durable ledger.');
    }
    return this.prisma as any;
  }

  private requireWallets(): WalletService {
    if (!this.wallets) {
      throw new Error('TipReconciliationService requires WalletService to reverse money.');
    }
    return this.wallets;
  }
}
