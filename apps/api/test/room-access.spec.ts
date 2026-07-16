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
  if (request.includes('subscriptions/subscription.service')) {
    return { SubscriptionService: class SubscriptionService {} };
  }
  // Wallet's transitive deps (WalletService is loaded for the settlement path).
  if (request.includes('operational-outbox.service')) {
    return { OperationalOutboxService: class OperationalOutboxService {} };
  }
  if (request === '../realtime' || request.endsWith('/realtime')) {
    return { RealtimeEventService: class RealtimeEventService {} };
  }
  if (request.includes('healthcare-pilot-operations.service')) {
    return { HealthcarePilotOperationsService: class HealthcarePilotOperationsService {} };
  }
  if (request.includes('notifications/notification.service')) {
    return { NotificationService: class NotificationService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { RoomAccessService } = require('../src/modules/rooms/room-access.service') as typeof import('../src/modules/rooms/room-access.service');
const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import('../src/modules/wallet/wallet.service');
const { RoomService } = require('../src/modules/rooms/room.service') as typeof import('../src/modules/rooms/room.service');

const HOST = 'host-1';
const FAN = 'fan-1';

function room(accessType: any) {
  return { roomId: 'room-1', hostId: HOST, accessType };
}

test('FREE rooms allow anyone', async () => {
  const svc = new RoomAccessService();
  const d = await svc.checkAccess(room('FREE'), { userId: FAN });
  assert.equal(d.allowed, true);
  assert.equal(d.reason, 'free');
});

test('host and admin always allowed regardless of access type', async () => {
  const svc = new RoomAccessService();
  assert.equal((await svc.checkAccess(room('INVITE_ONLY'), { userId: HOST })).reason, 'host');
  assert.equal((await svc.checkAccess(room('ONE_TIME'), { userId: FAN, isAdmin: true })).reason, 'admin');
});

test('SUBSCRIPTION rooms gate on active creator subscription', async () => {
  const subs = {
    hasActiveCreatorSubscription: async (userId: string, creatorId: string) =>
      userId === FAN && creatorId === HOST,
  } as any;
  const svc = new RoomAccessService(undefined, subs);

  assert.equal((await svc.checkAccess(room('SUBSCRIPTION'), { userId: FAN })).allowed, true);
  const denied = await svc.checkAccess(room('SUBSCRIPTION'), { userId: 'other' });
  assert.equal(denied.allowed, false);
  assert.equal(denied.reason, 'subscription_required');
});

test('ONE_TIME rooms require a purchase grant', async () => {
  const svc = new RoomAccessService();
  const before = await svc.checkAccess(room('ONE_TIME'), { userId: FAN });
  assert.equal(before.allowed, false);
  assert.equal(before.reason, 'purchase_required');

  await svc.grantPurchase({ roomId: 'room-1', userId: FAN, reference: 'pay-1', amountNgn: 500 });
  const after = await svc.checkAccess(room('ONE_TIME'), { userId: FAN });
  assert.equal(after.allowed, true);
  assert.equal(after.reason, 'grant_active');
});

test('INVITE_ONLY rooms require an invite, revocable', async () => {
  const svc = new RoomAccessService();
  assert.equal((await svc.checkAccess(room('INVITE_ONLY'), { userId: FAN })).allowed, false);

  await svc.grantInvite({ roomId: 'room-1', userId: FAN, invitedBy: HOST });
  assert.equal((await svc.checkAccess(room('INVITE_ONLY'), { userId: FAN })).allowed, true);

  await svc.revokeGrant('room-1', FAN, 'invite');
  assert.equal((await svc.checkAccess(room('INVITE_ONLY'), { userId: FAN })).allowed, false);
});

test('assertCanJoin throws for denied access', async () => {
  const svc = new RoomAccessService();
  await assert.rejects(svc.assertCanJoin(room('INVITE_ONLY'), { userId: FAN }), /invite-only/);
});

test('a purchase grant for one room does not unlock another', async () => {
  const svc = new RoomAccessService();
  await svc.grantPurchase({ roomId: 'room-1', userId: FAN });
  const other = await svc.checkAccess({ roomId: 'room-2', hostId: HOST, accessType: 'ONE_TIME' }, { userId: FAN });
  assert.equal(other.allowed, false);
});

test('a priced purchase charges the buyer and pays the host at the room_access rate', async () => {
  const wallet = new WalletService();
  await wallet.recordCredit({ accountId: FAN, accountType: 'customer', amount: 1000, reference: 'seed' });
  const svc = new RoomAccessService(undefined, undefined, undefined, wallet);

  await svc.grantPurchase({ roomId: 'room-1', userId: FAN, hostId: HOST, amountNgn: 500, reference: 'pay-9' });

  // buyer debited the full price; host credited the 60% share; platform the 40% cut.
  assert.equal(wallet.getWallet(FAN, 'customer').availableBalance, 500);
  assert.equal(wallet.getWallet(HOST, 'creator').availableBalance, 300);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 200);
  // access is granted after the successful charge
  assert.equal((await svc.checkAccess(room('ONE_TIME'), { userId: FAN })).allowed, true);
});

test('an unaffordable purchase aborts before any access is granted', async () => {
  const wallet = new WalletService();
  await wallet.recordCredit({ accountId: FAN, accountType: 'customer', amount: 100, reference: 'seed' });
  const svc = new RoomAccessService(undefined, undefined, undefined, wallet);

  await assert.rejects(
    svc.grantPurchase({ roomId: 'room-1', userId: FAN, hostId: HOST, amountNgn: 500, reference: 'pay-x' }),
    /negative available balance/,
  );
  assert.equal(wallet.getWallet(FAN, 'customer').availableBalance, 100);
  assert.equal((await svc.checkAccess(room('ONE_TIME'), { userId: FAN })).allowed, false);
});

// A host can now set accessType/accessPriceNgn at room creation (previously
// there was no code path that ever wrote these columns, so every room was
// permanently FREE regardless of intent).
test('a host can create a ONE_TIME room with a price', async () => {
  const rooms = new RoomService();
  const created = await rooms.createRoom({
    healthcareType: 'support',
    moderatorId: HOST,
    accessType: 'ONE_TIME',
    accessPriceNgn: 500,
  });

  assert.equal(created.accessType, 'ONE_TIME');
  assert.equal(created.accessPriceNgn, 500);

  const info = await rooms.getRoomAccessInfo(created.id);
  assert.equal(info.accessType, 'ONE_TIME');
  assert.equal(info.accessPriceNgn, 500);
  assert.equal(info.hostId, HOST);
});

test('ONE_TIME rooms require a positive price at creation', async () => {
  const rooms = new RoomService();
  await assert.rejects(
    rooms.createRoom({ healthcareType: 'support', moderatorId: HOST, accessType: 'ONE_TIME' }),
    /accessPriceNgn/,
  );
  await assert.rejects(
    rooms.createRoom({
      healthcareType: 'support',
      moderatorId: HOST,
      accessType: 'ONE_TIME',
      accessPriceNgn: 0,
    }),
    /accessPriceNgn/,
  );
});

test('an unknown accessType is rejected', async () => {
  const rooms = new RoomService();
  await assert.rejects(
    rooms.createRoom({ healthcareType: 'support', moderatorId: HOST, accessType: 'NOT_A_TYPE' }),
    /accessType/,
  );
});

test('rooms default to FREE when accessType is not supplied', async () => {
  const rooms = new RoomService();
  const created = await rooms.createRoom({ healthcareType: 'support', moderatorId: HOST });
  assert.equal(created.accessType, 'FREE');

  const info = await rooms.getRoomAccessInfo(created.id);
  assert.equal(info.accessType, 'FREE');
  assert.equal(info.accessPriceNgn, 0);
});

// Documents a real gap: a successful purchase does not register the buyer as
// a room participant, so joinRoom still rejects them with "no access" even
// after roomAccess.assertCanJoin would have let them through. Paying and
// being allowed IN the room are two different, currently disconnected
// checks. This is a product decision (should a purchase auto-register the
// buyer as a participant, and with what role?), not something to guess at
// here -- this test pins the current (broken) behavior so a real fix is
// deliberate, not an accidental regression.
test(
  'KNOWN GAP: a successful room purchase does not grant room membership',
  async () => {
    const wallet = new WalletService();
    await wallet.recordCredit({ accountId: FAN, accountType: 'customer', amount: 1000, reference: 'seed' });
    const access = new RoomAccessService(undefined, undefined, undefined, wallet);
    const rooms = new RoomService(undefined, undefined, undefined, undefined, undefined, access);

    const created = await rooms.createRoom({
      healthcareType: 'support',
      moderatorId: HOST,
      accessType: 'ONE_TIME',
      accessPriceNgn: 500,
    });

    await access.grantPurchase({
      roomId: created.id,
      userId: FAN,
      hostId: HOST,
      amountNgn: 500,
      reference: 'pay-known-gap',
    });
    assert.equal(
      (await access.checkAccess({ roomId: created.id, hostId: HOST, accessType: 'ONE_TIME' }, { userId: FAN }))
        .allowed,
      true,
      'the purchase itself should be granted',
    );

    // The buyer paid and is entitled per RoomAccessService, but joinRoom
    // still rejects them because they were never added as a room
    // participant -- purchasing access and being a participant are
    // currently two unconnected concepts.
    await assert.rejects(
      rooms.joinRoom(created.id, { actorId: FAN }),
      /access/i,
    );
  },
);
