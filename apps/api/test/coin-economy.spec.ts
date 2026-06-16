import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(): void {} error(): void {} log(): void {} verbose(): void {} warn(): void {} },
  mixin: <T>(cls: T): T => cls,
  SetMetadata: () => () => undefined,
  Global: () => () => undefined,
  Inject: () => () => undefined,
  Injectable: () => () => undefined,
  Module: () => () => undefined,
  Optional: () => () => undefined,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

moduleWithLoad._load = function loadWithStubs(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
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
  if (request.includes('notifications/notification.service')) {
    return { NotificationService: class NotificationService {} };
  }
  if (request.includes('audit/audit.service')) {
    return { AuditService: class AuditService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import('../src/modules/wallet/wallet.service');
const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import('../src/modules/payments/payment.service');
const { CoinLedgerService } = require('../src/modules/coins/coin-ledger.service') as typeof import('../src/modules/coins/coin-ledger.service');
const { CoinPurchaseService } = require('../src/modules/coins/coin-purchase.service') as typeof import('../src/modules/coins/coin-purchase.service');

// Ensure the sandbox payment path is used (no live provider secret in tests).
delete process.env.PAYSTACK_SECRET_KEY;
delete process.env.KORAPAY_SECRET_KEY;

function createServices() {
  const wallet = new WalletService();
  const payments = new PaymentService(wallet);
  const coins = new CoinLedgerService();
  const purchases = new CoinPurchaseService(payments, coins, wallet);
  purchases.onModuleInit();
  return { wallet, payments, coins, purchases };
}

async function paidWebhook(payments: any, reference: string, eventId: string) {
  return payments.processWebhook({ provider: 'paystack', eventId, reference, status: 'success', payload: {} });
}

// ---- CoinLedgerService invariants ----

test('coin ledger credit increases balance and builds an intact hash chain', async () => {
  const coins = new CoinLedgerService();
  const a = await coins.credit({ userId: 'u1', amount: 100, reason: 'purchase', idempotencyKey: 'k1' });
  const b = await coins.credit({ userId: 'u1', amount: 500, reason: 'purchase', idempotencyKey: 'k2' });

  assert.equal(coins.getBalance('u1').balance, 600);
  assert.equal(coins.getBalance('u1').lifetimeEarned, 600);
  assert.equal(a.previousHash, 'coin-genesis');
  assert.equal(b.previousHash, a.entryHash);
  assert.equal(coins.verifyIntegrity('u1'), true);
});

test('coin ledger credit is idempotent per idempotencyKey (no double credit)', async () => {
  const coins = new CoinLedgerService();
  const first = await coins.credit({ userId: 'u1', amount: 1000, reason: 'purchase', idempotencyKey: 'dupe' });
  const replay = await coins.credit({ userId: 'u1', amount: 1000, reason: 'purchase', idempotencyKey: 'dupe' });

  assert.equal(first.id, replay.id);
  assert.equal(coins.getBalance('u1').balance, 1000);
  assert.equal(coins.listEntries('u1').length, 1);
});

test('coin ledger debit cannot create a negative balance', async () => {
  const coins = new CoinLedgerService();
  await coins.credit({ userId: 'u1', amount: 100, reason: 'purchase', idempotencyKey: 'c' });
  await assert.rejects(
    () => coins.debit({ userId: 'u1', amount: 500, reason: 'purchase_reversal', idempotencyKey: 'd' }),
    /negative balance/,
  );
  assert.equal(coins.getBalance('u1').balance, 100);
});

// ---- CoinPurchaseService catalogue ----

test('coin packages expose the supported tiers', () => {
  const { purchases } = createServices();
  const tiers = purchases.listPackages().map((p) => p.coins);
  assert.deepEqual(tiers, [100, 500, 1000, 5000, 10000]);
});

test('unsupported coin package is rejected before any payment is created', async () => {
  const { purchases, payments } = createServices();
  await assert.rejects(() => purchases.initiatePurchase({ userId: 'u1', coins: 250 }), /Unsupported coin package/);
  assert.equal(payments.listTransactions().length, 0);
});

// ---- Full purchase fulfillment ----

test('successful coin purchase credits the coin wallet exactly once after a paid webhook', async () => {
  const { purchases, payments, coins, wallet } = createServices();
  const { coinPurchase, payment } = await purchases.initiatePurchase({ userId: 'buyer-1', coins: 1000 });

  assert.equal(coinPurchase.status, 'pending');
  assert.equal(payment.purpose, 'coin_purchase');
  assert.equal(coins.getBalance('buyer-1').balance, 0);

  const webhook = await paidWebhook(payments, coinPurchase.paymentReference, 'evt-coin-1');
  assert.equal(webhook.accepted, true);

  assert.equal(coins.getBalance('buyer-1').balance, 1000);
  assert.equal(purchases.getPurchase(coinPurchase.paymentReference)?.status, 'succeeded');
  // NGN proceeds back the issued coins in the platform float wallet.
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, coinPurchase.amount);
});

test('duplicate paid webhook fulfills the coin purchase exactly once', async () => {
  const { purchases, payments, coins } = createServices();
  const { coinPurchase } = await purchases.initiatePurchase({ userId: 'buyer-2', coins: 5000 });

  const first = await paidWebhook(payments, coinPurchase.paymentReference, 'evt-coin-dupe');
  const replay = await paidWebhook(payments, coinPurchase.paymentReference, 'evt-coin-dupe');

  assert.equal(first.accepted, true);
  assert.equal(replay.duplicate, true);
  assert.equal(coins.getBalance('buyer-2').balance, 5000);
  assert.equal(coins.listEntries('buyer-2').length, 1);
});

test('a refund/reversed webhook debits the issued coins back and unwinds the float', async () => {
  const { purchases, payments, coins, wallet } = createServices();
  const { coinPurchase } = await purchases.initiatePurchase({ userId: 'buyer-3', coins: 500 });

  await paidWebhook(payments, coinPurchase.paymentReference, 'evt-coin-paid-3');
  assert.equal(coins.getBalance('buyer-3').balance, 500);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, coinPurchase.amount);

  const reversed = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-coin-reversed-3',
    reference: coinPurchase.paymentReference,
    status: 'reversed',
    payload: {},
  });
  assert.equal(reversed.accepted, true);
  assert.equal(coins.getBalance('buyer-3').balance, 0);
  assert.equal(purchases.getPurchase(coinPurchase.paymentReference)?.status, 'reversed');
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 0);
});
