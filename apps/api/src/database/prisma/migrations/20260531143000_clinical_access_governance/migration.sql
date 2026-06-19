-- Clinical access governance, attachment lifecycle metadata, and durable access lineage.

ALTER TABLE "ConsultationClinicalAttachment"
    ADD COLUMN IF NOT EXISTS "malwareReviewStatus" TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS "visibilityStatus" TEXT NOT NULL DEFAULT 'pending_review',
    ADD COLUMN IF NOT EXISTS "quarantineReason" TEXT,
    ADD COLUMN IF NOT EXISTS "suspensionReason" TEXT,
    ADD COLUMN IF NOT EXISTS "suspendedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "orphanCleanupAfter" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "retentionExpiresAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "legalHold" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS "legalHoldReason" TEXT,
    ADD COLUMN IF NOT EXISTS "checksumVerifiedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "encryptionMetadata" JSONB;

CREATE TABLE IF NOT EXISTS "ConsultationClinicalAccessEvent" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "action" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "outcome" TEXT NOT NULL DEFAULT 'allowed',
    "consultationId" TEXT,
    "patientId" TEXT,
    "professionalId" TEXT,
    "attachmentId" TEXT,
    "accessReason" TEXT,
    "emergencyOverride" BOOLEAN NOT NULL DEFAULT false,
    "reviewRequired" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsultationClinicalAccessEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ConsultationClinicalEmergencyAccessGrant" (
    "id" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "patientId" TEXT,
    "consultationId" TEXT,
    "professionalId" TEXT,
    "reason" TEXT NOT NULL,
    "grantedById" TEXT,
    "grantedByRole" TEXT,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "reviewRequired" BOOLEAN NOT NULL DEFAULT true,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsultationClinicalEmergencyAccessGrant_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ConsultationClinicalDataGovernanceRequest" (
    "id" TEXT NOT NULL,
    "requestType" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending_review',
    "legalRetentionOverride" BOOLEAN NOT NULL DEFAULT false,
    "softDeleteEligible" BOOLEAN NOT NULL DEFAULT false,
    "retentionPolicy" JSONB,
    "reviewRequired" BOOLEAN NOT NULL DEFAULT true,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNotes" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsultationClinicalDataGovernanceRequest_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ConsultationClinicalAttachmentAccessGrant" (
    "id" TEXT NOT NULL,
    "attachmentId" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "professionalId" TEXT,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "source" TEXT,
    "accessReason" TEXT NOT NULL,
    "emergencyOverride" BOOLEAN NOT NULL DEFAULT false,
    "objectKey" TEXT NOT NULL,
    "sha256" TEXT,
    "signedUrlExpiresAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsultationClinicalAttachmentAccessGrant_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ConsultationClinicalAccessEvent_patientId_createdAt_idx" ON "ConsultationClinicalAccessEvent"("patientId", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAccessEvent_consultationId_createdAt_idx" ON "ConsultationClinicalAccessEvent"("consultationId", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAccessEvent_actorId_createdAt_idx" ON "ConsultationClinicalAccessEvent"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAccessEvent_attachmentId_createdAt_idx" ON "ConsultationClinicalAccessEvent"("attachmentId", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "ConsultationClinicalAccessEvent_actorId_source_idempotencyKey_key" ON "ConsultationClinicalAccessEvent"("actorId", "source", "idempotencyKey");

CREATE INDEX IF NOT EXISTS "ConsultationClinicalEmergencyAccessGrant_actorId_status_expiresAt_idx" ON "ConsultationClinicalEmergencyAccessGrant"("actorId", "status", "expiresAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalEmergencyAccessGrant_patientId_status_idx" ON "ConsultationClinicalEmergencyAccessGrant"("patientId", "status");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalEmergencyAccessGrant_consultationId_status_idx" ON "ConsultationClinicalEmergencyAccessGrant"("consultationId", "status");
CREATE UNIQUE INDEX IF NOT EXISTS "ConsultationClinicalEmergencyAccessGrant_actorId_idempotencyKey_key" ON "ConsultationClinicalEmergencyAccessGrant"("actorId", "idempotencyKey");

-- Renamed: original names both truncate to the same 63-char pg identifier.
-- ConsultationClinicalDataGovernanceRequest_patientId_requestType_createdAt_idx (77c)
-- ConsultationClinicalDataGovernanceRequest_patientId_requestType_idempotencyKey_key (82c)
-- Both truncate to: ConsultationClinicalDataGovernanceRequest_patientId_requestType (63c) → 42P07 collision.
CREATE INDEX IF NOT EXISTS "ClinDataGovReq_patientId_reqType_createdAt_idx" ON "ConsultationClinicalDataGovernanceRequest"("patientId", "requestType", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalDataGovernanceRequest_actorId_createdAt_idx" ON "ConsultationClinicalDataGovernanceRequest"("actorId", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "ClinDataGovReq_patientId_reqType_idempotencyKey_key" ON "ConsultationClinicalDataGovernanceRequest"("patientId", "requestType", "idempotencyKey");

-- Renamed: original names both truncate to the same 63-char pg identifier.
-- ConsultationClinicalAttachmentAccessGrant_attachmentId_actorId_createdAt_idx (76c)
-- ConsultationClinicalAttachmentAccessGrant_attachmentId_actorId_idempotencyKey_key (81c)
-- Both truncate to: ConsultationClinicalAttachmentAccessGrant_attachmentId_actorId_ (63c) → 42P07 collision.
CREATE INDEX IF NOT EXISTS "ClinAttachAccessGrant_attachmentId_actorId_createdAt_idx" ON "ConsultationClinicalAttachmentAccessGrant"("attachmentId", "actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAttachmentAccessGrant_patientId_createdAt_idx" ON "ConsultationClinicalAttachmentAccessGrant"("patientId", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAttachmentAccessGrant_signedUrlExpiresAt_idx" ON "ConsultationClinicalAttachmentAccessGrant"("signedUrlExpiresAt");
CREATE UNIQUE INDEX IF NOT EXISTS "ClinAttachAccessGrant_attachmentId_actorId_idempotencyKey_key" ON "ConsultationClinicalAttachmentAccessGrant"("attachmentId", "actorId", "idempotencyKey");
