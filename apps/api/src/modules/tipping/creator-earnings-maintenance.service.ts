import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { emitAlert } from '../../common/observability/alerting';
import {
  CreatorEarningsReleaseService,
  type CreatorEarningsReleaseReport,
} from './creator-earnings-release.service';
import {
  TipReconciliationService,
  type TipReconciliationReport,
} from './tip-reconciliation.service';
import type { CreatorEarningsMaintenanceJobKind } from '../redis/queue-contracts';

/**
 * Tick logic for the periodic creator-earnings maintenance job (R4 + R5 wiring).
 *
 * A single, idempotent, multi-instance-safe pass that:
 *   - releases due creator earnings to creator wallets (R5), and
 *   - reverses orphaned tip debits left by a crash before the Tip row landed (R4).
 *
 * The BullMQ scheduler (creator-earnings-maintenance.module) drives this on a
 * repeating interval; the saga logic itself lives in the two services below and is
 * NOT changed here — this only sequences and parameterises the periodic call.
 */

const DEFAULT_TIP_RECON_GRACE_MS = 5 * 60 * 1000;
const DEFAULT_STRANDED_EARNINGS_MINUTES = 30;
const DEFAULT_STRANDED_ALERT_INTERVAL_MS = 60 * 60 * 1000; // page at most hourly per process

export interface StrandedEarningsCheck {
  readonly strandedCount: number;
  readonly thresholdMinutes: number;
  readonly alerted: boolean;
}

export interface CreatorEarningsMaintenanceResult {
  readonly jobKind: CreatorEarningsMaintenanceJobKind;
  readonly release?: CreatorEarningsReleaseReport;
  readonly reconciliation?: TipReconciliationReport;
  readonly stranded?: StrandedEarningsCheck;
}

@Injectable()
export class CreatorEarningsMaintenanceService {
  /**
   * Last time THIS process paged about stranded earnings. The tick runs every
   * couple of minutes, so we throttle the webhook to avoid alert storms while
   * still re-firing periodically until the backlog clears.
   */
  private lastStrandedAlertAtMs = 0;

  constructor(
    @Optional() private readonly release?: CreatorEarningsReleaseService,
    @Optional() private readonly reconciliation?: TipReconciliationService,
    @Optional() private readonly prisma?: PrismaService,
  ) {}

  /**
   * Grace window for the reconciliation sweep, from env. A debit younger than this
   * is skipped so an in-flight tip is never reversed mid-flight.
   */
  tipReconciliationGraceMs(): number {
    const raw = Number(process.env.TIP_RECON_GRACE_MS);
    return Number.isFinite(raw) && raw >= 0 ? raw : DEFAULT_TIP_RECON_GRACE_MS;
  }

  async runMaintenance(
    jobKind: CreatorEarningsMaintenanceJobKind = 'full_sweep',
    options: { now?: () => number } = {},
  ): Promise<CreatorEarningsMaintenanceResult> {
    const now = options.now;

    let release: CreatorEarningsReleaseReport | undefined;
    if (jobKind === 'full_sweep' || jobKind === 'release_due_earnings') {
      release = await this.release?.releaseDue({ ...(now ? { now } : {}) });
    }

    let reconciliation: TipReconciliationReport | undefined;
    if (jobKind === 'full_sweep' || jobKind === 'reconcile_orphaned_tips') {
      reconciliation = await this.reconciliation?.sweep({
        graceMs: this.tipReconciliationGraceMs(),
        ...(now ? { now } : {}),
      });
    }

    // Chain-liveness watchdog: after attempting to release, page if any earnings
    // remain stranded past their hold. This catches a stalled maintenance chain
    // (dead-lettered job, wedged processor) that /api/ready cannot see, since it
    // only proves a worker is attached — not that the tick is firing.
    const stranded =
      jobKind === 'full_sweep' || jobKind === 'release_due_earnings'
        ? await this.checkStrandedEarnings(now)
        : undefined;

    return Object.freeze({ jobKind, release, reconciliation, stranded });
  }

  /** Minutes past `holdUntil` after which an unreleased entry is "stranded". */
  strandedEarningsThresholdMinutes(): number {
    const raw = Number(process.env.OBSERVABILITY_STRANDED_EARNINGS_MINUTES);
    return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_STRANDED_EARNINGS_MINUTES;
  }

  private strandedAlertIntervalMs(): number {
    const raw = Number(process.env.STRANDED_EARNINGS_ALERT_INTERVAL_MS);
    return Number.isFinite(raw) && raw >= 0 ? raw : DEFAULT_STRANDED_ALERT_INTERVAL_MS;
  }

  /**
   * Count earnings whose hold elapsed more than the threshold ago but are still
   * pending/releasing, and page (throttled) when any exist. Read-only and fully
   * fail-safe: a missing store or query error never disturbs the maintenance tick.
   */
  async checkStrandedEarnings(
    nowFn?: () => number,
  ): Promise<StrandedEarningsCheck | undefined> {
    const model = (this.prisma as any)?.creatorEarningsEntry;
    if (!model?.count) {
      return undefined;
    }

    const thresholdMinutes = this.strandedEarningsThresholdMinutes();
    const nowMs = (nowFn ?? (() => Date.now()))();
    const cutoff = new Date(nowMs - thresholdMinutes * 60_000);

    let strandedCount = 0;
    try {
      strandedCount = await model.count({
        where: {
          status: { in: ['pending', 'releasing'] },
          holdUntil: { lte: cutoff },
        },
      });
    } catch {
      return undefined;
    }

    if (strandedCount <= 0) {
      return Object.freeze({ strandedCount: 0, thresholdMinutes, alerted: false });
    }

    const intervalMs = this.strandedAlertIntervalMs();
    const due = nowMs - this.lastStrandedAlertAtMs >= intervalMs;
    if (due) {
      this.lastStrandedAlertAtMs = nowMs;
      await emitAlert({
        service: 'lifenest-worker',
        event: 'creator_earnings_maintenance_stranded',
        severity: 'warning',
        context: {
          strandedCount,
          thresholdMinutes,
          runbook:
            'docs/OPS_RUNBOOKS.md#stranded-creator-earnings-and-maintenance-chain-stall',
          hint: 'creator earnings past hold are unreleased; verify the maintenance chain is firing',
        },
      }).catch(() => undefined);
    }

    return Object.freeze({ strandedCount, thresholdMinutes, alerted: due });
  }
}
