/**
 * THREAD AF — Subscription durability certification.
 *
 * 1. Multi-instance visibility / restart recovery: two SubscriptionService
 *    instances sharing ONE durable store (modelling two API pods against one
 *    Postgres table, or a pod restart) observe the same rows for create,
 *    cancel, revenue, and access checks.
 * 2. Prisma binding field parity: PrismaSubscriptionDurableStore.toRow() writes
 *    exactly the columns the reshaped `Subscription` schema declares, and rows
 *    round-trip through fromRow() without loss.
 */
import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStub = createNestCommonStub();

moduleWithLoad._load = function loadWithSubscriptionStubs(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }

  return originalLoad(request, parent, isMain);
};

const { SubscriptionService } = require('../src/modules/subscriptions/subscription.service') as typeof import(
  '../src/modules/subscriptions/subscription.service'
);
const {
  InMemorySubscriptionDurableStore,
  PrismaSubscriptionDurableStore,
} = require('../src/modules/subscriptions/subscription-durable-store') as typeof import(
  '../src/modules/subscriptions/subscription-durable-store'
);

function actor(id: string, role = 'user') {
  return { id, role } as any;
}

test('rows created on one instance are visible on another sharing the store', async () => {
  const store = new InMemorySubscriptionDurableStore();
  const nodeA = new SubscriptionService(store);
  const nodeB = new SubscriptionService(store);
  const alice = actor('alice');

  const created = await nodeA.subscribe({ creatorId: 'creator-1', amount: 5000 }, alice);

  const fromB = await nodeB.listSubscriptions({}, alice);
  assert.equal(fromB.length, 1);
  assert.equal(fromB[0].id, created.id);

  const access = await nodeB.checkAccess({ creatorId: 'creator-1' }, alice);
  assert.equal(access.accessGranted, true, 'entitlement granted on node A must hold on node B');
});

test('cancellation on one instance revokes access on every other instance', async () => {
  const store = new InMemorySubscriptionDurableStore();
  const nodeA = new SubscriptionService(store);
  const nodeB = new SubscriptionService(store);
  const alice = actor('alice');

  const created = await nodeA.subscribe({ creatorId: 'creator-1', amount: 5000 }, alice);
  const cancelled = await nodeB.cancelSubscription(created.id, alice);
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.accessGranted, false);

  const accessOnA = await nodeA.checkAccess({ creatorId: 'creator-1' }, alice);
  assert.equal(accessOnA.accessGranted, false, 'node A must observe the cancellation made on node B');

  // Idempotent re-cancel returns the cancelled row unchanged.
  const recancelled = await nodeA.cancelSubscription(created.id, alice);
  assert.equal(recancelled.status, 'cancelled');
  assert.equal(recancelled.cancelledAt, cancelled.cancelledAt);
});

test('revenue aggregates identically across instances and survives a service restart', async () => {
  const store = new InMemorySubscriptionDurableStore();
  const nodeA = new SubscriptionService(store);
  const creator = actor('creator-a', 'creator');

  await nodeA.subscribe({ creatorId: creator.id, amount: 5000 }, actor('fan1'));
  await nodeA.subscribe({ creatorId: creator.id, amount: 9000 }, actor('fan2'));
  await nodeA.subscribe({ creatorId: 'creator-other', amount: 700 }, actor('fan3'));

  // "Restart": a brand-new service instance with no in-process history,
  // attached to the same durable store.
  const restarted = new SubscriptionService(store);
  const revenue = await restarted.revenueSummary(creator.id, creator);

  assert.equal(revenue.activeSubscriptions, 2);
  assert.equal(revenue.grossAmount, 14000);
  assert.equal(revenue.platformAmount, 5600);
  assert.equal(revenue.creatorAmount, 8400);
  assert.equal(revenue.split, '40/60');
});

test('without a shared store, state stays per-instance (documents the fallback boundary)', async () => {
  const nodeA = new SubscriptionService();
  const nodeB = new SubscriptionService();
  const alice = actor('alice');

  await nodeA.subscribe({ creatorId: 'creator-1', amount: 5000 }, alice);

  const fromB = await nodeB.listSubscriptions({}, alice);
  assert.equal(fromB.length, 0, 'fallback in-memory store is single-instance by design');
});

// Columns declared by the reshaped `Subscription` Prisma model
// (20260612091000_subscription_durability). toRow() must write only these.
const SUBSCRIPTION_COLUMNS = new Set([
  'id',
  'userId',
  'creatorId',
  'storefrontId',
  'replayCourseId',
  'planType',
  'tier',
  'amount',
  'currency',
  'status',
  'accessGranted',
  'platformAmount',
  'creatorAmount',
  'platformPercentage',
  'creatorPercentage',
  'startedAt',
  'renewsAt',
  'cancelledAt',
]);

test('PrismaSubscriptionDurableStore writes exactly the schema columns and round-trips', async () => {
  const rows = new Map<string, any>();
  const fakePrisma = {
    subscription: {
      create: async ({ data }: any) => {
        rows.set(data.id, { ...data });
        return rows.get(data.id);
      },
      findUnique: async ({ where }: any) => rows.get(where.id) ?? null,
      update: async ({ where, data }: any) => {
        const current = rows.get(where.id);
        if (!current) {
          throw new Error('Record not found');
        }
        const next = { ...current, ...data };
        rows.set(where.id, next);
        return next;
      },
      findMany: async ({ where = {} }: any = {}) =>
        Array.from(rows.values()).filter((row) =>
          Object.entries(where).every(([field, value]) => row[field] === value),
        ),
    },
  };
  const store = new PrismaSubscriptionDurableStore(fakePrisma as any);

  const record = {
    id: 'subscription-test-1',
    userId: 'alice',
    creatorId: 'creator-1',
    storefrontId: undefined,
    replayCourseId: undefined,
    planType: 'creator_membership' as const,
    tier: 'monthly' as const,
    amount: 5000,
    currency: 'NGN',
    status: 'active' as const,
    accessGranted: true,
    platformAmount: 2000,
    creatorAmount: 3000,
    platformPercentage: 40 as const,
    creatorPercentage: 60 as const,
    startedAt: '2026-06-12T00:00:00.000Z',
    renewsAt: '2026-07-12T00:00:00.000Z',
    cancelledAt: undefined,
  };

  const created = await store.create(record);

  // Every column toRow() wrote exists in the migrated schema.
  const written = rows.get(record.id);
  for (const field of Object.keys(written)) {
    assert.ok(SUBSCRIPTION_COLUMNS.has(field), `toRow() wrote unknown column "${field}"`);
  }

  // Round-trip parity.
  assert.deepEqual(created, record);
  const found = await store.findById(record.id);
  assert.deepEqual(found, record);

  // Patch path (cancel) round-trips too.
  const patched = await store.update(record.id, {
    status: 'cancelled',
    accessGranted: false,
    cancelledAt: '2026-06-13T00:00:00.000Z',
  });
  assert.equal(patched?.status, 'cancelled');
  assert.equal(patched?.accessGranted, false);
  assert.equal(patched?.cancelledAt, '2026-06-13T00:00:00.000Z');

  // Filtered list parity.
  const listed = await store.list({ creatorId: 'creator-1', status: 'cancelled' });
  assert.equal(listed.length, 1);
  assert.equal(listed[0].id, record.id);
});
