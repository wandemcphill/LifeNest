import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { PlatformPayoutService } from '../payments/platform-payout.service';
import { TreasuryService } from './treasury.service';

/**
 * Optional automatic treasury sweep. When PLATFORM_SWEEP_ENABLED is truthy and
 * the available platform:fees balance is at or above PLATFORM_SWEEP_THRESHOLD,
 * the surplus above the threshold is withdrawn to the configured platform bank
 * account via the same authoritative PlatformPayoutService (atomic debit +
 * provider transfer + webhook reconciliation). Default OFF.
 *
 * Env:
 *   PLATFORM_SWEEP_ENABLED   (default false)
 *   PLATFORM_SWEEP_THRESHOLD (NGN, default 1000000)
 *   PLATFORM_SWEEP_INTERVAL  (e.g. "24h", "30m", "900s"; default 24h)
 *   PLATFORM_SWEEP_BANK_CODE / PLATFORM_SWEEP_ACCOUNT_NUMBER / PLATFORM_SWEEP_ACCOUNT_NAME
 *   PLATFORM_SWEEP_PROVIDER   (paystack | korapay)
 *   PLATFORM_SWEEP_ADMIN_ID   (actor recorded on the payout)
 */
@Injectable()
export class TreasurySweepScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(TreasurySweepScheduler.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly treasury: TreasuryService,
    @Optional() private readonly platformPayouts?: PlatformPayoutService,
  ) {}

  onModuleInit(): void {
    if (!this.isEnabled() || !this.isSchedulerRole()) {
      return;
    }
    this.timer = setInterval(() => {
      void this.runOnce();
    }, this.intervalMs());
    this.timer.unref?.();
    this.logger.log('Treasury auto-sweep enabled.');
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  /** Returns the swept amount (0 when below threshold or not configured). */
  async runOnce(): Promise<number> {
    const threshold = this.threshold();
    const snapshot = this.treasury.getSnapshot('NGN');
    const surplus = round2(snapshot.availableBalance - threshold);
    if (surplus <= 0) {
      return 0;
    }
    const destination = this.destination();
    if (!destination || !this.platformPayouts) {
      this.logger.warn('Treasury sweep skipped: no platform bank destination configured.');
      return 0;
    }
    try {
      await this.platformPayouts.withdraw({
        amount: surplus,
        currency: 'NGN',
        provider: this.provider(),
        adminId: process.env.PLATFORM_SWEEP_ADMIN_ID || 'platform:auto-sweep',
        destination,
        metadata: { source: 'treasury_auto_sweep', threshold },
      });
      this.logger.log(`Treasury sweep withdrew ${surplus} NGN above threshold ${threshold}.`);
      return surplus;
    } catch (error) {
      this.logger.error(`Treasury sweep failed: ${error instanceof Error ? error.message : error}`);
      return 0;
    }
  }

  private destination():
    | { accountNumber: string; bankCode: string; accountName?: string }
    | undefined {
    const accountNumber = (process.env.PLATFORM_SWEEP_ACCOUNT_NUMBER || '').trim();
    const bankCode = (process.env.PLATFORM_SWEEP_BANK_CODE || '').trim();
    if (!accountNumber || !bankCode) {
      return undefined;
    }
    const accountName = (process.env.PLATFORM_SWEEP_ACCOUNT_NAME || '').trim();
    return { accountNumber, bankCode, ...(accountName ? { accountName } : {}) };
  }

  private provider(): 'paystack' | 'korapay' {
    return (process.env.PLATFORM_SWEEP_PROVIDER || '').trim().toLowerCase() === 'korapay'
      ? 'korapay'
      : 'paystack';
  }

  private threshold(): number {
    const parsed = Number(process.env.PLATFORM_SWEEP_THRESHOLD);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 1_000_000;
  }

  /** Parses "24h" / "30m" / "900s" / raw ms into milliseconds (default 24h). */
  intervalMs(): number {
    const raw = (process.env.PLATFORM_SWEEP_INTERVAL || '').trim().toLowerCase();
    const match = /^(\d+)(ms|s|m|h)?$/.exec(raw);
    if (!match) {
      return 24 * 60 * 60_000;
    }
    const value = Number(match[1]);
    switch (match[2]) {
      case 'h':
        return value * 60 * 60_000;
      case 'm':
        return value * 60_000;
      case 's':
        return value * 1_000;
      case 'ms':
        return value;
      default:
        return value; // bare number → ms
    }
  }

  isEnabled(): boolean {
    return ['1', 'true', 'yes', 'on'].includes((process.env.PLATFORM_SWEEP_ENABLED ?? '').toLowerCase());
  }

  private isSchedulerRole(): boolean {
    const roles = (process.env.LIFENEST_QUEUE_RUNTIME_ROLE ?? 'worker,scheduler').toLowerCase();
    return roles.includes('scheduler') || roles.includes('all');
  }
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
