export const APPRECIATION_IDEMPOTENCY_HEADER = 'Idempotency-Key' as const;
export const APPRECIATION_IDEMPOTENCY_BODY_FIELD = 'idempotencyKey' as const;

export const APPRECIATION_SUCCESS_RESPONSE_FIELDS = [
  'status',
  'accepted',
  'paymentStatus',
  'deduped',
  'appreciationId',
  'reference',
  'amount',
  'currency',
  'platformFee',
  'creatorAmount',
  'recipient',
  'receipt',
  'creatorReceipt',
  'earnings',
  'safety',
  'rankingIsolation',
] as const;

export const APPRECIATION_FAILURE_RESPONSE_FIELDS = [
  'status',
  'accepted',
  'paymentStatus',
  'failure',
  'message',
] as const;

export const APPRECIATION_FAILURE_CODES = [
  'safety_blocked',
  'insufficient_funds',
  'idempotency_conflict',
] as const;

export const APPRECIATION_LEGACY_COMPATIBILITY_CONTRACT = {
  durableEndpoint: '/tipping/appreciations',
  legacyCreatorEconomyTipsEndpoint: '/creator-economy/tips',
  legacyPersistenceModel: 'Tip',
  legacyInternalLedgerEntryType: 'tip',
  userFacingLanguage: 'appreciation',
  migrationRule:
    'Preserve legacy paths and persistence names until backend and mobile can migrate aliases safely.',
} as const;
