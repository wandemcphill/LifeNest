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
  return originalLoad(request, parent, isMain);
};

const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import('../src/modules/wallet/wallet.service');
const { TreasuryService } = require('../src/modules/treasury/treasury.service') as typeof import('../src/modules/treasury/treasury.service');
const { TreasurySweepScheduler } = require('../src/modules/treasury/treasury-sweep.scheduler') as typeof import('../src/modules/treasury/treasury-sweep.scheduler');

test('treasury snapshot aggregates platform balance, creator liabilities, and payouts', async () => {
  const wallet = new WalletService();
  // Revenue into the platform treasury.
  await wallet.recordCredit({ accountId: 'platform:fees', accountType: 'platform', amount: 50000, reference: 'rev-1' });
  // Creator liabilities (owed out).
  await wallet.recordCredit({ accountId: 'creator-1', accountType: 'creator', amount: 8000, reference: 'c1' });
  await wallet.recordCredit({ accountId: 'pro-1', accountType: 'professional', amount: 2000, reference: 'p1' });
  // A reserved (pending) platform payout debits the platform wallet immediately.
  await wallet.requestPayout({ accountId: 'platform:fees', accountType: 'platform', amount: 5000, reference: 'po-1' });

  const treasury = new TreasuryService(wallet);
  const snapshot = treasury.getSnapshot('NGN');

  assert.equal(snapshot.availableBalance, 45000);
  assert.equal(snapshot.pendingPayouts, 5000);
  assert.equal(snapshot.withdrawnBalance, 0);
  assert.equal(snapshot.creatorLiabilities, 10000);
  // total = available + pending + withdrawn
  assert.equal(snapshot.totalTreasury, 50000);
  assert.equal(snapshot.currency, 'NGN');
});

test('sweep scheduler is disabled by default and parses intervals', () => {
  delete process.env.PLATFORM_SWEEP_ENABLED;
  const wallet = new WalletService();
  const scheduler = new TreasurySweepScheduler(new TreasuryService(wallet));
  assert.equal(scheduler.isEnabled(), false);

  process.env.PLATFORM_SWEEP_INTERVAL = '24h';
  assert.equal(scheduler.intervalMs(), 24 * 60 * 60_000);
  process.env.PLATFORM_SWEEP_INTERVAL = '30m';
  assert.equal(scheduler.intervalMs(), 30 * 60_000);
  process.env.PLATFORM_SWEEP_INTERVAL = '900s';
  assert.equal(scheduler.intervalMs(), 900_000);
  delete process.env.PLATFORM_SWEEP_INTERVAL;
});

test('sweep withdraws only the surplus above the threshold', async () => {
  const wallet = new WalletService();
  await wallet.recordCredit({ accountId: 'platform:fees', accountType: 'platform', amount: 1_500_000, reference: 'rev' });

  const withdrawals: any[] = [];
  const platformPayouts = {
    async withdraw(input: any) {
      withdrawals.push(input);
      return { platformPayout: { id: 'pp-1', status: 'processing' } };
    },
  };
  process.env.PLATFORM_SWEEP_THRESHOLD = '1000000';
  process.env.PLATFORM_SWEEP_ACCOUNT_NUMBER = '0123456789';
  process.env.PLATFORM_SWEEP_BANK_CODE = '058';

  const scheduler = new TreasurySweepScheduler(new TreasuryService(wallet), platformPayouts as any);
  const swept = await scheduler.runOnce();

  assert.equal(swept, 500000);
  assert.equal(withdrawals.length, 1);
  assert.equal(withdrawals[0].amount, 500000);
  assert.equal(withdrawals[0].destination.accountNumber, '0123456789');

  delete process.env.PLATFORM_SWEEP_THRESHOLD;
  delete process.env.PLATFORM_SWEEP_ACCOUNT_NUMBER;
  delete process.env.PLATFORM_SWEEP_BANK_CODE;
});

test('sweep does nothing when balance is below the threshold', async () => {
  const wallet = new WalletService();
  await wallet.recordCredit({ accountId: 'platform:fees', accountType: 'platform', amount: 200000, reference: 'rev' });
  const platformPayouts = { async withdraw() { throw new Error('should not withdraw'); } };
  process.env.PLATFORM_SWEEP_THRESHOLD = '1000000';
  const scheduler = new TreasurySweepScheduler(new TreasuryService(wallet), platformPayouts as any);
  assert.equal(await scheduler.runOnce(), 0);
  delete process.env.PLATFORM_SWEEP_THRESHOLD;
});
