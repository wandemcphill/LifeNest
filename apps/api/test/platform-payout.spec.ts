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
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import('../src/modules/wallet/wallet.service');
const { PayoutService } = require('../src/modules/payments/payout.service') as typeof import('../src/modules/payments/payout.service');
const { PlatformPayoutService } = require('../src/modules/payments/platform-payout.service') as typeof import('../src/modules/payments/platform-payout.service');
const { PaymentProviderRegistry } = require('../src/modules/payments/providers/provider-registry') as typeof import('../src/modules/payments/providers/provider-registry');

const silent = { warn() {}, log() {} };

async function platformWallet(amount: number) {
  const wallet = new WalletService();
  await wallet.recordCredit({
    accountId: 'platform:fees',
    accountType: 'platform',
    amount,
    reference: `platform-seed-${amount}`,
  });
  return wallet;
}

function auditSpy() {
  const events: any[] = [];
  return { spy: { log: (e: any) => events.push(e) } as any, events };
}

function services(wallet: any, audit: any, disburse: () => Promise<any>) {
  const registry = new PaymentProviderRegistry({ autoFailover: false }, silent);
  const paystack = { disburse: async () => disburse() } as any;
  const korapay = { disburse: async () => ({}) } as any;
  const payouts = new PayoutService(wallet, registry, paystack, korapay);
  const platform = new PlatformPayoutService(payouts, undefined, audit);
  return { platform };
}

const destination = { accountNumber: '0123456789', bankCode: '058', accountName: 'LifeNest Ltd' };

test('successful platform withdrawal debits platform:fees and records succeeded + audit', async () => {
  const wallet = await platformWallet(10000);
  const { spy, events } = auditSpy();
  const { platform } = services(wallet, spy, async () => ({
    provider: 'paystack',
    status: 'success',
    providerReference: 'ps-platform-1',
    raw: {},
  }));

  const { platformPayout } = await platform.withdraw({
    amount: 4000,
    provider: 'paystack',
    adminId: 'admin-1',
    destination,
  });

  assert.equal(platformPayout.status, 'succeeded');
  assert.equal(platformPayout.sourceAccount, 'platform:fees');
  assert.equal(platformPayout.initiatedBy, 'admin-1');
  assert.equal(platformPayout.providerReference, 'ps-platform-1');
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 6000);
  assert.ok(events.some((e) => e.action === 'platform.payout.initiated'));
  assert.ok(events.some((e) => e.action === 'platform.payout.succeeded'));
});

test('insufficient platform balance is rejected and recorded failed without debit', async () => {
  const wallet = await platformWallet(1000);
  const { spy } = auditSpy();
  let called = 0;
  const { platform } = services(wallet, spy, async () => {
    called += 1;
    return { provider: 'paystack', status: 'success', raw: {} };
  });

  const { platformPayout, rejection } = await platform.withdraw({
    amount: 4000,
    provider: 'paystack',
    adminId: 'admin-1',
    destination,
  });

  assert.equal((rejection as any)?.reason, 'insufficient_funds');
  assert.equal(platformPayout.status, 'failed');
  assert.equal(called, 0);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 1000);
});

test('duplicate reference is idempotent — no second debit', async () => {
  const wallet = await platformWallet(10000);
  const { spy } = auditSpy();
  const { platform } = services(wallet, spy, async () => ({
    provider: 'paystack',
    status: 'success',
    providerReference: 'ps-platform-2',
    raw: {},
  }));

  const first = await platform.withdraw({ amount: 4000, reference: 'PLAT-DUPE', adminId: 'admin-1', destination });
  const second = await platform.withdraw({ amount: 4000, reference: 'PLAT-DUPE', adminId: 'admin-1', destination });

  assert.equal(first.platformPayout.id, second.platformPayout.id);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 6000);
});

test('non-admin actor is rejected', async () => {
  const wallet = await platformWallet(10000);
  const { spy } = auditSpy();
  const { platform } = services(wallet, spy, async () => ({ provider: 'paystack', status: 'success', raw: {} }));
  await assert.rejects(
    platform.withdraw({ amount: 4000, adminId: '', destination }),
    /authenticated admin/,
  );
});
