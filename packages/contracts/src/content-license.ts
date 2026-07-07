// Creator→institution content licensing. Payment reuses the existing escrow /
// protected-transactions + wallet rails (entityType 'content_license', no new
// money path). Agreements are idempotent so purchase is offline-safe.

export const LICENSE_USAGE_SCOPES = [
  'internal_display',
  'social_repost',
  'educational',
  'broadcast',
] as const;

export type LicenseUsageScope = (typeof LICENSE_USAGE_SCOPES)[number];

export const LICENSE_EXCLUSIVITY_TYPES = ['non_exclusive', 'exclusive'] as const;

export type LicenseExclusivity = (typeof LICENSE_EXCLUSIVITY_TYPES)[number];

export interface LicenseListing {
  readonly id: string;
  readonly assetId: string;
  readonly creatorId: string;
  readonly title: string;
  readonly priceNgn: number;
  readonly usageScope: LicenseUsageScope;
  readonly territory: string;
  readonly termDays: number;
  readonly exclusivity: LicenseExclusivity;
  // The creator's attestation (backed by a real consent grant) that they may
  // license this asset. Not discoverable/purchasable until true.
  readonly rightsCleared: boolean;
  readonly active: boolean;
  readonly createdAt: string;
}

export const LICENSE_AGREEMENT_STATUSES = [
  'requested',
  'confirmed',
  'paid',
  'granted',
  'cancelled',
] as const;

export type LicenseAgreementStatus = (typeof LICENSE_AGREEMENT_STATUSES)[number];

export interface LicenseRights {
  readonly usageScope: LicenseUsageScope;
  readonly territory: string;
  readonly termDays: number;
  readonly exclusivity: LicenseExclusivity;
}

export interface LicenseAgreement {
  readonly id: string;
  readonly listingId: string;
  readonly assetId: string;
  readonly creatorId: string;
  readonly licenseeOrgId: string;
  readonly amountNgn: number;
  readonly status: LicenseAgreementStatus;
  readonly grantedRights: LicenseRights;
  readonly reference: string;
  readonly startsAt: string;
  readonly expiresAt: string;
  readonly protectedTransactionId?: string;
  readonly protectedReference?: string;
  readonly escrowFeeAmount?: number;
  readonly revokedReason?: string;
  readonly refundRequired?: boolean;
  readonly createdAt: string;
}

export interface CreateLicenseListingInput {
  readonly assetId: string;
  readonly title: string;
  readonly priceNgn: number;
  readonly usageScope: LicenseUsageScope;
  readonly territory?: string;
  readonly termDays: number;
  readonly exclusivity?: LicenseExclusivity;
  readonly rightsCleared?: boolean;
}

export interface PurchaseLicenseInput {
  readonly organizationId: string;
  readonly reference: string; // idempotency key
  readonly email?: string;
  readonly callbackUrl?: string;
  readonly provider?: string;
}
