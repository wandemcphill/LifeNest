export type NestReelRankModerationStatus =
  | 'approved'
  | 'review_required'
  | 'rejected'
  | 'escalated';

export interface NestReelRankCandidate {
  id: string;
  moderationStatus: NestReelRankModerationStatus;
  misinformationRisk: number;
  amplificationAllowed?: boolean;
  healthClaimReviewRequired: boolean;
  professionalEscalationAvailable?: boolean;
  creatorVerified: boolean;
  creatorTrustTier: string;
  trustScore: number;
  educationalValue: number;
  aiConfidence: number;
  saveRate: number;
  completionRate: number;
  communitySupport: number;
  durationSeconds: number;
  createdAt?: string | Date;
}

export interface NestReelNormalizedSignals {
  trustScore: number;
  educationalValue: number;
  misinformationSafety: number;
  aiConfidence: number;
  saveRate: number;
  completionRate: number;
  communitySupport: number;
}

export interface NestReelGateFailure {
  gate: string;
  reason: string;
}

export interface NestReelRankResult {
  id: string;
  eligible: boolean;
  score: number;
  exclusionReasons: NestReelGateFailure[];
  auditReasons: string[];
  normalizedSignals: NestReelNormalizedSignals;
  createdAt?: string | Date;
  inputIndex: number;
}

export const NEST_REEL_SAFETY_THRESHOLDS = {
  maxDurationSeconds: 180,
  minTrustScore: 0.55,
  minEducationalValue: 0.5,
  maxMisinformationRisk: 0.35,
} as const;

export const NEST_REEL_SCORE_WEIGHTS = {
  trustScore: 0.32,
  educationalValue: 0.24,
  misinformationSafety: 0.16,
  aiConfidence: 0.1,
  saveRate: 0.05,
  completionRate: 0.05,
  communitySupport: 0.025,
} as const;

function finiteOrZero(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, finiteOrZero(value)));
}

export function normalizeNestReelSignals(
  candidate: NestReelRankCandidate,
): NestReelNormalizedSignals {
  return {
    trustScore: clamp01(candidate.trustScore),
    educationalValue: clamp01(candidate.educationalValue),
    misinformationSafety: clamp01(1 - finiteOrZero(candidate.misinformationRisk)),
    aiConfidence: clamp01(candidate.aiConfidence),
    saveRate: clamp01(candidate.saveRate),
    completionRate: clamp01(candidate.completionRate),
    communitySupport: clamp01(candidate.communitySupport),
  };
}

export function evaluateNestReelGates(
  candidate: NestReelRankCandidate,
): NestReelGateFailure[] {
  const failures: NestReelGateFailure[] = [];

  if (candidate.moderationStatus !== 'approved') {
    failures.push({
      gate: 'moderationStatus',
      reason: `Moderation status is ${candidate.moderationStatus}.`,
    });
  }

  if (candidate.amplificationAllowed === false) {
    failures.push({
      gate: 'amplificationAllowed',
      reason: 'Amplification is explicitly blocked.',
    });
  }

  if (!candidate.creatorVerified) {
    failures.push({
      gate: 'creatorVerified',
      reason: 'Creator is not verified.',
    });
  }

  if (
    !Number.isFinite(candidate.misinformationRisk) ||
    candidate.misinformationRisk >=
      NEST_REEL_SAFETY_THRESHOLDS.maxMisinformationRisk
  ) {
    failures.push({
      gate: 'misinformationRisk',
      reason: 'Misinformation risk is missing or above the safety ceiling.',
    });
  }

  if (
    !Number.isFinite(candidate.trustScore) ||
    candidate.trustScore < NEST_REEL_SAFETY_THRESHOLDS.minTrustScore
  ) {
    failures.push({
      gate: 'trustScore',
      reason: 'Trust score is missing or below the minimum.',
    });
  }

  if (
    !Number.isFinite(candidate.educationalValue) ||
    candidate.educationalValue <
      NEST_REEL_SAFETY_THRESHOLDS.minEducationalValue
  ) {
    failures.push({
      gate: 'educationalValue',
      reason: 'Educational value is missing or below the minimum.',
    });
  }

  if (
    !Number.isFinite(candidate.durationSeconds) ||
    candidate.durationSeconds >
      NEST_REEL_SAFETY_THRESHOLDS.maxDurationSeconds ||
    candidate.durationSeconds <= 0
  ) {
    failures.push({
      gate: 'durationSeconds',
      reason: 'Duration is missing, invalid, or above the maximum.',
    });
  }

  if (
    candidate.healthClaimReviewRequired &&
    candidate.professionalEscalationAvailable !== true
  ) {
    failures.push({
      gate: 'professionalEscalationAvailable',
      reason: 'Health-claim content requires a professional escalation path.',
    });
  }

  return failures;
}

