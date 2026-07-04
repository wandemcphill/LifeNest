// Plan entitlements for the Institution OS. Mirrors packages/contracts
// (institution-plans.ts) — kept in sync manually because apps/api does not import
// the contracts package. This is the source of truth for capability + seat +
// branch gating on the API side.

export type InstitutionPlanTier =
  | 'free'
  | 'starter'
  | 'professional'
  | 'enterprise';

export type OrgCapability =
  | 'profile'
  | 'bookings'
  | 'commerce'
  | 'inventory'
  | 'analytics'
  | 'telemedicine'
  | 'prescriptions'
  | 'lab_orders'
  | 'promoted_placement'
  | 'multi_branch'
  | 'life_network.campaigns'
  | 'life_network.emergency_requests'
  | 'life_network.inventory'
  | 'api_access';

export type OrgVerificationTier =
  | 'self_declared'
  | 'document_verified'
  | 'partnered';

export const PLAN_CAPABILITIES: Record<InstitutionPlanTier, OrgCapability[]> = {
  free: ['profile', 'bookings'],
  starter: ['profile', 'bookings', 'commerce', 'inventory', 'analytics'],
  professional: [
    'profile',
    'bookings',
    'commerce',
    'inventory',
    'analytics',
    'telemedicine',
    'prescriptions',
    'lab_orders',
    'promoted_placement',
    'multi_branch',
    'life_network.campaigns',
  ],
  enterprise: [
    'profile',
    'bookings',
    'commerce',
    'inventory',
    'analytics',
    'telemedicine',
    'prescriptions',
    'lab_orders',
    'promoted_placement',
    'multi_branch',
    'life_network.campaigns',
    'life_network.emergency_requests',
    'life_network.inventory',
    'api_access',
  ],
};

// null = unlimited.
export const PLAN_SEAT_LIMITS: Record<InstitutionPlanTier, number | null> = {
  free: 2,
  starter: 10,
  professional: 25,
  enterprise: null,
};

export const PLAN_BRANCH_LIMITS: Record<InstitutionPlanTier, number | null> = {
  free: 1,
  starter: 1,
  professional: 5,
  enterprise: null,
};

// Capabilities that require a minimum verification tier to be *effective*,
// regardless of whether the plan grants them. Emergency coordination must never
// be usable by an unverified institution.
export const CAPABILITY_MIN_VERIFICATION: Partial<
  Record<OrgCapability, OrgVerificationTier>
> = {
  'life_network.emergency_requests': 'document_verified',
  prescriptions: 'document_verified',
  lab_orders: 'document_verified',
  telemedicine: 'document_verified',
};

const TIER_RANK: Record<OrgVerificationTier, number> = {
  self_declared: 0,
  document_verified: 1,
  partnered: 2,
};

export function verificationTierMeets(
  actual: OrgVerificationTier,
  required: OrgVerificationTier,
): boolean {
  return TIER_RANK[actual] >= TIER_RANK[required];
}
