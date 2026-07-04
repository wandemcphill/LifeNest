-- Institution OS (Phase 1, Slice 1): one verified Organization, capability-gated.
-- Reuses the existing verified hospital/clinic/lab identity elsewhere in the app;
-- capabilities are grants on this single entity. Seats + branches + capabilities
-- are gated by plan tier; emergency/clinical capabilities additionally require a
-- minimum verification tier (enforced in the service).

CREATE TYPE "InstitutionKind" AS ENUM (
  'hospital', 'clinic', 'pharmacy', 'laboratory', 'blood_bank',
  'fertility_clinic', 'ngo', 'government_health', 'red_cross'
);

CREATE TYPE "OrgVerificationTier" AS ENUM (
  'self_declared', 'document_verified', 'partnered'
);

CREATE TYPE "InstitutionPlanTier" AS ENUM (
  'free', 'starter', 'professional', 'enterprise'
);

CREATE TYPE "OrgMemberRole" AS ENUM (
  'owner', 'admin', 'ops', 'clinician', 'front_desk', 'pharmacist', 'lab_tech'
);

CREATE TYPE "OrgMembershipStatus" AS ENUM (
  'invited', 'active', 'suspended', 'removed'
);

CREATE TYPE "OrgVerificationReviewStatus" AS ENUM (
  'pending', 'approved', 'rejected'
);

CREATE TABLE "Organization" (
  "id"               TEXT NOT NULL,
  "name"             TEXT NOT NULL,
  "kind"             "InstitutionKind" NOT NULL,
  "verificationTier" "OrgVerificationTier" NOT NULL DEFAULT 'self_declared',
  "planTier"         "InstitutionPlanTier" NOT NULL DEFAULT 'free',
  "districtCode"     "DistrictCode",
  "ownerUserId"      TEXT NOT NULL,
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"        TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Organization_kind_idx" ON "Organization"("kind");
CREATE INDEX "Organization_ownerUserId_idx" ON "Organization"("ownerUserId");

CREATE TABLE "OrganizationBranch" (
  "id"             TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "name"           TEXT NOT NULL,
  "isPrimary"      BOOLEAN NOT NULL DEFAULT false,
  "districtCode"   "DistrictCode",
  "address"        TEXT,
  "phone"          TEXT,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrganizationBranch_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OrganizationBranch_organizationId_idx" ON "OrganizationBranch"("organizationId");

CREATE TABLE "OrgMembership" (
  "id"             TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "branchId"       TEXT,
  "userId"         TEXT,
  "email"          TEXT NOT NULL,
  "role"           "OrgMemberRole" NOT NULL,
  "status"         "OrgMembershipStatus" NOT NULL DEFAULT 'invited',
  "invitedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "joinedAt"       TIMESTAMP(3),
  CONSTRAINT "OrgMembership_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OrgMembership_organizationId_email_key" ON "OrgMembership"("organizationId", "email");
CREATE INDEX "OrgMembership_organizationId_idx" ON "OrgMembership"("organizationId");
CREATE INDEX "OrgMembership_userId_idx" ON "OrgMembership"("userId");

CREATE TABLE "OrgCapabilityGrant" (
  "id"             TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "capability"     TEXT NOT NULL,
  "grantedByPlan"  BOOLEAN NOT NULL DEFAULT true,
  "grantedAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "OrgCapabilityGrant_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OrgCapabilityGrant_organizationId_capability_key" ON "OrgCapabilityGrant"("organizationId", "capability");
CREATE INDEX "OrgCapabilityGrant_organizationId_idx" ON "OrgCapabilityGrant"("organizationId");

CREATE TABLE "OrgVerificationSubmission" (
  "id"             TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "requestedTier"  "OrgVerificationTier" NOT NULL,
  "documentUrl"    TEXT,
  "licenseNumber"  TEXT,
  "status"         "OrgVerificationReviewStatus" NOT NULL DEFAULT 'pending',
  "reviewerId"     TEXT,
  "reviewNote"     TEXT,
  "createdAt"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewedAt"     TIMESTAMP(3),
  CONSTRAINT "OrgVerificationSubmission_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OrgVerificationSubmission_organizationId_idx" ON "OrgVerificationSubmission"("organizationId");
CREATE INDEX "OrgVerificationSubmission_status_idx" ON "OrgVerificationSubmission"("status");

ALTER TABLE "OrganizationBranch"
  ADD CONSTRAINT "OrganizationBranch_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrgMembership"
  ADD CONSTRAINT "OrgMembership_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrgCapabilityGrant"
  ADD CONSTRAINT "OrgCapabilityGrant_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrgVerificationSubmission"
  ADD CONSTRAINT "OrgVerificationSubmission_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