export function scoreEligibleNestReelCandidate(
  candidate: NestReelRankCandidate,
): number {
  const signals = normalizeNestReelSignals(candidate);
  const weights = NEST_REEL_SCORE_WEIGHTS;

  return roundScore(
    signals.trustScore * weights.trustScore +
      signals.educationalValue * weights.educationalValue +
      signals.misinformationSafety * weights.misinformationSafety +
      signals.aiConfidence * weights.aiConfidence +
      signals.saveRate * weights.saveRate +
      signals.completionRate * weights.completionRate +
      signals.communitySupport * weights.communitySupport,
  );
}

export function rankNestReelCandidate(
  candidate: NestReelRankCandidate,
  inputIndex = 0,
): NestReelRankResult {
  const exclusionReasons = evaluateNestReelGates(candidate);
  const normalizedSignals = normalizeNestReelSignals(candidate);

  if (exclusionReasons.length > 0) {
    return {
      id: candidate.id,
      eligible: false,
      score: 0,
      exclusionReasons,
      auditReasons: exclusionReasons.map((failure) => `gate:${failure.gate}`),
      normalizedSignals,
      createdAt: candidate.createdAt,
      inputIndex,
    };
  }

  const score = scoreEligibleNestReelCandidate(candidate);

  return {
    id: candidate.id,
    eligible: true,
    score,
    exclusionReasons: [],
    auditReasons: [
      'trust_weighted',
      'education_weighted',
      'misinformation_suppressed',
      'ai_confidence_weighted',
      'engagement_capped',
      `creator_trust_tier:${candidate.creatorTrustTier}`,
      ...(candidate.healthClaimReviewRequired
        ? ['health_claim_review_required']
        : []),
    ],
    normalizedSignals,
    createdAt: candidate.createdAt,
    inputIndex,
  };
}

export function compareNestReelRankResults(
  left: NestReelRankResult,
  right: NestReelRankResult,
): number {
  if (left.eligible !== right.eligible) {
    return left.eligible ? -1 : 1;
  }

  if (right.score !== left.score) {
    return right.score - left.score;
  }

  const rightTime = comparableTime(right.createdAt);
  const leftTime = comparableTime(left.createdAt);

  if (rightTime !== leftTime) {
    return rightTime - leftTime;
  }

  const idComparison = left.id.localeCompare(right.id);

  if (idComparison !== 0) {
    return idComparison;
  }

  return left.inputIndex - right.inputIndex;
}

export function rankNestReelCandidates(
  candidates: readonly NestReelRankCandidate[],
): NestReelRankResult[] {
  return candidates
    .map((candidate, index) => rankNestReelCandidate(candidate, index))
    .sort(compareNestReelRankResults);
}

function comparableTime(value?: string | Date): number {
  if (!value) {
    return 0;
  }

  const timestamp =
    value instanceof Date ? value.getTime() : new Date(value).getTime();

  return Number.isFinite(timestamp) ? timestamp : 0;
}

function roundScore(value: number): number {
  return Math.round(clamp01(value) * 1_000_000) / 1_000_000;
}
