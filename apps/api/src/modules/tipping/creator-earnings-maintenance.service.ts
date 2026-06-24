import { Injectable, Optional } from '@nestjs/common';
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

export interface CreatorEarningsMaintenanceResult {
  readonly jobKind: CreatorEarningsMaintenanceJobKind;
  readonly release?: CreatorEarningsReleaseReport;
  readonly reconciliation?: TipReconciliationReport;
}

@Injectable()
export class CreatorEarningsMaintenanceService {
  constructor(
    @Optional() private readonly release?: CreatorEarningsReleaseService,
    @Optional() private readonly reconciliation?: TipReconciliationService,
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

    return Object.freeze({ jobKind, release, reconciliation });
  }
}
