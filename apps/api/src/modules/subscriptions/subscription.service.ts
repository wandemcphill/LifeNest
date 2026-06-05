
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

export type SubscriptionStatus = 'pending_payment' | 'active' | 'cancelled' | 'expired';
export type SubscriptionPlanType = 'creator_membership' | 'replay_course' | 'storefront';

export interface SubscriptionRecord {
  id: string;
  userId: string;
  creatorId?: string;
  storefrontId?: string;
  replayCourseId?: string;
  planType: SubscriptionPlanType;
  tier: 'monthly' | 'quarterly' | 'annual' | 'course';
  amount: number;
  currency: string;
  status: SubscriptionStatus;
  accessGranted: boolean;
  platformAmount: number;
  creatorAmount: number;
  platformPercentage: 40;
  creatorPercentage: 60;
  startedAt: string;
  renewsAt?: string;
  cancelledAt?: string;
}

@Injectable()
export class SubscriptionService {
  private readonly subscriptions = new Map<string, SubscriptionRecord>();

  subscribe(input: {
    userId?: string;
    creatorId?: string;
    storefrontId?: string;
    replayCourseId?: string;
    planType?: SubscriptionPlanType;
    tier?: SubscriptionRecord['tier'];
    amount?: number;
    currency?: string;
    status?: SubscriptionStatus;
  }): SubscriptionRecord;
  subscribe(userId: string, creatorId: string): SubscriptionRecord;
  subscribe(
    input: string | {
      userId?: string;
      creatorId?: string;
      storefrontId?: string;
      replayCourseId?: string;
      planType?: SubscriptionPlanType;
      tier?: SubscriptionRecord['tier'];
      amount?: number;
      currency?: string;
      status?: SubscriptionStatus;
    },
    creatorId?: string,
  ) {
    const request =
      typeof input === 'string'
        ? { userId: input, creatorId, planType: 'creator_membership' as const }
        : input || {};
    const amount = this.roundMoney(request.amount ?? 0);
    const status = request.status || 'active';

    if (!request.userId) {
      throw new BadRequestException('Subscription userId is required.');
    }

    if (amount < 0) {
      throw new BadRequestException('Subscription amount cannot be negative.');
    }

    if (!request.creatorId && !request.storefrontId && !request.replayCourseId) {
      throw new BadRequestException('Subscription target is required.');
    }

    const split = this.calculateSplit(amount);
    const startedAt = new Date().toISOString();
    const subscription: SubscriptionRecord = {
      id: `subscription-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      userId: request.userId,
      creatorId: request.creatorId,
      storefrontId: request.storefrontId,
      replayCourseId: request.replayCourseId,
      planType: request.planType || this.inferPlanType(request),
      tier: request.tier || (request.replayCourseId ? 'course' : 'monthly'),
      amount,
      currency: (request.currency || 'NGN').toUpperCase(),
      status,
      accessGranted: status === 'active',
      platformAmount: split.platformAmount,
      creatorAmount: split.creatorAmount,
      platformPercentage: 40,
      creatorPercentage: 60,
      startedAt,
      renewsAt: request.tier === 'course' ? undefined : this.addDays(startedAt, 30),
    };

    this.subscriptions.set(subscription.id, subscription);
    return this.cloneSubscription(subscription);
  }

  listSubscriptions(filter: {
    userId?: string;
    creatorId?: string;
    status?: SubscriptionStatus;
  } = {}) {
    return Array.from(this.subscriptions.values())
      .filter((subscription) => !filter.userId || subscription.userId === filter.userId)
      .filter((subscription) => !filter.creatorId || subscription.creatorId === filter.creatorId)
      .filter((subscription) => !filter.status || subscription.status === filter.status)
      .map((subscription) => this.cloneSubscription(subscription));
  }

  cancelSubscription(subscriptionId: string) {
    const subscription = this.requireSubscription(subscriptionId);

    if (subscription.status === 'cancelled') {
      return this.cloneSubscription(subscription);
    }

    const updated: SubscriptionRecord = {
      ...subscription,
      status: 'cancelled',
      accessGranted: false,
      cancelledAt: new Date().toISOString(),
    };

    this.subscriptions.set(subscriptionId, updated);
    return this.cloneSubscription(updated);
  }

  checkAccess(input: {
    userId?: string;
    creatorId?: string;
    replayCourseId?: string;
    storefrontId?: string;
  }) {
    const subscription = Array.from(this.subscriptions.values()).find((candidate) => {
      return (
        candidate.userId === input.userId &&
        candidate.status === 'active' &&
        (!input.creatorId || candidate.creatorId === input.creatorId) &&
        (!input.replayCourseId || candidate.replayCourseId === input.replayCourseId) &&
        (!input.storefrontId || candidate.storefrontId === input.storefrontId)
      );
    });

    return {
      userId: input.userId,
      accessGranted: Boolean(subscription?.accessGranted),
      subscriptionId: subscription?.id,
      planType: subscription?.planType,
      tier: subscription?.tier,
    };
  }

  revenueSummary(creatorId?: string) {
    const activeSubscriptions = this.listSubscriptions({
      creatorId,
      status: 'active',
    });

    return {
      creatorId,
      activeSubscriptions: activeSubscriptions.length,
      grossAmount: this.sum(activeSubscriptions.map((item) => item.amount)),
      platformAmount: this.sum(activeSubscriptions.map((item) => item.platformAmount)),
      creatorAmount: this.sum(activeSubscriptions.map((item) => item.creatorAmount)),
      split: '40/60',
    };
  }

  private calculateSplit(amount: number) {
    const platformAmount = this.roundMoney(amount * 0.4);
    return {
      platformAmount,
      creatorAmount: this.roundMoney(amount - platformAmount),
    };
  }

  private inferPlanType(input: {
    storefrontId?: string;
    replayCourseId?: string;
  }): SubscriptionPlanType {
    if (input.storefrontId) {
      return 'storefront';
    }

    if (input.replayCourseId) {
      return 'replay_course';
    }

    return 'creator_membership';
  }

  private requireSubscription(subscriptionId: string) {
    const subscription = this.subscriptions.get(subscriptionId);

    if (!subscription) {
      throw new NotFoundException('Subscription was not found.');
    }

    return subscription;
  }

  private addDays(isoTimestamp: string, days: number) {
    return new Date(Date.parse(isoTimestamp) + days * 24 * 60 * 60 * 1000).toISOString();
  }

  private sum(values: number[]) {
    return this.roundMoney(values.reduce((total, value) => total + value, 0));
  }

  private roundMoney(amount: number) {
    return Math.round(amount * 100) / 100;
  }

  private cloneSubscription(subscription: SubscriptionRecord): SubscriptionRecord {
    return { ...subscription };
  }
}
