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
const { CoinLedgerService } = require('../src/modules/coins/coin-ledger.service') as typeof import('../src/modules/coins/coin-ledger.service');
const { CoinConversionService } = require('../src/modules/coins/coin-conversion.service') as typeof import('../src/modules/coins/coin-conversion.service');

process.env.COIN_CONVERSION_RATE = '0.8';
process.env.COIN_CONVERSION_FEE_PERCENT = '10';

async function fundedCoins(coins: any, userId: string, amount: number, floatNgn: number) {
  const wallet = new WalletService();
  // Seed the platform float that backs issued coins.
  await wallet.recordCredit({ accountId: 'platform:fees', accountType: 'platform', amount: floatNgn, reference: `seed-float` });
  await coins.credit({ userId, amount, reason: 'purchase', idempotencyKey: `seed:${userId}` });
  return wallet;
}

test('conversion quote applies rate and fee percent', () => {
  const coins = new CoinLedgerService();
  const service = new CoinConversionService(coins);
  const quote = service.quote(1000);
  assert.equal(quote.grossAmount, 800); // 1000 * 0.8
  assert.equal(quote.feeAmount, 80); // 10% of 800
  assert.equal(quote.netAmount, 720);
});

test('successful conversion burns coins, credits creator net, and debits the float', async () => {
  const coins = new CoinLedgerService();
  const wallet = await fundedCoins(coins, 'creator-1', 1000, 1000);
  const service = new CoinConversionService(coins, wallet);

  const result = await service.convert({ userId: 'creator-1', coins: 1000 });

  assert.equal(result.status, 'succeeded');
  assert.equal(result.netAmount, 720);
  assert.equal(result.feeAmount, 80);
  assert.equal(coins.getBalance('creator-1').balance, 0);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 720);
  // Float paid out the net; the fee is retained in the float.
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 1000 - 720);
});

test('a repeated conversion reference does not double-convert', async () => {
  const coins = new CoinLedgerService();
  const wallet = await fundedCoins(coins, 'creator-2', 1000, 1000);
  const service = new CoinConversionService(coins, wallet);

  const first = await service.convert({ userId: 'creator-2', coins: 500, reference: 'conv-1' });
  const replay = await service.convert({ userId: 'creator-2', coins: 500, reference: 'conv-1' });

  assert.equal(first.id, replay.id);
  assert.equal(coins.getBalance('creator-2').balance, 500); // only one 500 burn
  assert.equal(wallet.getWallet('creator-2', 'creator').availableBalance, first.netAmount);
});

test('conversion is rejected when the creator lacks enough coins', async () => {
  const coins = new CoinLedgerService();
  const wallet = await fundedCoins(coins, 'creator-3', 100, 1000);
  const service = new CoinConversionService(coins, wallet);

  await assert.rejects(() => service.convert({ userId: 'creator-3', coins: 1000 }), /negative balance/);
  assert.equal(coins.getBalance('creator-3').balance, 100);
  assert.equal(wallet.getWallet('creator-3', 'creator').availableBalance, 0);
});

test('admin can override conversion rate and fee at runtime', async () => {
  const coins = new CoinLedgerService();
  const service = new CoinConversionService(coins);
  service.setConfig({ rate: 1, feePercent: 0 });
  const quote = service.quote(500);
  assert.equal(quote.grossAmount, 500);
  assert.equal(quote.feeAmount, 0);
  assert.equal(quote.netAmount, 500);
});
