import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStub = createNestCommonStub();

moduleWithLoad._load = function loadWithStubs(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { EconomyAnalyticsService } = require('../src/modules/analytics/economy-analytics.service') as typeof import('../src/modules/analytics/economy-analytics.service');

function prismaStub() {
  return {
    tip: {
      findMany: async ({ where }: any) => {
        const all = [
          { recipientId: 'creator-1', creatorAmount: 600, platformFee: 400, contentType: 'REEL', contentId: 'reel-a' },
          { recipientId: 'creator-1', creatorAmount: 300, platformFee: 200, contentType: 'REEL', contentId: 'reel-a' },
          { recipientId: 'creator-1', creatorAmount: 150, platformFee: 100, contentType: 'PHOTO', contentId: 'pic-b' },
          { recipientId: 'creator-2', creatorAmount: 900, platformFee: 600, contentType: 'REEL', contentId: 'reel-c' },
        ];
        return where?.recipientId ? all.filter((t) => t.recipientId === where.recipientId) : all;
      },
    },
    livestreamBoost: {
      findMany: async ({ where }: any) => {
        const all = [
          { recipientId: 'creator-1', currency: 'NGN', creatorShare: 600, platformShare: 400 },
          { recipientId: 'creator-1', currency: 'COINS', creatorShare: 300, platformShare: 200 },
        ];
        return where?.recipientId ? all.filter((b) => b.recipientId === where.recipientId) : all;
      },
    },
    subscription: {
      findMany: async ({ where }: any) => {
        const all = [
          { creatorId: 'creator-1', status: 'active', accessGranted: true, creatorAmount: 600, platformAmount: 400 },
        ];
        return where?.creatorId ? all.filter((s) => s.creatorId === where.creatorId) : all;
      },
    },
    payout: {
      findMany: async ({ where }: any) => {
        const all = [
          { userId: 'creator-1', status: 'paid', amount: 1000 },
          { userId: 'creator-1', status: 'failed', amount: 500 },
        ];
        return where?.userId ? all.filter((p) => p.userId === where.userId) : all;
      },
    },
    paymentTransaction: {
      findMany: async () => [
        { provider: 'paystack', status: 'paid', amount: 10000 },
        { provider: 'paystack', status: 'paid', amount: 5000 },
        { provider: 'korapay', status: 'paid', amount: 2000 },
        { provider: 'paystack', status: 'refunded', amount: 1000 },
      ],
    },
    coinWallet: {
      findUnique: async ({ where }: any) =>
        where.userId === 'creator-1'
          ? { entries: [
              { direction: 'credit', reason: 'tip_received', amount: 300 },
              { direction: 'credit', reason: 'purchase', amount: 999 },
              { direction: 'debit', reason: 'tip_sent', amount: 50 },
            ] }
          : null,
    },
  };
}

test('creator dashboard aggregates tips, boosts, subscriptions, withdrawals, coins, top content', async () => {
  const service = new EconomyAnalyticsService(prismaStub() as any);
  const d = await service.creatorDashboard('creator-1');

  assert.equal(d.tips.count, 3);
  assert.equal(d.tips.amount, 1050);
  assert.equal(d.boosts.ngn, 600);
  assert.equal(d.boosts.coins, 300);
  assert.equal(d.subscriptionEarnings, 600);
  assert.equal(d.withdrawals, 1000); // failed payout excluded
  assert.equal(d.coinsEarned, 300); // only tip_received credits
  assert.equal(d.revenue, 1050 + 600 + 600);
  assert.equal(d.topContent[0].contentId, 'reel-a');
  assert.equal(d.topContent[0].amount, 900);
});

test('platform dashboard aggregates revenue, provider volume, refunds, payouts', async () => {
  const service = new EconomyAnalyticsService(prismaStub() as any);
  const d = await service.platformDashboard();

  // tips platformFee (400+200+100+600) + boost NGN platformShare 400 + sub platformAmount 400
  assert.equal(d.platformRevenue, 400 + 200 + 100 + 600 + 400 + 400);
  const paystack = d.providerVolume.find((p) => p.provider === 'paystack')!;
  assert.equal(paystack.count, 2);
  assert.equal(paystack.amount, 15000);
  assert.equal(d.failedPayouts, 1);
  assert.equal(d.refunds.count, 1);
  assert.equal(d.refunds.amount, 1000);
  assert.equal(d.creatorPayouts.count, 1);
  assert.equal(d.creatorPayouts.amount, 1000);
});

test('creator dashboard honours the daily time range (excludes older rows)', async () => {
  const now = Date.now();
  const recent = new Date(now - 60 * 60_000); // 1h ago
  const old = new Date(now - 10 * 24 * 60 * 60_000); // 10d ago
  const stub = {
    tip: {
      findMany: async () => [
        { recipientId: 'creator-1', creatorAmount: 600, platformFee: 400, contentType: 'REEL', contentId: 'r', createdAt: recent },
        { recipientId: 'creator-1', creatorAmount: 999, platformFee: 1, contentType: 'REEL', contentId: 'r', createdAt: old },
      ],
    },
    livestreamBoost: { findMany: async () => [] },
    subscription: { findMany: async () => [] },
    payout: { findMany: async () => [] },
    paymentTransaction: { findMany: async () => [] },
    coinWallet: { findUnique: async () => null },
  };
  const service = new EconomyAnalyticsService(stub as any);

  const daily = await service.creatorDashboard('creator-1', 'daily');
  assert.equal(daily.range, 'daily');
  assert.equal(daily.tips.count, 1); // only the recent tip
  assert.equal(daily.tips.amount, 600);

  const lifetime = await service.creatorDashboard('creator-1', 'lifetime');
  assert.equal(lifetime.tips.count, 2);
  assert.equal(lifetime.tips.amount, 1599);
});

test('platform dashboard defaults to lifetime and reports the range', async () => {
  const service = new EconomyAnalyticsService(prismaStub() as any);
  const d = await service.platformDashboard();
  assert.equal(d.range, 'lifetime');
});

test('dashboards return zeroed structures without a durable store', async () => {
  const service = new EconomyAnalyticsService(undefined as any);
  const c = await service.creatorDashboard('creator-1');
  assert.equal(c.revenue, 0);
  const p = await service.platformDashboard();
  assert.equal(p.platformRevenue, 0);
  assert.deepEqual(p.providerVolume, []);
});
