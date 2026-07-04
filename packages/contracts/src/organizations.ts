// Institution identity: one verified Organization, capability-gated.
// Reuses the existing hospital/clinic/lab identity — capabilities are grants on
// this single entity, never a forked "blood-bank hospital" concept.

import type { InstitutionPlanTier } from './institution-plans';

export const INSTITUTION_KINDS = [
  'hospital',
  'clinic',
  'pharmacy',
  'laboratory',
  'blood_bank',
  'fertility_clinic',
  'ngo',
  'government_health',
  'red_cross',
] as const;

export type InstitutionKind = (typeof INSTITUTION_KINDS)[number];

// Tiered verification gates which capabilities an org may request/hold.
export const VERIFICATION_TIERS = [
  'self_declared', // Free profile; limited capabilities
  'document_verified', // license uploaded + reviewed
  'partnered', // officially onboarded (Enterprise / clinical)
] as const;

export type VerificationTier = (typeof VERIFICATION_TIERS)[number];

// Capabilities are granted per plan tier (or add-on). `life_network.*` unlock
// donation coordination; the emergency console is the highest-value capability.
export const ORG_CAPABILITIES = [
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
  'life_network.emergency_requests', // Phase 2, requires document_verified+
  'life_network.inventory',
  'api_access',
] as const;

export type OrgCapability = (typeof ORG_CAPABILITIES)[number];

export const ORG_MEMBER_ROLES = [
  'owner',
  'admin',
  'ops',
  'clinician',
  'front_desk',
  'pharmacist',
  'lab_tech',
] as const;

export type OrgMemberRole = (typeof ORG_MEMBER_ROLES)[number];

export const ORG_MEMBERSHIP_STATUSES = [
  'invited',
  'active',
  'suspended',
  'removed',
] as const;

export type OrgMembershipStatus = (typeof ORG_MEMBERSHIP_STATUSES)[number];

export interface OrganizationSummary {
  readonly id: string;
  readonly name: string;
  readonly kind: InstitutionKind;
  readonly verificationTier: VerificationTier;
  readonly planTier: InstitutionPlanTier;
  readonly districtCode?: string;
  readonly capabilities: readonly OrgCapability[];
  readonly seatCount: number;
  readonly branchCount: number;
  readonly createdAt: string;
}

export interface OrganizationBranch {
  readonly id: string;
  readonly organizationId: string;
  readonly name: string;
  readonly isPrimary: boolean;
  readonly districtCode?: string;
  readonly address?: string;
  readonly phone?: string;
  readonly createdAt: string;
}

// A staff seat. Seats are billed per plan; over-limit invites are rejected.
export interface OrgMembership {
  readonly id: string;
  readonly organizationId: string;
  readonly branchId?: string;
  readonly userId?: string; // set once the invite is accepted
  readonly email: string;
  readonly role: OrgMemberRole;
  readonly status: OrgMembershipStatus;
  readonly invitedAt: string;
  readonly joinedAt?: string;
}

export interface OrgCapabilityGrant {
  readonly organizationId: string;
  readonly capability: OrgCapability;
  readonly grantedByPlan: boolean; // true = via plan tier, false = add-on
  readonly grantedAt: string;
}

// --- request DTOs ---

export interface CreateOrganizationInput {
  readonly name: string;
  readonly kind: InstitutionKind;
  readonly districtCode?: string;
}

export interface InviteMemberInput {
  readonly organizationId: string;
  readonly branchId?: string;
  readonly email: string;
  readonly role: OrgMemberRole;
}
