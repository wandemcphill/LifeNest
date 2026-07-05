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
  return originalLoad(request, parent, isMain);
};

const { CommissionPolicyService } = require('../src/modules/commission-policy/commission-policy.service') as typeof import('../src/modules/commission-policy/commission-policy.service');

test('defaults are behaviour-preserving: every fiat category resolves 40/60', () => {
  const policy = new CommissionPolicyService();
  const consult = policy.resolve('consultation', 1000);
  assert.equal(consult.platformAmount, 400);
  assert.equal(consult.recipientAmount, 600);
  assert.equal(consult.effectivePercent, 40);

  const tip = policy.resolve('tip', 250);
  assert.equal(tip.platformAmount, 100);
  assert.equal(tip.recipientAmount, 150);
});

test('coins are closed-loop: coin_tip takes no cut by default', () => {
  const policy = new CommissionPolicyService();
  const outcome = policy.resolve('coin_tip', 500);
  assert.equal(outcome.kind, 'none');
  assert.equal(outcome.platformAmount, 0);
  assert.equal(outcome.recipientAmount, 500);
});

test('value is always conserved: platform + recipient equals gross', () => {
  const policy = new CommissionPolicyService({ consultation: { kind: 'percent', pct: 12 } });
  const outcome = policy.resolve('consultation', 999);
  const total = Math.round((outcome.platformAmount + outcome.recipientAmount) * 100) / 100;
  assert.equal(total, 999);
});

test('percent_capped floors tiny orders and caps large ones', () => {
  const policy = new CommissionPolicyService({
    prescription: { kind: 'percent_capped', pct: 5, floor: 100, cap: 2000 },
  });
  // 5% of 500 = 25, floored to 100
  assert.equal(policy.resolve('prescription', 500).platformAmount, 100);
  // 5% of 200000 = 10000, capped to 2000
  assert.equal(policy.resolve('prescription', 200000).platformAmount, 2000);
  // 5% of 20000 = 1000, within [100, 2000]
  assert.equal(policy.resolve('prescription', 20000).platformAmount, 1000);
});

test('a flat fee never exceeds the gross', () => {
  const policy = new CommissionPolicyService({ order: { kind: 'flat', amount: 300 } });
  assert.equal(policy.resolve('order', 1000).platformAmount, 300);
  assert.equal(policy.resolve('order', 200).platformAmount, 200); // clamped to gross
});

test('a policy above the category ceiling is rejected at construction', () => {
  assert.throws(
    () => new CommissionPolicyService({ coin_tip: { kind: 'percent', pct: 10 } }),
    /within 0–0/,
  );
});

test('setPolicy re-prices a category at runtime', () => {
  const policy = new CommissionPolicyService();
  policy.setPolicy('consultation', { kind: 'percent', pct: 15 });
  assert.equal(policy.resolve('consultation', 1000).platformAmount, 150);
});

test('content_license prices B2B licensing at its configured rate', () => {
  const policy = new CommissionPolicyService({ content_license: { kind: 'percent', pct: 18 } });
  const outcome = policy.resolve('content_license', 1000);
  assert.equal(outcome.platformAmount, 180);
  assert.equal(outcome.recipientAmount, 820);
});
