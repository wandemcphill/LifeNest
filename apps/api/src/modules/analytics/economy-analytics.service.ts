import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

export type AnalyticsRange = 'daily' | 'weekly' | 'monthly' | 'lifetime';

export const ANALYTICS_RANGES: ReadonlyArray<AnalyticsRange> = ['daily', 'weekly', 'monthly', 'lifetime'];

const RANGE_WINDOW_MS: Record<Exclude<AnalyticsRange, 'lifetime'>, number> = {
  daily: 24 * 60 * 60_000,
  weekly: 7 * 24 * 60 * 60_000,
  monthly: 30 * 24 * 60 * 60_000,
};

export interface CreatorDashboard {
  creatorId: string;
  range: AnalyticsRange;
  revenue: number;
  tips: { count: number; amount: number };
  boosts: { count: number; ngn: number; coins: number };
  roomEarnings: number;
  subscriptionEarnings: number;
  withdrawals: number;
  coinsEarned: number;
  topContent: Array<{ contentType?: string; contentId?: string; amount: number; count: number }>;
}

export interface PlatformDashboard {
  range: AnalyticsRange;
  platformRevenue: number;
  providerVolume: Array<{ provider: string; count: number; amount: number }>;
  failedPayouts: number;
  refunds: { count: number; amount: number };
  creatorPayouts: { count: number; amount: number };
}

