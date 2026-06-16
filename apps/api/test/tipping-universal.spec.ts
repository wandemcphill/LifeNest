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
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  if (request.includes('wallet/wallet.service')) {
    return { WalletService: class WalletService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { normalizeTipTargetType, TIP_TARGET_TYPES } = require('../src/modules/tipping/tip-target-type') as typeof import('../src/modules/tipping/tip-target-type');
const { TipCommissionConfig } = require('../src/modules/tipping/tip-commission.config') as typeof import('../src/modules/tipping/tip-commission.config');
const { TippingService } = require('../src/modules/tipping/tipping.service') as typeof import('../src/modules/tipping/tipping.service');

test('TipTargetType covers the polymorphic targets including live surfaces', () => {
  assert.deepEqual(
    [...TIP_TARGET_TYPES],
    ['VIDEO', 'PHOTO', 'REEL', 'PROFILE', 'LIVESTREAM', 'ROOM', 'REPLAY'],
  );
});

test('normalizeTipTargetType maps canonical, aliases, and unknowns', () => {
  assert.equal(normalizeTipTargetType('VIDEO'), 'VIDEO');
  assert.equal(normalizeTipTargetType('reels'), 'REEL');
  assert.equal(normalizeTipTargetType('nestreel'), 'REEL');
  assert.equal(normalizeTipTargetType('picture'), 'PHOTO');
  assert.equal(normalizeTipTargetType('creator'), 'PROFILE');
  assert.equal(normalizeTipTargetType('live'), 'LIVESTREAM');
  assert.equal(normalizeTipTargetType('LiveStream'), 'LIVESTREAM');
  assert.equal(normalizeTipTargetType('room'), 'ROOM');
  assert.equal(normalizeTipTargetType('rooms'), 'ROOM');
  assert.equal(normalizeTipTargetType('replay'), 'REPLAY');
  assert.equal(normalizeTipTargetType('vod'), 'REPLAY');
  assert.equal(normalizeTipTargetType('bogus'), undefined);
  assert.equal(normalizeTipTargetType(undefined), undefined);
});

test('TipCommissionConfig defaults to 40 and clamps', () => {
  const config = new TipCommissionConfig();
  assert.equal(config.getPercent(), 40);
  assert.equal(config.setPercent(25), 25);
  assert.throws(() => config.setPercent(120), /between 0 and 100/);
  assert.throws(() => new TipCommissionConfig(-5), /between 0 and 100/);
});

test('tip split uses the configurable commission instead of hardcoded 40%', () => {
  const defaultService = new TippingService(undefined, undefined, undefined, new TipCommissionConfig(40));
  assert.deepEqual(defaultService.sendTip(100), { creatorShare: 60, platformShare: 40 });

  const discounted = new TippingService(undefined, undefined, undefined, new TipCommissionConfig(20));
  assert.deepEqual(discounted.sendTip(100), { creatorShare: 80, platformShare: 20 });

  discounted.setCommissionPercent(10);
  assert.deepEqual(discounted.sendTip(100), { creatorShare: 90, platformShare: 10 });
  assert.equal(discounted.getCommissionPercent(), 10);
});
