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
  if (request.includes('operational-outbox.service')) {
    return { OperationalOutboxService: class OperationalOutboxService {} };
  }
  if (request === '../realtime' || request.endsWith('/realtime')) {
    return { RealtimeEventService: class RealtimeEventService {} };
  }
  if (request.includes('healthcare-pilot-operations.service')) {
    return { HealthcarePilotOperationsService: class HealthcarePilotOperationsService {} };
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
const { PostingFeeService } = require('../src/modules/posting-fees/posting-fee.service') as typeof import('../src/modules/posting-fees/posting-fee.service');
const { PostingFeeConfig } = require('../src/modules/posting-fees/posting-fee.config') as typeof import('../src/modules/posting-fees/posting-fee.config');

async function fundedCreator(amount: number) {
  const wallet = new WalletService();
  await wallet.recordCredit({ accountId: 'creator-1', accountType: 'creator', amount, reference: `seed-${amount}` });
  return wallet;
}

test('charges the creator wallet and credits platform:fees for a video post', async () => {
  const wallet = await fundedCreator(5000);
  const service = new PostingFeeService(wallet, new PostingFeeConfig({ VIDEO: 500 }));

  const receipt = await service.chargeForPost({ creatorId: 'creator-1', postType: 'VIDEO', reference: 'reel-1' });

  assert.equal(receipt.charged, true);
  assert.equal(receipt.fee, 500);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 4500);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 500);
});

test('a zero fee is free — no charge, no ledger movement', async () => {
  const wallet = await fundedCreator(5000);
  const service = new PostingFeeService(wallet, new PostingFeeConfig({ PHOTO: 0 }));

  const receipt = await service.chargeForPost({ creatorId: 'creator-1', postType: 'PHOTO', reference: 'photo-1' });

  assert.equal(receipt.charged, false);
  assert.equal(receipt.fee, 0);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 5000);
});

test('insufficient balance blocks the post (no payment → no publish)', async () => {
  const wallet = await fundedCreator(100);
  const service = new PostingFeeService(wallet, new PostingFeeConfig({ FEATURED: 1000 }));

  await assert.rejects(
    service.chargeForPost({ creatorId: 'creator-1', postType: 'FEATURED', reference: 'feat-1' }),
    /negative available balance/,
  );
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 100);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 0);
});

test('idempotent per reference — retried publish does not double-charge', async () => {
  const wallet = await fundedCreator(5000);
  const service = new PostingFeeService(wallet, new PostingFeeConfig({ VIDEO: 500 }));

  await service.chargeForPost({ creatorId: 'creator-1', postType: 'VIDEO', reference: 'reel-9' });
  await service.chargeForPost({ creatorId: 'creator-1', postType: 'VIDEO', reference: 'reel-9' });

  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 4500);
});

test('admin can update fees at runtime', () => {
  const wallet = new WalletService();
  const service = new PostingFeeService(wallet, new PostingFeeConfig());
  const updated = service.updateFees({ PHOTO: 200, VIDEO: 750, FEATURED: 1500 });
  assert.deepEqual(updated, { PHOTO: 200, VIDEO: 750, FEATURED: 1500 });
  assert.throws(() => service.updateFees({ VIDEO: -5 }), /non-negative/);
});