const num = (value: unknown): number => {
  const n = typeof value === 'number' ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Phase 14 — creator & platform economy dashboards. All figures are computed from
 * DURABLE rows (Tip, LivestreamBoost, Subscription, Payout, PaymentTransaction,
 * CoinWallet/CoinLedgerEntry) — no in-memory analytics store. When Prisma is
 * unavailable the dashboards return zeroed structures rather than fabricated data.
 */
@Injectable()
export class EconomyAnalyticsService {
  constructor(@Optional() private readonly prisma?: PrismaService) {}

  async creatorDashboard(creatorId: string, range: AnalyticsRange = 'lifetime'): Promise<CreatorDashboard> {
    const client: any = this.prisma;
    const empty: CreatorDashboard = {
      creatorId,
      range,
      revenue: 0,
      tips: { count: 0, amount: 0 },
      boosts: { count: 0, ngn: 0, coins: 0 },
      roomEarnings: 0,
      subscriptionEarnings: 0,
      withdrawals: 0,
      coinsEarned: 0,
      topContent: [],
    };
    if (!client) {
      return empty;
    }

    const since = this.sinceFor(range);
    const [tipsRaw, boostsRaw, subscriptionsRaw, payoutsRaw, coinWallet] = await Promise.all([
      client.tip?.findMany?.({ where: this.withSince({ recipientId: creatorId }, since) }) ?? [],
      client.livestreamBoost?.findMany?.({ where: this.withSince({ recipientId: creatorId }, since) }) ?? [],
      client.subscription?.findMany?.({ where: { creatorId } }) ?? [],
      client.payout?.findMany?.({ where: this.withSince({ userId: creatorId }, since) }) ?? [],
      client.coinWallet?.findUnique?.({ where: { userId: creatorId }, include: { entries: true } }) ?? null,
    ]);

    const tips = this.inRange(tipsRaw, since, 'createdAt');
    const boosts = this.inRange(boostsRaw, since, 'createdAt');
    const subscriptions = this.inRange(subscriptionsRaw, since, 'startedAt');
    const payouts = this.inRange(payoutsRaw, since, 'createdAt');
    const coinEntries = this.inRange(coinWallet?.entries ?? [], since, 'createdAt');

    const tipAmount = tips.reduce((s: number, t: any) => s + num(t.creatorAmount), 0);
    const boostNgn = boosts
      .filter((b: any) => b.currency === 'NGN')
      .reduce((s: number, b: any) => s + num(b.creatorShare), 0);
    const boostCoins = boosts
      .filter((b: any) => b.currency === 'COINS')
      .reduce((s: number, b: any) => s + num(b.creatorShare), 0);
    const roomEarnings = boosts.reduce((s: number, b: any) => (b.currency === 'NGN' ? s + num(b.creatorShare) : s), 0);
    const subscriptionEarnings = subscriptions
      .filter((sub: any) => sub.status === 'active' || sub.accessGranted)
      .reduce((s: number, sub: any) => s + num(sub.creatorAmount), 0);
    const withdrawals = payouts
      .filter((p: any) => ['paid', 'succeeded', 'completed'].includes(`${p.status}`))
      .reduce((s: number, p: any) => s + num(p.amount), 0);
    const coinsEarned = coinEntries
      .filter((e: any) => e.direction === 'credit' && e.reason === 'tip_received')
      .reduce((s: number, e: any) => s + num(e.amount), 0);

    return {
      creatorId,
      range,
      revenue: this.round(tipAmount + boostNgn + subscriptionEarnings),
      tips: { count: tips.length, amount: this.round(tipAmount) },
      boosts: { count: boosts.length, ngn: this.round(boostNgn), coins: this.round(boostCoins) },
      roomEarnings: this.round(roomEarnings),
      subscriptionEarnings: this.round(subscriptionEarnings),
      withdrawals: this.round(withdrawals),
      coinsEarned: this.round(coinsEarned),
      topContent: this.topContent(tips),
    };
  }

  async platformDashboard(range: AnalyticsRange = 'lifetime'): Promise<PlatformDashboard> {
    const client: any = this.prisma;
    const empty: PlatformDashboard = {
      range,
      platformRevenue: 0,
      providerVolume: [],
      failedPayouts: 0,
      refunds: { count: 0, amount: 0 },
      creatorPayouts: { count: 0, amount: 0 },
    };
    if (!client) {
      return empty;
    }

    const since = this.sinceFor(range);
    const [tipsRaw, boostsRaw, subscriptionsRaw, transactionsRaw, payoutsRaw] = await Promise.all([
      client.tip?.findMany?.({ where: this.withSince({}, since) }) ?? [],
      client.livestreamBoost?.findMany?.({ where: this.withSince({}, since) }) ?? [],
      client.subscription?.findMany?.({}) ?? [],
      client.paymentTransaction?.findMany?.({ where: this.withSince({}, since) }) ?? [],
      client.payout?.findMany?.({ where: this.withSince({}, since) }) ?? [],
    ]);

    const tips = this.inRange(tipsRaw, since, 'createdAt');
    const boosts = this.inRange(boostsRaw, since, 'createdAt');
    const subscriptions = this.inRange(subscriptionsRaw, since, 'startedAt');
    const transactions = this.inRange(transactionsRaw, since, 'createdAt');
    const payouts = this.inRange(payoutsRaw, since, 'createdAt');

    const platformRevenue =
      tips.reduce((s: number, t: any) => s + num(t.platformFee), 0) +
      boosts.filter((b: any) => b.currency === 'NGN').reduce((s: number, b: any) => s + num(b.platformShare), 0) +
      subscriptions.reduce((s: number, sub: any) => s + num(sub.platformAmount), 0);

    const providerVolumeMap = new Map<string, { count: number; amount: number }>();
    for (const tx of transactions) {
      if (!['paid', 'succeeded', 'completed'].includes(`${tx.status}`)) {
        continue;
      }
      const key = `${tx.provider}`;
      const entry = providerVolumeMap.get(key) ?? { count: 0, amount: 0 };
      entry.count += 1;
      entry.amount += num(tx.amount);
      providerVolumeMap.set(key, entry);
    }

    const refundsList = transactions.filter((tx: any) => ['refunded', 'reversed'].includes(`${tx.status}`));
    const paidPayouts = payouts.filter((p: any) => ['paid', 'succeeded', 'completed'].includes(`${p.status}`));

    return {
      range,
      platformRevenue: this.round(platformRevenue),
      providerVolume: [...providerVolumeMap.entries()].map(([provider, v]) => ({
        provider,
        count: v.count,
        amount: this.round(v.amount),
      })),
      failedPayouts: payouts.filter((p: any) => `${p.status}` === 'failed').length,
      refunds: { count: refundsList.length, amount: this.round(refundsList.reduce((s: number, t: any) => s + num(t.amount), 0)) },
      creatorPayouts: { count: paidPayouts.length, amount: this.round(paidPayouts.reduce((s: number, p: any) => s + num(p.amount), 0)) },
    };
  }

  private topContent(tips: any[]): CreatorDashboard['topContent'] {
    const map = new Map<string, { contentType?: string; contentId?: string; amount: number; count: number }>();
    for (const tip of tips) {
      if (!tip.contentId) {
        continue;
      }
      const key = `${tip.contentType ?? ''}:${tip.contentId}`;
      const entry = map.get(key) ?? { contentType: tip.contentType ?? undefined, contentId: tip.contentId, amount: 0, count: 0 };
      entry.amount += num(tip.creatorAmount);
      entry.count += 1;
      map.set(key, entry);
    }
    return [...map.values()]
      .map((e) => ({ ...e, amount: this.round(e.amount) }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10);
  }

  /** Cutoff timestamp (ms) for the range, or undefined for lifetime. */
  private sinceFor(range: AnalyticsRange): number | undefined {
    if (range === 'lifetime') {
      return undefined;
    }
    return Date.now() - RANGE_WINDOW_MS[range];
  }

  /** Add a durable createdAt lower-bound to a Prisma where clause when ranged. */
  private withSince(where: Record<string, unknown>, since?: number): Record<string, unknown> {
    if (since === undefined) {
      return where;
    }
    return { ...where, createdAt: { gte: new Date(since) } };
  }

  /**
   * In-memory range guard (defence-in-depth alongside the Prisma where clause):
   * keeps rows whose timestamp field is at/after the cutoff. Lifetime keeps all.
   */
  private inRange<T extends Record<string, any>>(rows: T[], since: number | undefined, field: string): T[] {
    if (since === undefined || !Array.isArray(rows)) {
      return Array.isArray(rows) ? rows : [];
    }
    return rows.filter((row) => {
      const value = row?.[field];
      if (value === undefined || value === null) {
        return false;
      }
      const ts = value instanceof Date ? value.getTime() : new Date(value).getTime();
      return Number.isFinite(ts) && ts >= since;
    });
  }

  private round(value: number): number {
    return Math.round(value * 100) / 100;
  }
}
