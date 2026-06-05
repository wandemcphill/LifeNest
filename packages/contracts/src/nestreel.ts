export const NEST_REEL_IDEMPOTENCY_HEADER = 'Idempotency-Key' as const;
export const NEST_REEL_IDEMPOTENCY_BODY_FIELD = 'idempotencyKey' as const;

export const NEST_REEL_PUBLIC_FEED_ITEM_FIELDS = [
  'id',
  'title',
  'caption',
  'category',
  'adjacentCategory',
  'durationSeconds',
  'creator',
  'tags',
  'thumbnailTone',
  'mediaUrl',
  'aiConfidence',
  'aiConfidenceDisclosure',
  'professionalEscalationAvailable',
  'moderation',
  'visibility',
] as const;

export const NEST_REEL_PUBLIC_CREATOR_FIELDS = [
  'id',
  'displayName',
  'trustTier',
  'verified',
] as const;

export const NEST_REEL_PUBLIC_MODERATION_FIELDS = [
  'status',
  'healthClaimReviewRequired',
  'amplificationAllowed',
  'publicLabel',
] as const;

export const NEST_REEL_PUBLIC_VISIBILITY_FIELDS = [
  'poweredBy',
  'ordering',
] as const;

export const NEST_REEL_FEED_RESPONSE_FIELDS = [
  'strategy',
  'category',
  'generatedAt',
  'maxDurationSeconds',
  'nextCursor',
  'items',
] as const;

export const NEST_REEL_EDGES_RESPONSE_FIELDS = [
  'reelId',
  'category',
  'verticalContext',
  'leftAlternative',
  'rightAdjacent',
  'depthChildren',
  'rules',
] as const;

export const NEST_REEL_ACTION_RESPONSE_FIELDS = [
  'reelId',
  'action',
  'accepted',
  'visibility',
  'moderation',
  'notification',
] as const;

export const NEST_REEL_FORBIDDEN_PUBLIC_FIELDS = [
  'auditReasons',
  'exclusionReasons',
  'normalizedSignals',
  'rank',
  'ranker',
  'rawScore',
  'scoreBreakdown',
  'seed',
  'moderationCaseId',
  'auditLogId',
  'misinformationRisk',
  'visibilityScore',
  'visibilitySignals',
  'visibilityReasons',
  'tipSupport',
  'boostCoins',
  'diminishingBoost',
  'boostContribution',
  'boostEffectiveScore',
  'amountCoins',
  'creatorEarnings',
  'walletState',
  'walletBalance',
] as const;

export const NEST_REEL_HEALTHCARE_SAFETY_CONTRACT = {
  maxDurationSeconds: 180,
  verticalSwipe: 'same_contextual_category',
  horizontalSwipe: 'adjacent_wellness_category',
  poweredBy: 'nestpulse',
  misinformationAmplification: 'blocked',
  monetaryActionsAffectRanking: false,
  boosting: 'server_rejected_non_ranking',
  diagnosticLanguageAllowed: false,
  confidenceIndicatorsRequired: true,
  professionalEscalationRequired: true,
} as const;
