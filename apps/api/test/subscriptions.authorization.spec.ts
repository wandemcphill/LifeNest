import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStub = createNestCommonStub();
const nestPassportStub = {
  AuthGuard: () => class TestAuthGuard {
    canActivate() {
      return true;
    }
  },
  PassportStrategy: () => class TestPassportStrategy {},
};

moduleWithLoad._load = function loadWithSubscriptionStubs(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }

  if (request === '@nestjs/passport') {
    return nestPassportStub;
  }

  return originalLoad(request, parent, isMain);
};

const { SubscriptionService } = require('../src/modules/subscriptions/subscription.service') as typeof import(
  '../src/modules/subscriptions/subscription.service'
);
const { SubscriptionsController } = require('../src/modules/subscriptions/subscriptions.controller') as typeof import(
  '../src/modules/subscriptions/subscriptions.controller'
);

function actor(id: string, role = 'user') {
  return { id, email: `${id}@example.test`, role, verified: true } as any;
}

function freshController() {
  const service = new SubscriptionService();
  const controller = new SubscriptionsController(service);
  return { service, controller };
}

function seedSubscription(
  controller: InstanceType<typeof SubscriptionsController>,
  owner: ReturnType<typeof actor>,
  creatorId: string,
  amount = 5000,
) {
  return controller.subscribe(
    { userId: owner.id, creatorId, amount, tier: 'monthly' },
    owner,
  ) as Promise<any>;
}

test('subscribe derives ownership from the JWT identity and rejects body spoofing', async () => {
  const { controller } = freshController();
  const alice = actor('alice');

  // Normal flow: no userId in the body → owned by the JWT principal.
  const created = (await controller.subscribe(
    { creatorId: 'creator-1', amount: 5000 },
    alice,
  )) as any;
  assert.equal(created.userId, alice.id, 'subscription must be owned by the JWT principal');

  // Hardened: an explicit foreign userId in the body is rejected, not silently trusted.
  await assert.rejects(
    () => controller.subscribe({ userId: 'bob', creatorId: 'creator-1', amount: 5000 }, alice),
    /only manage your own subscriptions/i,
  );

  // Admin override: an admin may create on behalf of a specified user.
  const admin = actor('root', 'admin');
  const onBehalf = (await controller.subscribe(
    { userId: 'carol', creatorId: 'creator-1', amount: 5000 },
    admin,
  )) as any;
  assert.equal(onBehalf.userId, 'carol');
});

test('a user cannot read another user’s subscriptions (BOLA/IDOR closed)', async () => {
  const { controller } = freshController();
  const alice = actor('alice');
  const bob = actor('bob');

  await seedSubscription(controller, alice, 'creator-1');
  await seedSubscription(controller, bob, 'creator-1');

  // Bob explicitly requests Alice's rows via the query → rejected.
  await assert.rejects(
    () => controller.list(bob, alice.id, undefined, undefined),
    /only view your own subscriptions/i,
  );

  // Bob with no filter only ever sees his own rows, regardless of stored data.
  const bobView = (await controller.list(bob, undefined, undefined, undefined)) as any[];
  assert.equal(bobView.length, 1);
  assert.ok(bobView.every((row) => row.userId === bob.id));
});

test('a creator cannot read another creator’s revenue', async () => {
  const { controller } = freshController();
  const creatorA = actor('creator-a', 'creator');
  const creatorB = actor('creator-b', 'creator');
  const fan = actor('fan');

  // Fans subscribe to each creator.
  await seedSubscription(controller, fan, creatorA.id, 5000);
  await seedSubscription(controller, actor('fan2'), creatorB.id, 9000);

  // Creator A cannot view Creator B's revenue.
  await assert.rejects(
    () => controller.revenue(creatorA, creatorB.id),
    /only view your own creator revenue/i,
  );

  // Creator A viewing own revenue is scoped to themselves only.
  const ownRevenue = (await controller.revenue(creatorA, creatorA.id)) as any;
  assert.equal(ownRevenue.creatorId, creatorA.id);
  assert.equal(ownRevenue.activeSubscriptions, 1);
  assert.equal(ownRevenue.grossAmount, 5000);

  // Even with no creatorId supplied, a non-admin is forced to their own id.
  const defaultRevenue = (await controller.revenue(creatorA, undefined)) as any;
  assert.equal(defaultRevenue.creatorId, creatorA.id);
  assert.equal(defaultRevenue.grossAmount, 5000);
});

