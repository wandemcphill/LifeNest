import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { SubscriptionService } from './subscription.service';

/**
 * Phase 9 — auto-expire cron. Periodically expires subscriptions past their
 * renewal date. Enabled with SUBSCRIPTION_EXPIRY_ENABLED=true and intended to run
 * on the scheduler role only (LIFENEST_QUEUE_RUNTIME_ROLE includes scheduler/all).
 * Interval is SUBSCRIPTION_EXPIRY_INTERVAL_MS (default 5 min).
 */
@Injectable()
export class SubscriptionExpiryScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SubscriptionExpiryScheduler.name);
  private timer?: ReturnType<typeof setInterval>;

  constructor(private readonly subscriptions: SubscriptionService) {}

  onModuleInit(): void {
    if (!this.isEnabled() || !this.isSchedulerRole()) {
      return;
    }
    const intervalMs = Number(process.env.SUBSCRIPTION_EXPIRY_INTERVAL_MS ?? 5 * 60_000);
    this.timer = setInterval(() => {
      void this.runOnce();
    }, intervalMs);
    // Don't keep the event loop alive solely for this timer.
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  async runOnce(): Promise<void> {
    try {
      const result = await this.subscriptions.expireDueSubscriptions();
      if (result.expired > 0) {
        this.logger.log(`Expired ${result.expired} subscription(s).`);
      }
    } catch (error) {
      this.logger.error(`Subscription expiry run failed: ${error instanceof Error ? error.message : error}`);
    }
  }

  private isEnabled(): boolean {
    return ['1', 'true', 'yes', 'on'].includes((process.env.SUBSCRIPTION_EXPIRY_ENABLED ?? '').toLowerCase());
  }

  private isSchedulerRole(): boolean {
    const roles = (process.env.LIFENEST_QUEUE_RUNTIME_ROLE ?? 'worker,scheduler').toLowerCase();
    return roles.includes('scheduler') || roles.includes('all');
  }
}
