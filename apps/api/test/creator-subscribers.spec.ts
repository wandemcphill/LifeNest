import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStubProxy = createNestCommonStub({});

moduleWithLoad._load = function loadWithStubs(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  if (request.includes('audit/audit.service')) {
    return { AuditService: class AuditService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { SubscriptionService } = require('../src/modules/subscriptions/subscription.service') as typeof import('../src/modules/subscriptions/subscription.service');
const { RoomAccessService } = require('../src/modules/rooms/room-access.service') as typeof import('../src/modules/rooms/room-access.service');

const ADMIN = { id: 'admin-1', role: 'admin' };
const CREATOR = { id: 'creator-1', role: 'creator' };
const OTHER_CREATOR = { id: 'creator-2', role: 'creator' };

test('creator can list their active subscribers', async () => {
  const subs = new SubscriptionService();
  await subs.subscribe({ userId: 'fan-1', creatorId: CREATOR.id, amount: 1000 }, ADMIN);
  await subs.subscribe({ userId: 'fan-2', creatorId: CREATOR.id, amount: 1000 }, ADMIN);

  const list = await subs.listActiveSubscribers(CREATOR.id, CREATOR);
  assert.equal(list.length, 2);
  assert.deepEqual(list.map((s) => s.userId).sort(), ['fan-1', 'fan-2']);
});

test('creator can revoke a subscriber access; a different creator cannot', async () => {
  const subs = new SubscriptionService();
  const sub = await subs.subscribe({ userId: 'fan-1', creatorId: CREATOR.id, amount: 1000 }, ADMIN);
  assert.equal(sub.status, 'active');

  await assert.rejects(
    () => subs.revokeSubscriberAccess(sub.id, OTHER_CREATOR),
    /your own subscribers/,
  );

  const revoked = await subs.revokeSubscriberAccess(sub.id, CREATOR);
  assert.equal(revoked.status, 'cancelled');
  assert.equal(revoked.accessGranted, false);
  // Entitlement is gone.
  assert.equal(await subs.hasActiveCreatorSubscription('fan-1', CREATOR.id), false);
});

test('gifting room access via invite grant lets the user join an invite-only room', async () => {
  const access = new RoomAccessService();
  const room = { roomId: 'room-9', hostId: CREATOR.id, accessType: 'INVITE_ONLY' as const };

  const before = await access.checkAccess(room, { userId: 'fan-9' });
  assert.equal(before.allowed, false);
  assert.equal(before.reason, 'invite_required');

  await access.grantInvite({ roomId: 'room-9', userId: 'fan-9', invitedBy: CREATOR.id });

  const after = await access.checkAccess(room, { userId: 'fan-9' });
  assert.equal(after.allowed, true);
  assert.equal(after.reason, 'grant_active');
});
