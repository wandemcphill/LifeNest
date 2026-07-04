// Institution subscription tiers + capability entitlements + feature flags.
// The Free tier is commission-only (solves consumer-first cold-start and is the
// top of the subscription funnel). Prices are illustrative and admin-editable.

import type { OrgCapability } from './organizations';

export const INSTITUTION_PLAN_TIERS = [
  'free',
  'starter',
  'professional',
  'enterprise',
] as const;

export type InstitutionPlanTier = (typeof INSTITUTION_PLAN_TIERS)[number];

export interface InstitutionPlan {
  readonly tier: InstitutionPlanTier;
  readonly seatLimit: number | null; // null = unlimited
  readonly branchLimit: number | null;
  readonly monthlyPriceNgn: number; // 0 for free (commission-only)
  readonly capabilities: readonly OrgCapability[];
}

// Source of truth for capability gating by tier. Emergency requests
// (`life_network.emergency_requests`) are Enterprise + Phase 2 only.
export const INSTITUTION_PLAN_CAPABILITIES: Record<
  InstitutionPlanTier,
  readonly OrgCapability[]
> = {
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

// Ship-dark flags; enable per cohort.
export const LIFE_NETWORK_FEATURE_FLAGS = [
  'life_network',
  'institution_console',
  'life_credits',
  'ai_assistant',
] as const;

export type LifeNetworkFeatureFlag =
  (typeof LIFE_NETWORK_FEATURE_FLAGS)[number];
