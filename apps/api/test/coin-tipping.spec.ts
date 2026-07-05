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
  if (request.includes('notifications/notification.service')) {
    return { NotificationService: class NotificationService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { CoinLedgerService } = require('../src/modules/coins/coin-ledger.service') as typeof import('../src/modules/coins/coin-ledger.service');
const { CoinTippingService, PLATFORM_COINS_ACCOUNT } = require('../src/modules/coins/coin-tipping.service') as typeof import('../src/modules/coins/coin-tipping.service');

async function seed(ledger: any, userId: string, coins: number) {
  await ledger.credit({ userId, amount: coins, reason: 'purchase', idempotencyKey: `seed:${userId}:${coins}` });
}

test('coin tip takes no platform cut — creator receives the full amount, notifies', async () => {
  const ledger = new CoinLedgerService();
  await seed(ledger, 'fan-1', 1000);
  const notes: any[] = [];
  const service = new CoinTippingService(
    ledger,
    undefined,
    { enqueueDurable: async (n: any) => notes.push(n) } as any,
    { log() {} } as any,
  );

  const result = await service.sendCoinTip({
    senderId: 'fan-1',
    recipientId: 'creator-1',
    coins: 500,
    targetType: 'video',
  });

  assert.equal(result.currency, 'COINS');
  assert.equal(result.targetType, 'VIDEO');
  // Closed-loop: no cut at tip time (margin is the purchase spread + cashout fee).
  assert.equal(result.platformCut, 0);
  assert.equal(result.creatorAmount, 500);
  assert.equal(result.platformPercentage, 0);
  assert.equal(ledger.getBalance('fan-1').balance, 500);
  assert.equal(ledger.getBalance('creator-1').balance, 500);
  assert.equal(ledger.getBalance(PLATFORM_COINS_ACCOUNT).balance, 0);
  // conservation: creator + platform == debited
  assert.equal(result.creatorAmount + result.platformCut, result.coins);
  assert.equal(notes.length, 1);
  assert.equal(notes[0].userId, 'creator-1');
});

test('coin tip is idempotent per reference — no double debit', async () => {
  const ledger = new CoinLedgerService();
  await seed(ledger, 'fan-1', 1000);
  const service = new CoinTippingService(ledger);

  const first = await service.sendCoinTip({ senderId: 'fan-1', recipientId: 'creator-1', coins: 500, reference: 'TIP-1' });
  const second = await service.sendCoinTip({ senderId: 'fan-1', recipientId: 'creator-1', coins: 500, reference: 'TIP-1' });

  assert.equal(first.reference, second.reference);
  assert.equal(ledger.getBalance('fan-1').balance, 500);
  assert.equal(ledger.getBalance('creator-1').balance, 500);
});

test('coin tip rejects insufficient balance without partial movement', async () => {
  const ledger = new CoinLedgerService();
  await seed(ledger, 'fan-1', 100);
  const service = new CoinTippingService(ledger);

  await assert.rejects(
    service.sendCoinTip({ senderId: 'fan-1', recipientId: 'creator-1', coins: 500 }),
    /negative balance/,
  );
  assert.equal(ledger.getBalance('fan-1').balance, 100);
  assert.equal(ledger.getBalance('creator-1').balance, 0);
});

test('coin tip rejects self-tip and non-positive amounts', async () => {
  const ledger = new CoinLedgerService();
  const service = new CoinTippingService(ledger);
  await assert.rejects(service.sendCoinTip({ senderId: 'a', recipientId: 'a', coins: 10 }), /yourself/);
  await assert.rejects(service.sendCoinTip({ senderId: 'a', recipientId: 'b', coins: 0 }), /positive integer/);
  await assert.rejects(service.sendCoinTip({ senderId: 'a', recipientId: 'b', coins: 1.5 }), /positive integer/);
});

test('the platform coins account never accrues from tips (no double-dip on the spread)', async () => {
  const ledger = new CoinLedgerService();
  await seed(ledger, 'fan-1', 100);
  const service = new CoinTippingService(ledger);
  await service.sendCoinTip({ senderId: 'fan-1', recipientId: 'creator-1', coins: 100 });
  assert.equal(ledger.getBalance('creator-1').balance, 100);
  assert.equal(ledger.getBalance(PLATFORM_COINS_ACCOUNT).balance, 0);
});
