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
  return originalLoad(request, parent, isMain);
};

const { SubscriptionService } = require('../src/modules/subscriptions/subscription.service') as typeof import('../src/modules/subscriptions/subscription.service');
const { InMemorySubscriptionDurableStore } = require('../src/modules/subscriptions/subscription-durable-store') as typeof import('../src/modules/subscriptions/subscription-durable-store');

const admin = { id: 'admin-1', email: 'a@x.t', role: 'admin', verified: true } as any;
const creator = { id: 'creator-1', email: 'c@x.t', role: 'creator', verified: true } as any;
const fan = { id: 'fan-1', email: 'f@x.t', role: 'user', verified: true } as any;

async function makeActiveSub(store: any, userId: string, creatorId: string, renewsAt?: string) {
  await store.create({
    id: `sub-${userId}`,
    userId,
    creatorId,
    planType: 'creator_membership',
    tier: 'monthly',
    amount: 1000,
    currency: 'NGN',
    status: 'active',
    accessGranted: true,
    platformAmount: 400,
    creatorAmount: 600,
    platformPercentage: 40,
    creatorPercentage: 60,
    startedAt: new Date('2026-01-01').toISOString(),
    renewsAt,
  });
}

test('creator can list active subscribers with expiry dates', async () => {
  const store = new InMemorySubscriptionDurableStore();
  const service = new SubscriptionService(store);
  await makeActiveSub(store, 'fan-1', 'creator-1', new Date('2026-12-01').toISOString());

  const list = await service.listActiveSubscribers('creator-1', creator);
  assert.equal(list.length, 1);
  assert.equal(list[0].userId, 'fan-1');
  assert.equal(list[0].expiresAt, new Date('2026-12-01').toISOString());
});

test('a non-owner creator cannot view another creator subscribers', async () => {
  const store = new InMemorySubscriptionDurableStore();
  const service = new SubscriptionService(store);
  await assert.rejects(service.listActiveSubscribers('creator-2', creator), /your own subscribers/);
});

test('verifySubscriberInRoom confirms an active subscriber', async () => {
  const store = new InMemorySubscriptionDurableStore();
  const service = new SubscriptionService(store);
  await makeActiveSub(store, 'fan-1', 'creator-1', new Date('2026-12-01').toISOString());

  assert.deepEqual(await service.verifySubscriberInRoom('creator-1', 'fan-1', creator), {
    creatorId: 'creator-1',
    userId: 'fan-1',
    active: true,
  });
  assert.equal((await service.verifySubscriberInRoom('creator-1', 'nobody', creator)).active, false);
});

test('expireDueSubscriptions expires past-due subs and revokes access', async () => {
  const store = new InMemorySubscriptionDurableStore();
  const service = new SubscriptionService(store);
  await makeActiveSub(store, 'fan-1', 'creator-1', new Date('2026-01-15').toISOString()); // due
  await makeActiveSub(store, 'fan-2', 'creator-1', new Date('2099-01-01').toISOString()); // future

  const result = await service.expireDueSubscriptions(new Date('2026-06-16'));
  assert.equal(result.expired, 1);
  assert.deepEqual(result.subscriptionIds, ['sub-fan-1']);

  assert.equal((await service.hasActiveCreatorSubscription('fan-1', 'creator-1')), false);
  assert.equal((await service.hasActiveCreatorSubscription('fan-2', 'creator-1')), true);
});

test('expiry is idempotent — a second run expires nothing new', async () => {
  const store = new InMemorySubscriptionDurableStore();
  const service = new SubscriptionService(store);
  await makeActiveSub(store, 'fan-1', 'creator-1', new Date('2026-01-15').toISOString());

  assert.equal((await service.expireDueSubscriptions(new Date('2026-06-16'))).expired, 1);
  assert.equal((await service.expireDueSubscriptions(new Date('2026-06-16'))).expired, 0);
});

test('admin may view any creator subscribers', async () => {
  const store = new InMemorySubscriptionDurableStore();
  const service = new SubscriptionService(store);
  await makeActiveSub(store, 'fan-1', 'creator-1', new Date('2026-12-01').toISOString());
  const list = await service.listActiveSubscribers('creator-1', admin);
  assert.equal(list.length, 1);
});
