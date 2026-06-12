
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { normalizeAuthRole } from '../../common/auth/roles';

export type SubscriptionStatus = 'pending_payment' | 'active' | 'cancelled' | 'expired';
export type SubscriptionPlanType = 'creator_membership' | 'replay_course' | 'storefront';

/**
 * The authenticated principal performing a subscription action. Identity MUST be
 * derived from JWT claims by the controller (`@CurrentUser()`), never from the
 * request body/query/params. The service treats `actor.id` as the only trusted
 * identity and refuses to act on any client-supplied identity that does not match
 * it, unless the actor is an admin.
 */
export interface SubscriptionActor {
  readonly id: string;
  readonly role?: string;
}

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

export interface SubscribeInput {
  userId?: string;
  creatorId?: string;
  storefrontId?: string;
  replayCourseId?: string;
  planType?: SubscriptionPlanType;
  tier?: SubscriptionRecord['tier'];
  amount?: number;
  currency?: string;
  status?: SubscriptionStatus;
}

export interface SubscriptionListFilter {
  userId?: string;
  creatorId?: string;
  status?: SubscriptionStatus;
}

export interface CheckAccessInput {
  userId?: string;
  creatorId?: string;
  replayCourseId?: string;
  storefrontId?: string;
}

@Injectable()
export class SubscriptionService {
  private readonly subscriptions = new Map<string, SubscriptionRecord>();

  /**
   * Create a subscription. A non-admin actor may only subscribe as themselves;
   * the trusted JWT identity overrides/validates any client-supplied `userId`.
   */
  subscribe(input: SubscribeInput, actor: SubscriptionActor): SubscriptionRecord {
    const principal = this.assertActor(actor);
    const request: SubscribeInput = { ...(input || {}) };

    if (this.isAdmin(principal)) {
      if (!request.userId) {
        throw new BadRequestException('Subscription userId is required.');
      }
    } else {
      // Identity is taken from the JWT, never trusted from the body.
      if (request.userId && request.userId !== principal.id) {
        throw new ForbiddenException('You can only manage your own subscriptions.');
      }
      request.userId = principal.id;
    }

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

  /**
   * List subscriptions, always scoped to the authenticated actor:
   * - admin: may query any `userId`/`creatorId`.
   * - creator self-view (`creatorId === actor.id`): own subscriber list.
   * - otherwise: pinned to the actor's own subscriptions (`userId = actor.id`).
   * Any explicit cross-user request by a non-admin is rejected.
   */
  listSubscriptions(
    filter: SubscriptionListFilter = {},
    actor: SubscriptionActor,
  ): SubscriptionRecord[] {
    const principal = this.assertActor(actor);
    const scoped = this.resolveListScope(filter, principal);

    return Array.from(this.subscriptions.values())
      .filter((subscription) => !scoped.userId || subscription.userId === scoped.userId)
      .filter((subscription) => !scoped.creatorId || subscription.creatorId === scoped.creatorId)
      .filter((subscription) => !scoped.status || subscription.status === scoped.status)
      .map((subscription) => this.cloneSubscription(subscription));
  }

  /**
   * Cancel a subscription. Only the owner or an admin may cancel it.
   */
  cancelSubscription(subscriptionId: string, actor: SubscriptionActor) {
    const principal = this.assertActor(actor);
    const subscription = this.requireSubscription(subscriptionId);

    if (!this.isAdmin(principal) && subscription.userId !== principal.id) {
      throw new ForbiddenException('You can only cancel your own subscriptions.');
    }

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

  /**
   * Check entitlement. A non-admin actor may only check their own access; the
   * trusted JWT identity overrides/validates any client-supplied `userId`.
   */
  checkAccess(input: CheckAccessInput, actor: SubscriptionActor) {
    const principal = this.assertActor(actor);
    const request: CheckAccessInput = { ...(input || {}) };

    if (!this.isAdmin(principal)) {
      if (request.userId && request.userId !== principal.id) {
        throw new ForbiddenException('You can only check your own access.');
      }
      request.userId = principal.id;
    }

    const subscription = Array.from(this.subscriptions.values()).find((candidate) => {
      return (
        candidate.userId === request.userId &&
        candidate.status === 'active' &&
        (!request.creatorId || candidate.creatorId === request.creatorId) &&
        (!request.replayCourseId || candidate.replayCourseId === request.replayCourseId) &&
        (!request.storefrontId || candidate.storefrontId === request.storefrontId)
      );
    });

    return {
      userId: request.userId,
      accessGranted: Boolean(subscription?.accessGranted),
      subscriptionId: subscription?.id,
      planType: subscription?.planType,
      tier: subscription?.tier,
    };
  }

  /**
   * Creator revenue analytics. A non-admin actor may only see revenue for their
   * own creator account; an admin may query any creator (or all when omitted).
   */
  revenueSummary(creatorId: string | undefined, actor: SubscriptionActor) {
    const principal = this.assertActor(actor);
    let scopedCreatorId = creatorId;

    if (!this.isAdmin(principal)) {
      if (creatorId && creatorId !== principal.id) {
        throw new ForbiddenException('You can only view your own creator revenue.');
      }
      scopedCreatorId = principal.id;
    }

    const activeSubscriptions = Array.from(this.subscriptions.values())
      .filter((subscription) => !scopedCreatorId || subscription.creatorId === scopedCreatorId)
      .filter((subscription) => subscription.status === 'active')
      .map((subscription) => this.cloneSubscription(subscription));

    return {
      creatorId: scopedCreatorId,
      activeSubscriptions: activeSubscriptions.length,
      grossAmount: this.sum(activeSubscriptions.map((item) => item.amount)),
      platformAmount: this.sum(activeSubscriptions.map((item) => item.platformAmount)),
      creatorAmount: this.sum(activeSubscriptions.map((item) => item.creatorAmount)),
      split: '40/60',
    };
  }

  private resolveListScope(
    filter: SubscriptionListFilter,
    principal: SubscriptionActor,
  ): SubscriptionListFilter {
    if (this.isAdmin(principal)) {
      return { ...filter };
    }

    // A non-admin may never read another user's subscription rows.
    if (filter.userId && filter.userId !== principal.id) {
      throw new ForbiddenException('You can only view your own subscriptions.');
    }

    // Creator self-view: the actor is listing subscribers to their own creator
    // account. Scope strictly by that creatorId.
    if (filter.creatorId && filter.creatorId === principal.id) {
      return { creatorId: principal.id, status: filter.status };
    }

    // Default: the actor's own subscriptions, optionally narrowed by creatorId.
    return {
      userId: principal.id,
      creatorId: filter.creatorId,
      status: filter.status,
    };
  }

  private isAdmin(actor: SubscriptionActor): boolean {
    return normalizeAuthRole(actor.role) === 'admin';
  }

  private assertActor(actor: SubscriptionActor | undefined): SubscriptionActor {
    if (!actor || !actor.id) {
      throw new ForbiddenException('Authentication is required.');
    }

    return actor;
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
