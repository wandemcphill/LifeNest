import assert from 'node:assert/strict';
import test from 'node:test';
import { checkEligibility } from '../src/modules/eligibility/eligibility.core.ts';

test('a healthy adult within interval is eligible', () => {
  const r = checkEligibility('blood', {
    ageYears: 30,
    weightKg: 70,
    daysSinceLastDonation: 120,
  });
  assert.equal(r.result, 'eligible');
  assert.equal(r.reasons.length, 0);
});

test('HIV or hepatitis positive is a permanent deferral', () => {
  assert.equal(checkEligibility('blood', { hivPositive: true }).result, 'deferred_permanent');
  assert.equal(
    checkEligibility('blood', { hepatitisPositive: true }).result,
    'deferred_permanent',
  );
});

test('donating too soon defers temporarily with a next-eligible date', () => {
  const r = checkEligibility('blood', { daysSinceLastDonation: 30 });
  assert.equal(r.result, 'deferred_temporary');
  assert.ok(r.nextEligibleAt);
  assert.match(r.reasons[0], /90 days/);
});

test('recent malaria defers temporarily', () => {
  const r = checkEligibility('blood', { hadMalariaRecently: true });
  assert.equal(r.result, 'deferred_temporary');
  assert.ok(r.nextEligibleAt);
});

test('age/weight thresholds route to facility review (no clock)', () => {
  const r = checkEligibility('blood', { ageYears: 16, weightKg: 45 });
  assert.equal(r.result, 'needs_review');
  assert.equal(r.nextEligibleAt, undefined);
});

test('plasma has a shorter interval than blood', () => {
  // 20 days since last plasma donation → eligible (interval 14).
  assert.equal(
    checkEligibility('plasma', { daysSinceLastDonation: 20 }).result,
    'eligible',
  );
  // 20 days since last blood donation → still deferred (interval 90).
  assert.equal(
    checkEligibility('blood', { daysSinceLastDonation: 20 }).result,
    'deferred_temporary',
  );
});

test('every result carries the educational, defer-to-facility note', () => {
  const r = checkEligibility('blood', {});
  assert.match(r.educational, /verified blood bank or clinic/);
});
