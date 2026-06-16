
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { normalizeAuthRole } from '../../common/auth/roles';
import {
  InMemorySubscriptionDurableStore,
  type SubscriptionDurableStore,
} from './subscription-durable-store';
import { SUBSCRIPTION_DURABLE_STORE } from './subscription-durable-store.token';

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
  /**
   * Durable persistence authority for subscription rows. When no store is bound
   * (single-process / tests with no shared store) the service owns a private
   * in-memory store, preserving the prior single-instance behaviour. When a
   * shared store is bound (production Prisma table, or a shared in-memory store
   * across instances in a test) subscriptions survive restart and are visible
   * across every API instance.
   */
  private readonly store: SubscriptionDurableStore;

  constructor(
    @Optional()
    @Inject(SUBSCRIPTION_DURABLE_STORE)
    store?: SubscriptionDurableStore,
  ) {
    this.store = store ?? new InMemorySubscriptionDurableStore();
  }

  /**
   * Create a subscription. A non-admin actor may only subscribe as themselves;
   * the trusted JWT identity overrides/validates any client-supplied `userId`.
   */
  async subscribe(input: SubscribeInput, actor: SubscriptionActor): Promise<SubscriptionRecord> {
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

    return this.store.create(subscription);
  }

  /**
   * List subscriptions, always scoped to the authenticated actor:
   * - admin: may query any `userId`/`creatorId`.
   * - creator self-view (`creatorId === actor.id`): own subscriber list.
   * - otherwise: pinned to the actor's own subscriptions (`userId = actor.id`).
   * Any explicit cross-user request by a non-admin is rejected.
   */
  async listSubscriptions(
    filter: SubscriptionListFilter = {},
    actor: SubscriptionActor,
  ): Promise<SubscriptionRecord[]> {
    const principal = this.assertActor(actor);
    const scoped = this.resolveListScope(filter, principal);

    return this.store.list({
      userId: scoped.userId,
      creatorId: scoped.creatorId,
      status: scoped.status,
    });
  }

  /**
   * Creator view of their active subscribers, with expiry (renewsAt) dates. Only
   * the creator themselves or an admin may view a creator's subscriber roster.
   */
  async listActiveSubscribers(creatorId: string, actor: SubscriptionActor) {
    const principal = this.assertActor(actor);
    const scopedCreatorId = creatorId || (this.isAdmin(principal) ? undefined : principal.id);
    if (!this.isAdmin(principal) && scopedCreatorId !== principal.id) {
      throw new ForbiddenException('You can only view your own subscribers.');
    }

    const active = await this.store.list({ status: 'active', creatorId: scopedCreatorId });
    return active.map((sub) => ({
      subscriptionId: sub.id,
      userId: sub.userId,
      tier: sub.tier,
      planType: sub.planType,
      startedAt: sub.startedAt,
      expiresAt: sub.renewsAt,
      accessGranted: sub.accessGranted,
    }));
  }

  /**
   * Verify whether a specific user is an active, access-granted subscriber of a
   * creator — used to confirm subscribers present in a room.
   */
  async verifySubscriberInRoom(creatorId: string, userId: string, actor: SubscriptionActor) {
    const principal = this.assertActor(actor);
    if (!this.isAdmin(principal) && creatorId !== principal.id) {
      throw new ForbiddenException('You can only verify your own subscribers.');
    }
    const active = await this.hasActiveCreatorSubscription(userId, creatorId);
    return { creatorId, userId, active };
  }

  /**
   * Auto-expire active subscriptions whose renewal date has passed. Idempotent and
   * safe to run repeatedly (the scheduler/cron calls this). Returns expired count.
   */
  async expireDueSubscriptions(now: Date = new Date()): Promise<{ expired: number; subscriptionIds: string[] }> {
    const cutoff = now.getTime();
    const active = await this.store.list({ status: 'active' });
    const due = active.filter((sub) => {
      if (!sub.renewsAt) {
        return false;
      }
      const renews = new Date(sub.renewsAt).getTime();
      return Number.isFinite(renews) && renews <= cutoff;
    });

    const subscriptionIds: string[] = [];
    for (const sub of due) {
      const updated = await this.store.update(sub.id, {
        status: 'expired',
        accessGranted: false,
      });
      if (updated) {
        subscriptionIds.push(sub.id);
      }
    }
    return { expired: subscriptionIds.length, subscriptionIds };
  }

  /**
   * Cancel a subscription. Only the owner or an admin may cancel it.
   */
  async cancelSubscription(subscriptionId: string, actor: SubscriptionActor) {
    const principal = this.assertActor(actor);
    const subscription = await this.requireSubscription(subscriptionId);

    if (!this.isAdmin(principal) && subscription.userId !== principal.id) {
      throw new ForbiddenException('You can only cancel your own subscriptions.');
    }

    if (subscription.status === 'cancelled') {
      return subscription;
    }

    const updated = await this.store.update(subscriptionId, {
      status: 'cancelled',
      accessGranted: false,
      cancelledAt: new Date().toISOString(),
    });

    // The row existed a moment ago; if the store lost it between read and write,
    // surface that rather than returning a stale copy.
    if (!updated) {
      throw new NotFoundException('Subscription was not found.');
    }

    return updated;
  }

  /**
   * Creator-scoped access revocation. The creator who owns the subscription's
   * creatorId (or an admin) may revoke a subscriber's access — distinct from
   * {@link cancelSubscription}, which only the subscriber/admin may call.
   */
  async revokeSubscriberAccess(subscriptionId: string, actor: SubscriptionActor) {
    const principal = this.assertActor(actor);
    const subscription = await this.requireSubscription(subscriptionId);

    if (!this.isAdmin(principal) && subscription.creatorId !== principal.id) {
      throw new ForbiddenException('You can only revoke access for your own subscribers.');
    }

    if (subscription.status === 'cancelled' && !subscription.accessGranted) {
      return subscription;
    }

    const updated = await this.store.update(subscriptionId, {
      status: 'cancelled',
      accessGranted: false,
      cancelledAt: new Date().toISOString(),
    });
    if (!updated) {
      throw new NotFoundException('Subscription was not found.');
    }
    return updated;
  }

  /**
   * Check entitlement. A non-admin actor may only check their own access; the
   * trusted JWT identity overrides/validates any client-supplied `userId`.
   */
  async checkAccess(input: CheckAccessInput, actor: SubscriptionActor) {
    const principal = this.assertActor(actor);
    const request: CheckAccessInput = { ...(input || {}) };

    if (!this.isAdmin(principal)) {
      if (request.userId && request.userId !== principal.id) {
        throw new ForbiddenException('You can only check your own access.');
      }
      request.userId = principal.id;
    }

    const candidates = await this.store.list({
      userId: request.userId,
      status: 'active',
    });
    const subscription = candidates.find((candidate) => {
      return (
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
   * Internal entitlement check (no actor/permission gate) for server-side room
   * gating. Returns true when the user has an active, access-granting subscription
   * to the creator. Used by RoomAccessService (Phase 8/9).
   */
  async hasActiveCreatorSubscription(userId: string, creatorId: string): Promise<boolean> {
    if (!userId || !creatorId) {
      return false;
    }
    const candidates = await this.store.list({ userId, status: 'active' });
    return candidates.some(
      (candidate) => candidate.creatorId === creatorId && Boolean(candidate.accessGranted),
    );
  }

  /**
   * Creator revenue analytics. A non-admin actor may only see revenue for their
   * own creator account; an admin may query any creator (or all when omitted).
   */
  async revenueSummary(creatorId: string | undefined, actor: SubscriptionActor) {
    const principal = this.assertActor(actor);
    let scopedCreatorId = creatorId;

    if (!this.isAdmin(principal)) {
      if (creatorId && creatorId !== principal.id) {
        throw new ForbiddenException('You can only view your own creator revenue.');
      }
      scopedCreatorId = principal.id;
    }

    const activeSubscriptions = await this.store.list({
      creatorId: scopedCreatorId,
      status: 'active',
    });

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

  private async requireSubscription(subscriptionId: string): Promise<SubscriptionRecord> {
    const subscription = await this.store.findById(subscriptionId);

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
}
