// Life Donation & Transplant Network — donor identity, eligibility, drives,
// and the non-cashable Life Credits ledger.
//
// Guardrails encoded here:
//  - Life Credits are NON-CASHABLE: there is deliberately no convert-to-NGN type.
//  - Life Credits are earned on HEALTH BEHAVIOURS, never per unit of blood (VNRBD).
//  - Location is a COARSE bucket only; exact coordinates never leave the device.

import type { BloodType } from './enums';

export const DONATION_KINDS = [
  'blood',
  'plasma',
  'platelets',
  'stem_cell',
  'bone_marrow',
  'cord_blood',
] as const;

export type DonationKind = (typeof DONATION_KINDS)[number];

// Pledge/education-only pillars (Phase 4+, legally gated — never matching).
export const PLEDGE_KINDS = ['organ', 'tissue', 'eye', 'whole_body'] as const;
export type PledgeKind = (typeof PLEDGE_KINDS)[number];

export const ELIGIBILITY_RESULTS = [
  'eligible',
  'deferred_temporary',
  'deferred_permanent',
  'needs_review',
] as const;

export type EligibilityResult = (typeof ELIGIBILITY_RESULTS)[number];

export interface DonorProfile {
  readonly userId: string;
  readonly bloodType?: BloodType;
  readonly isEmergencyResponder: boolean;
  readonly locationBucket?: string; // coarse; never exact
  readonly lastDonationAt?: string;
  readonly donationIntervalDays: number;
  readonly nextEligibleAt?: string;
  readonly lifetimeDonations: number;
  readonly consentedEmergencyMatching: boolean;
  readonly updatedAt: string;
}

export interface EligibilityCheckInput {
  readonly donationKind: DonationKind;
  readonly answers: Readonly<Record<string, string | number | boolean>>;
}

export interface EligibilityCheckResult {
  readonly result: EligibilityResult;
  readonly reasons: readonly string[]; // deferral reason codes
  readonly nextEligibleAt?: string;
  readonly educational: string; // always educational; defers to a verified facility
}

export const DRIVE_URGENCIES = ['routine', 'urgent', 'critical'] as const;
export type DriveUrgency = (typeof DRIVE_URGENCIES)[number];

export interface BloodDrive {
  readonly id: string;
  readonly title: string;
  readonly organizationId: string;
  readonly districtCode?: string;
  readonly locationName?: string;
  readonly startsAt: string;
  readonly endsAt?: string;
  readonly bloodTypesNeeded: readonly BloodType[];
  readonly urgency: DriveUrgency;
}

// --- Life Credits (non-cashable) ---

export const LIFE_CREDIT_REASONS = [
  'health_screening',
  'education_completed',
  'campaign_volunteer',
  'referral',
  'appointment_kept',
] as const;

export type LifeCreditReason = (typeof LIFE_CREDIT_REASONS)[number];

export const LIFE_CREDIT_REDEMPTIONS = [
  'lab_discount',
  'pharmacy_discount',
  'consultation_discount',
  'fitness_discount',
] as const;

export type LifeCreditRedemption = (typeof LIFE_CREDIT_REDEMPTIONS)[number];

export type LifeCreditDirection = 'earn' | 'redeem';

export interface LifeCreditEntry {
  readonly id: string;
  readonly userId: string;
  readonly direction: LifeCreditDirection;
  readonly amount: number; // integer credits
  readonly reason?: LifeCreditReason; // set on earn
  readonly redemption?: LifeCreditRedemption; // set on redeem
  readonly reference: string; // idempotency key (offline-safe)
  readonly balanceAfter: number;
  readonly createdAt: string;
}

export interface LifeCreditBalance {
  readonly userId: string;
  readonly balance: number;
}