test('a creator self-view lists only their own subscriber rows', async () => {
  const { controller } = freshController();
  const creatorA = actor('creator-a', 'creator');
  const fan1 = actor('fan1');
  const fan2 = actor('fan2');

  await seedSubscription(controller, fan1, creatorA.id);
  await seedSubscription(controller, fan2, creatorA.id);
  await seedSubscription(controller, fan1, 'creator-other');

  const subscribers = (await controller.list(creatorA, undefined, creatorA.id, undefined)) as any[];
  assert.equal(subscribers.length, 2);
  assert.ok(subscribers.every((row) => row.creatorId === creatorA.id));
});

test('a user cannot cancel another user’s subscription', async () => {
  const { controller } = freshController();
  const alice = actor('alice');
  const bob = actor('bob');
  const aliceSub = await seedSubscription(controller, alice, 'creator-1');

  await assert.rejects(
    () => controller.cancel(aliceSub.id, bob),
    /only cancel your own subscriptions/i,
  );

  const cancelled = (await controller.cancel(aliceSub.id, alice)) as any;
  assert.equal(cancelled.status, 'cancelled');
});

test('checkAccess is pinned to the caller and cannot probe other users', async () => {
  const { controller } = freshController();
  const alice = actor('alice');
  const bob = actor('bob');
  await seedSubscription(controller, alice, 'creator-1');

  // Bob cannot probe Alice's entitlement.
  await assert.rejects(
    () => controller.checkAccess({ userId: alice.id, creatorId: 'creator-1' }, bob),
    /only check your own access/i,
  );

  // Bob's own probe is scoped to Bob (no access).
  const bobAccess = (await controller.checkAccess({ creatorId: 'creator-1' }, bob)) as any;
  assert.equal(bobAccess.userId, bob.id);
  assert.equal(bobAccess.accessGranted, false);

  // Alice's own probe resolves her real entitlement.
  const aliceAccess = (await controller.checkAccess({ creatorId: 'creator-1' }, alice)) as any;
  assert.equal(aliceAccess.userId, alice.id);
  assert.equal(aliceAccess.accessGranted, true);
});

test('admin can access everything across users and creators', async () => {
  const { controller } = freshController();
  const admin = actor('root', 'admin');
  const alice = actor('alice');
  const bob = actor('bob');

  await seedSubscription(controller, alice, 'creator-1', 5000);
  await seedSubscription(controller, bob, 'creator-2', 9000);

  // Admin sees all rows.
  assert.equal(((await controller.list(admin, undefined, undefined, undefined)) as any[]).length, 2);

  // Admin may target a specific user.
  const aliceRows = (await controller.list(admin, alice.id, undefined, undefined)) as any[];
  assert.equal(aliceRows.length, 1);
  assert.equal(aliceRows[0].userId, alice.id);

  // Admin may read any creator's revenue.
  const creator2Revenue = (await controller.revenue(admin, 'creator-2')) as any;
  assert.equal(creator2Revenue.creatorId, 'creator-2');
  assert.equal(creator2Revenue.grossAmount, 9000);

  // Admin may probe any user's access and cancel any subscription.
  const aliceAccess = (await controller.checkAccess({ userId: alice.id, creatorId: 'creator-1' }, admin)) as any;
  assert.equal(aliceAccess.userId, alice.id);
  assert.equal(aliceAccess.accessGranted, true);

  const bobSub = ((await controller.list(admin, bob.id, undefined, undefined)) as any[])[0];
  const cancelled = (await controller.cancel(bobSub.id, admin)) as any;
  assert.equal(cancelled.status, 'cancelled');
});

test('unauthenticated actor is rejected on every path', async () => {
  const { controller } = freshController();

  await assert.rejects(() => controller.subscribe({ creatorId: 'c' } as any, undefined as any), /Authentication is required/i);
  await assert.rejects(() => controller.list(undefined as any), /Authentication is required/i);
  await assert.rejects(() => controller.revenue(undefined as any, 'c'), /Authentication is required/i);
  await assert.rejects(() => controller.checkAccess({}, undefined as any), /Authentication is required/i);
});
