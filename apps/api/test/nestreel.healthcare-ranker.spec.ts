import assert from 'node:assert/strict';
import test from 'node:test';

import {
  clamp01,
  NEST_REEL_SAFETY_THRESHOLDS,
  rankNestReelCandidate,
  rankNestReelCandidates,
  scoreEligibleNestReelCandidate,
  type NestReelRankCandidate,
} from '../src/modules/nestreel/nestreel-healthcare-ranker';

function candidate(
  overrides: Partial<NestReelRankCandidate> = {},
): NestReelRankCandidate {
  return {
    id: 'reel-safe-001',
    moderationStatus: 'approved',
    misinformationRisk: 0.08,
    amplificationAllowed: true,
    healthClaimReviewRequired: false,
    professionalEscalationAvailable: true,
    creatorVerified: true,
    creatorTrustTier: 'verified_educator',
    trustScore: 0.88,
    educationalValue: 0.86,
    aiConfidence: 0.82,
    saveRate: 0.54,
    completionRate: 0.72,
    communitySupport: 0.42,
    durationSeconds: 90,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function gatesFor(input: NestReelRankCandidate) {
  return rankNestReelCandidate(input).exclusionReasons.map(
    (failure) => failure.gate,
  );
}

test('NestReel ranker accepts approved safe verified educational content', () => {
  const result = rankNestReelCandidate(candidate());

  assert.equal(result.eligible, true);
  assert.equal(result.exclusionReasons.length, 0);
  assert.ok(result.score > 0);
  assert.ok(result.auditReasons.includes('trust_weighted'));
  assert.ok(result.auditReasons.includes('education_weighted'));
});

test('NestReel ranker excludes every non-approved moderation status', () => {
  for (const moderationStatus of [
    'review_required',
    'rejected',
    'escalated',
  ] as const) {
    const result = rankNestReelCandidate(candidate({ moderationStatus }));

    assert.equal(result.eligible, false);
    assert.ok(gatesFor(candidate({ moderationStatus })).includes('moderationStatus'));
  }
});

test('NestReel ranker excludes explicitly blocked amplification', () => {
  const result = rankNestReelCandidate(
    candidate({ amplificationAllowed: false }),
  );

  assert.equal(result.eligible, false);
  assert.ok(gatesFor(candidate({ amplificationAllowed: false })).includes('amplificationAllowed'));
});

test('NestReel ranker excludes unverified creators', () => {
  const result = rankNestReelCandidate(candidate({ creatorVerified: false }));

  assert.equal(result.eligible, false);
  assert.ok(gatesFor(candidate({ creatorVerified: false })).includes('creatorVerified'));
});

test('NestReel ranker enforces misinformation risk ceiling as an exclusive upper bound', () => {
  const justBelow = rankNestReelCandidate(
    candidate({ misinformationRisk: 0.349 }),
  );
  const atThreshold = rankNestReelCandidate(
    candidate({ misinformationRisk: 0.35 }),
  );
  const aboveThreshold = rankNestReelCandidate(
    candidate({ misinformationRisk: 0.8 }),
  );

  assert.equal(justBelow.eligible, true);
  assert.equal(atThreshold.eligible, false);
  assert.equal(aboveThreshold.eligible, false);
  assert.ok(gatesFor(candidate({ misinformationRisk: 0.35 })).includes('misinformationRisk'));
});

test('NestReel ranker excludes low trust and low educational value', () => {
  const lowTrust = rankNestReelCandidate(candidate({ trustScore: 0.54 }));
  const lowEducation = rankNestReelCandidate(
    candidate({ educationalValue: 0.49 }),
  );

  assert.equal(lowTrust.eligible, false);
  assert.equal(lowEducation.eligible, false);
  assert.ok(gatesFor(candidate({ trustScore: 0.54 })).includes('trustScore'));
  assert.ok(
    gatesFor(candidate({ educationalValue: 0.49 })).includes(
      'educationalValue',
    ),
  );
});

test('NestReel ranker accepts trust and education values exactly at the minimums', () => {
  const result = rankNestReelCandidate(
    candidate({ trustScore: 0.55, educationalValue: 0.5 }),
  );

  assert.equal(result.eligible, true);
});

test('NestReel ranker excludes invalid or overlong durations', () => {
  const overlong = rankNestReelCandidate(candidate({ durationSeconds: 181 }));
  const zero = rankNestReelCandidate(candidate({ durationSeconds: 0 }));

  assert.equal(overlong.eligible, false);
  assert.equal(zero.eligible, false);
  assert.ok(gatesFor(candidate({ durationSeconds: 181 })).includes('durationSeconds'));
});

test('NestReel ranker requires escalation for health-claim content', () => {
  const withoutEscalation = rankNestReelCandidate(
    candidate({
      healthClaimReviewRequired: true,
      professionalEscalationAvailable: false,
    }),
  );
  const missingEscalationField = rankNestReelCandidate({
    ...candidate({ healthClaimReviewRequired: true }),
    professionalEscalationAvailable: undefined,
  });
  const withEscalation = rankNestReelCandidate(
    candidate({
      healthClaimReviewRequired: true,
      professionalEscalationAvailable: true,
    }),
  );

  assert.equal(withoutEscalation.eligible, false);
  assert.equal(missingEscalationField.eligible, false);
  assert.equal(withEscalation.eligible, true);
  assert.ok(
    withoutEscalation.exclusionReasons.some(
      (failure) => failure.gate === 'professionalEscalationAvailable',
    ),
  );
  assert.ok(withEscalation.auditReasons.includes('health_claim_review_required'));
});

test('NestReel ranker prevents legacy monetary metadata from rescuing unsafe content', () => {
  const result = rankNestReelCandidate(
    {
      ...candidate({
      moderationStatus: 'rejected',
      trustScore: 1,
      educationalValue: 1,
      saveRate: 1,
      completionRate: 1,
      communitySupport: 1,
      }),
      amountCoins: 50_000,
      tipSupport: 1,
      boostCoins: 999_999,
      walletBalance: 999_999,
    } as NestReelRankCandidate,
  );

  assert.equal(result.eligible, false);
  assert.equal(result.score, 0);
});

test('NestReel ranker prevents engagement from rescuing unsafe content', () => {
  const result = rankNestReelCandidate(
    candidate({
      misinformationRisk: 0.9,
      saveRate: 1,
      completionRate: 1,
      communitySupport: 1,
    }),
  );

  assert.equal(result.eligible, false);
  assert.equal(result.score, 0);
});

test('NestReel ranker score is invariant under monetary metadata', () => {
  const base = candidate();
  const withMonetaryMetadata = {
    ...base,
    amountCoins: 50_000,
    creatorEarnings: 1_000_000,
    tipSupport: 1,
    boostCoins: 999_999,
    walletState: 'funded',
  } as NestReelRankCandidate;

  const baseResult = rankNestReelCandidate(base);
  const moneyResult = rankNestReelCandidate(withMonetaryMetadata);

  assert.equal(scoreEligibleNestReelCandidate(withMonetaryMetadata), scoreEligibleNestReelCandidate(base));
  assert.equal(moneyResult.score, baseResult.score);
  assert.deepEqual(
    Object.keys(moneyResult.normalizedSignals).sort(),
    [
      'aiConfidence',
      'communitySupport',
      'completionRate',
      'educationalValue',
      'misinformationSafety',
      'saveRate',
      'trustScore',
    ],
  );
  assert.doesNotMatch(
    moneyResult.auditReasons.join(' '),
    /tip|boost|wallet|payment|commerce|earning/i,
  );
});

test('NestReel ranker keeps trust and education stronger than maximum engagement', () => {
  const trustedEducational = candidate({
    id: 'trusted-education',
    trustScore: 0.92,
    educationalValue: 0.92,
    aiConfidence: 0.9,
    saveRate: 0,
    completionRate: 0,
    communitySupport: 0,
  });
  const engagementHeavyMinimum = candidate({
    id: 'engagement-heavy',
    trustScore: 0.55,
    educationalValue: 0.5,
    aiConfidence: 0.5,
    saveRate: 1,
    completionRate: 1,
    communitySupport: 1,
  });

  assert.ok(
    scoreEligibleNestReelCandidate(trustedEducational) >
      scoreEligibleNestReelCandidate(engagementHeavyMinimum),
  );
});

test('NestReel ranker sorting is deterministic by eligibility, score, createdAt, id, and input order', () => {
  const results = rankNestReelCandidates([
    candidate({ id: 'unsafe', moderationStatus: 'rejected' }),
    candidate({
      id: 'older-high',
      trustScore: 0.9,
      educationalValue: 0.9,
      createdAt: '2026-01-01T00:00:00.000Z',
    }),
    candidate({
      id: 'newer-high',
      trustScore: 0.9,
      educationalValue: 0.9,
      createdAt: '2026-01-02T00:00:00.000Z',
    }),
    candidate({
      id: 'a-same-time',
      trustScore: 0.9,
      educationalValue: 0.9,
      createdAt: '2026-01-02T00:00:00.000Z',
    }),
  ]);

  assert.deepEqual(
    results.map((result) => result.id),
    ['a-same-time', 'newer-high', 'older-high', 'unsafe'],
  );
});

test('NestReel ranker normalizes non-finite numeric signals safely', () => {
  const result = rankNestReelCandidate(
    candidate({
      trustScore: Number.NaN,
      educationalValue: Number.POSITIVE_INFINITY,
      misinformationRisk: Number.NaN,
    }),
  );

  assert.equal(result.eligible, false);
  assert.ok(result.exclusionReasons.some((failure) => failure.gate === 'trustScore'));
  assert.ok(
    result.exclusionReasons.some(
      (failure) => failure.gate === 'misinformationRisk',
    ),
  );
  assert.equal(clamp01(Number.NaN), 0);
});

test('NestReel ranker constants match the current LifeNest safety policy', () => {
  assert.equal(NEST_REEL_SAFETY_THRESHOLDS.maxDurationSeconds, 180);
  assert.equal(NEST_REEL_SAFETY_THRESHOLDS.minTrustScore, 0.55);
  assert.equal(NEST_REEL_SAFETY_THRESHOLDS.minEducationalValue, 0.5);
  assert.equal(NEST_REEL_SAFETY_THRESHOLDS.maxMisinformationRisk, 0.35);
});
