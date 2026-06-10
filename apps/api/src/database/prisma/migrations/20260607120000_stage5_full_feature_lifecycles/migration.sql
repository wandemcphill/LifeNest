-- Stage 5 full-feature launch lifecycles.
-- Keeps existing string statuses compatible while adding durable review,
-- crisis, guardian, and media pipeline metadata.

ALTER TABLE "Prescription"
  ADD COLUMN "reviewStatus" TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN "reviewMetadata" JSONB,
  ADD COLUMN "reviewedById" TEXT,
  ADD COLUMN "reviewedAt" TIMESTAMP(3),
  ADD COLUMN "approvedAt" TIMESTAMP(3),
  ADD COLUMN "sentToPharmacyAt" TIMESTAMP(3),
  ADD COLUMN "dispensedAt" TIMESTAMP(3),
  ADD COLUMN "rejectedReason" TEXT;

CREATE INDEX "Prescription_status_reviewStatus_idx"
  ON "Prescription"("status", "reviewStatus");

CREATE INDEX "Prescription_pharmacyId_status_idx"
  ON "Prescription"("pharmacyId", "status");

ALTER TABLE "MedicalTest"
  ADD COLUMN "resultMetadata" JSONB,
  ADD COLUMN "reviewStatus" TEXT NOT NULL DEFAULT 'pending',
  ADD COLUMN "reviewedById" TEXT,
  ADD COLUMN "reviewedAt" TIMESTAMP(3),
  ADD COLUMN "releasedAt" TIMESTAMP(3),
  ADD COLUMN "abnormalFlag" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "escalationState" TEXT;

CREATE INDEX "MedicalTest_status_reviewStatus_idx"
  ON "MedicalTest"("status", "reviewStatus");

CREATE INDEX "MedicalTest_abnormalFlag_escalationState_idx"
  ON "MedicalTest"("abnormalFlag", "escalationState");

CREATE TABLE "CrisisHandoff" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "consultationId" TEXT,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT,
  "status" TEXT NOT NULL DEFAULT 'detected',
  "severity" TEXT NOT NULL DEFAULT 'review_required',
  "detectedSignals" JSONB,
  "handoffMetadata" JSONB,
  "assignedToId" TEXT,
  "assignedAt" TIMESTAMP(3),
  "acknowledgedAt" TIMESTAMP(3),
  "escalatedAt" TIMESTAMP(3),
  "resolvedAt" TIMESTAMP(3),
  "dismissedAt" TIMESTAMP(3),
  "createdById" TEXT,
  "createdByRole" TEXT,
  "resolutionNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CrisisHandoff_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CrisisHandoff_patientId_status_idx"
  ON "CrisisHandoff"("patientId", "status");

CREATE INDEX "CrisisHandoff_consultationId_idx"
  ON "CrisisHandoff"("consultationId");

CREATE INDEX "CrisisHandoff_assignedToId_status_idx"
  ON "CrisisHandoff"("assignedToId", "status");

CREATE INDEX "CrisisHandoff_status_severity_createdAt_idx"
  ON "CrisisHandoff"("status", "severity", "createdAt");

ALTER TABLE "CrisisHandoff"
  ADD CONSTRAINT "CrisisHandoff_patientId_fkey"
  FOREIGN KEY ("patientId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CrisisHandoff"
  ADD CONSTRAINT "CrisisHandoff_assignedToId_fkey"
  FOREIGN KEY ("assignedToId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "GuardianAccessGrant" (
  "id" TEXT NOT NULL,
  "guardianId" TEXT NOT NULL,
  "dependentId" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "scope" TEXT NOT NULL DEFAULT 'sensitive_healthcare',
  "consentMetadata" JSONB,
  "requestedById" TEXT,
  "approvedById" TEXT,
  "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "GuardianAccessGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GuardianAccessGrant_guardianId_dependentId_scope_key"
  ON "GuardianAccessGrant"("guardianId", "dependentId", "scope");

CREATE INDEX "GuardianAccessGrant_dependentId_status_idx"
  ON "GuardianAccessGrant"("dependentId", "status");

CREATE INDEX "GuardianAccessGrant_guardianId_status_idx"
  ON "GuardianAccessGrant"("guardianId", "status");

CREATE INDEX "GuardianAccessGrant_status_expiresAt_idx"
  ON "GuardianAccessGrant"("status", "expiresAt");

ALTER TABLE "GuardianAccessGrant"
  ADD CONSTRAINT "GuardianAccessGrant_guardianId_fkey"
  FOREIGN KEY ("guardianId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "GuardianAccessGrant"
  ADD CONSTRAINT "GuardianAccessGrant_dependentId_fkey"
  FOREIGN KEY ("dependentId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "StorageAsset"
  ADD COLUMN "pipelineStatus" TEXT NOT NULL DEFAULT 'uploaded',
  ADD COLUMN "objectWrittenAt" TIMESTAMP(3),
  ADD COLUMN "scanStartedAt" TIMESTAMP(3),
  ADD COLUMN "scanCompletedAt" TIMESTAMP(3),
  ADD COLUMN "scanProvider" TEXT,
  ADD COLUMN "transcodeStartedAt" TIMESTAMP(3),
  ADD COLUMN "transcodeCompletedAt" TIMESTAMP(3),
  ADD COLUMN "playbackManifest" JSONB,
  ADD COLUMN "playbackPolicy" JSONB,
  ADD COLUMN "cdnUrl" TEXT,
  ADD COLUMN "quarantinedAt" TIMESTAMP(3),
  ADD COLUMN "deletedAt" TIMESTAMP(3),
  ADD COLUMN "deleteConfirmedAt" TIMESTAMP(3);

CREATE INDEX "StorageAsset_pipelineStatus_updatedAt_idx"
  ON "StorageAsset"("pipelineStatus", "updatedAt");

CREATE INDEX "StorageAsset_quarantinedAt_idx"
  ON "StorageAsset"("quarantinedAt");

CREATE INDEX "StorageAsset_deletedAt_idx"
  ON "StorageAsset"("deletedAt");
