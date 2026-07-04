import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStubProxy = createNestCommonStub({});

moduleWithLoad._load = function loadWithStubs(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { LifeCreditsService } =
  require('../src/modules/life-credits/life-credits.service') as typeof import('../src/modules/life-credits/life-credits.service');

test('earning credits increases the balance by the reason amount', async () => {
  const service = new LifeCreditsService();
  await service.earn({ userId: 'u1', reason: 'health_screening', reference: 'r1' });
  assert.equal(service.getBalance('u1'), 50);
  await service.earn({ userId: 'u1', reason: 'referral', reference: 'r2' });
  assert.equal(service.getBalance('u1'), 80);
});

test('earning is idempotent per (user, reference)', async () => {
  const service = new LifeCreditsService();
  await service.earn({ userId: 'u1', reason: 'campaign_volunteer', reference: 'r1' });
  await service.earn({ userId: 'u1', reason: 'campaign_volunteer', reference: 'r1' });
  assert.equal(service.getBalance('u1'), 100);
  assert.equal(service.listEntries('u1').length, 1);
});

test('redeeming reduces the balance and is idempotent', async () => {
  const service = new LifeCreditsService();
  await service.earn({ userId: 'u1', reason: 'campaign_volunteer', reference: 'e1' });
  await service.redeem({
    userId: 'u1',
    redemption: 'lab_discount',
    amount: 40,
    reference: 'rd1',
  });
  assert.equal(service.getBalance('u1'), 60);
  await service.redeem({
    userId: 'u1',
    redemption: 'lab_discount',
    amount: 40,
    reference: 'rd1',
  });
  assert.equal(service.getBalance('u1'), 60); // replayed, not re-charged
});

test('cannot redeem more than the balance', async () => {
  const service = new LifeCreditsService();
  await service.earn({ userId: 'u1', reason: 'appointment_kept', reference: 'e1' }); // 15
  await assert.rejects(
    service.redeem({
      userId: 'u1',
      redemption: 'pharmacy_discount',
      amount: 50,
      reference: 'rd1',
    }),
    /Not enough Life Credits/,
  );
  assert.equal(service.getBalance('u1'), 15);
});

test('there is no cash-out — the service exposes no convert-to-cash method', () => {
  const service = new LifeCreditsService() as unknown as Record<string, unknown>;
  assert.equal(typeof service.convert, 'undefined');
  assert.equal(typeof service.cashOut, 'undefined');
  assert.equal(typeof service.withdraw, 'undefined');
});
