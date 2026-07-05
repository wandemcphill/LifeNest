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
  if (request.includes('operational-outbox.service')) {
    return { OperationalOutboxService: class OperationalOutboxService {} };
  }
  if (request === '../realtime' || request.endsWith('/realtime')) {
    return { RealtimeEventService: class RealtimeEventService {} };
  }
  if (request.includes('healthcare-pilot-operations.service')) {
    return { HealthcarePilotOperationsService: class HealthcarePilotOperationsService {} };
  }
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  if (request.includes('audit/audit.service')) {
    return { AuditService: class AuditService {} };
  }
  if (request.includes('notifications/notification.service')) {
    return { NotificationService: class NotificationService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import('../src/modules/wallet/wallet.service');
const { CoinLedgerService } = require('../src/modules/coins/coin-ledger.service') as typeof import('../src/modules/coins/coin-ledger.service');
const { CoinTippingService } = require('../src/modules/coins/coin-tipping.service') as typeof import('../src/modules/coins/coin-tipping.service');
const { TipCommissionConfig } = require('../src/modules/tipping/tip-commission.config') as typeof import('../src/modules/tipping/tip-commission.config');
const { LivestreamBoostService } = require('../src/modules/livestream-boosts/livestream-boost.service') as typeof import('../src/modules/livestream-boosts/livestream-boost.service');

async function setup() {
  const wallet = new WalletService();
  const coinLedger = new CoinLedgerService();
  const coinTips = new CoinTippingService(coinLedger);
  const notes: any[] = [];
  const service = new LivestreamBoostService(
    wallet,
    coinTips,
    new TipCommissionConfig(40),
    { enqueueDurable: async (n: any) => notes.push(n) } as any,
    { log() {} } as any,
  );
  return { wallet, coinLedger, service, notes };
}

test('NGN boost splits creator share + platform commission via wallet', async () => {
  const { wallet, service } = await setup();
  await wallet.recordCredit({ accountId: 'fan-1', accountType: 'customer', amount: 10000, reference: 'seed' });

  const receipt = await service.sendBoost({
    senderId: 'fan-1',
    recipientId: 'creator-1',
    roomId: 'live-1',
    currency: 'NGN',
    amount: 1000,
    boostType: 'rose',
  });

  assert.equal(receipt.platformShare, 400);
  assert.equal(receipt.creatorShare, 600);
  assert.equal(wallet.getWallet('fan-1', 'customer').availableBalance, 9000);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 600);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 400);
});

test('coin boost routes through the coin ledger — creator gets the full amount (closed-loop)', async () => {
  const { coinLedger, service } = await setup();
  await coinLedger.credit({ userId: 'fan-1', amount: 1000, reason: 'purchase', idempotencyKey: 'seed-coins' });

  const receipt = await service.sendBoost({
    senderId: 'fan-1',
    recipientId: 'creator-1',
    roomId: 'live-1',
    currency: 'COINS',
    amount: 500,
  });

  assert.equal(receipt.currency, 'COINS');
  // Coins are closed-loop: no cut at boost time (margin is purchase spread + cashout).
  assert.equal(receipt.platformShare, 0);
  assert.equal(receipt.creatorShare, 500);
  assert.equal(coinLedger.getBalance('fan-1').balance, 500);
  assert.equal(coinLedger.getBalance('creator-1').balance, 500);
});

test('boost appears in analytics totals and notifies the creator', async () => {
  const { wallet, service, notes } = await setup();
  await wallet.recordCredit({ accountId: 'fan-1', accountType: 'customer', amount: 5000, reference: 'seed' });
  await service.sendBoost({ senderId: 'fan-1', recipientId: 'creator-1', roomId: 'live-1', currency: 'NGN', amount: 1000 });

  assert.equal(service.listRoomBoosts('live-1').length, 1);
  const totals = service.creatorBoostTotals('creator-1');
  assert.equal(totals.count, 1);
  assert.equal(totals.ngn, 600);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].userId, 'creator-1');
});

test('insufficient NGN balance blocks the boost', async () => {
  const { wallet, service } = await setup();
  await wallet.recordCredit({ accountId: 'fan-1', accountType: 'customer', amount: 100, reference: 'seed' });
  await assert.rejects(
    service.sendBoost({ senderId: 'fan-1', recipientId: 'creator-1', roomId: 'live-1', currency: 'NGN', amount: 1000 }),
    /negative available balance/,
  );
});

test('self-boost is rejected', async () => {
  const { service } = await setup();
  await assert.rejects(
    service.sendBoost({ senderId: 'a', recipientId: 'a', roomId: 'live-1', currency: 'NGN', amount: 100 }),
    /boost yourself/,
  );
});

test('defaults the surface to LIVESTREAM when unspecified', async () => {
  const { wallet, service } = await setup();
  await wallet.recordCredit({ accountId: 'fan-1', accountType: 'customer', amount: 5000, reference: 'seed' });
  const receipt = await service.sendBoost({
    senderId: 'fan-1',
    recipientId: 'creator-1',
    roomId: 'live-1',
    currency: 'NGN',
    amount: 1000,
  });
  assert.equal(receipt.surface, 'LIVESTREAM');
});

test('coin boost in a ROOM settles with creator share + platform cut', async () => {
  const { coinLedger, service } = await setup();
  await coinLedger.credit({ userId: 'fan-1', amount: 1000, reason: 'purchase', idempotencyKey: 'seed-coins' });

  const receipt = await service.sendBoost({
    senderId: 'fan-1',
    recipientId: 'creator-1',
    roomId: 'room-42',
    currency: 'COINS',
    amount: 500,
    surface: 'ROOM',
  });

  assert.equal(receipt.surface, 'ROOM');
  assert.equal(receipt.currency, 'COINS');
  assert.equal(receipt.platformShare, 0);
  assert.equal(receipt.creatorShare, 500);
  assert.equal(coinLedger.getBalance('fan-1').balance, 500);
  assert.equal(coinLedger.getBalance('creator-1').balance, 500);
});

test('NGN boost during a REPLAY splits creator share + platform commission', async () => {
  const { wallet, service } = await setup();
  await wallet.recordCredit({ accountId: 'fan-1', accountType: 'customer', amount: 10000, reference: 'seed' });

  const receipt = await service.sendBoost({
    senderId: 'fan-1',
    recipientId: 'creator-1',
    roomId: 'replay-7',
    currency: 'NGN',
    amount: 2000,
    surface: 'REPLAY',
  });

  assert.equal(receipt.surface, 'REPLAY');
  assert.equal(receipt.platformShare, 800);
  assert.equal(receipt.creatorShare, 1200);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 1200);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 800);
});
