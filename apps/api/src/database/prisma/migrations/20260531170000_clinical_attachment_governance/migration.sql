-- Healthcare-grade clinical attachment object governance.

ALTER TABLE "ConsultationClinicalAttachment"
    ADD COLUMN IF NOT EXISTS "objectVersion" TEXT,
    ADD COLUMN IF NOT EXISTS "checksum" TEXT,
    ADD COLUMN IF NOT EXISTS "contentHash" TEXT,
    ADD COLUMN IF NOT EXISTS "uploaderIdentity" JSONB,
    ADD COLUMN IF NOT EXISTS "uploadSource" TEXT,
    ADD COLUMN IF NOT EXISTS "malwareReviewStatus" TEXT NOT NULL DEFAULT 'pending',
    ADD COLUMN IF NOT EXISTS "visibilityStatus" TEXT NOT NULL DEFAULT 'pending_review',
    ADD COLUMN IF NOT EXISTS "quarantineState" TEXT NOT NULL DEFAULT 'clear',
    ADD COLUMN IF NOT EXISTS "quarantineReason" TEXT,
    ADD COLUMN IF NOT EXISTS "suspensionReason" TEXT,
    ADD COLUMN IF NOT EXISTS "suspendedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "orphanCleanupAfter" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "retentionExpiresAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "legalHold" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS "legalHoldReason" TEXT,
    ADD COLUMN IF NOT EXISTS "legalHoldUntil" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "checksumVerifiedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "encryptionMetadata" JSONB,
    ADD COLUMN IF NOT EXISTS "accessScope" TEXT NOT NULL DEFAULT 'clinical_participants',
    ADD COLUMN IF NOT EXISTS "continuityLinkage" JSONB,
    ADD COLUMN IF NOT EXISTS "replayLineage" JSONB,
    ADD COLUMN IF NOT EXISTS "signedUrlIssuedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "signedUrlExpiresAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "signedUrlPolicy" JSONB,
    ADD COLUMN IF NOT EXISTS "softDeletedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "deletedById" TEXT,
    ADD COLUMN IF NOT EXISTS "deletionReason" TEXT,
    ADD COLUMN IF NOT EXISTS "immutableEvidence" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS "evidencePreservedAt" TIMESTAMP(3),
    ADD COLUMN IF NOT EXISTS "moderationEscalationLineage" JSONB,
    ADD COLUMN IF NOT EXISTS "lifecycleState" TEXT NOT NULL DEFAULT 'active';

UPDATE "ConsultationClinicalAttachment"
SET
    "checksum" = COALESCE("checksum", "sha256"),
    "contentHash" = COALESCE("contentHash", "sha256"),
    "uploadSource" = COALESCE("uploadSource", "uploadedByRole", 'unknown'),
    "uploaderIdentity" = COALESCE(
        "uploaderIdentity",
        jsonb_build_object(
            'uploaderId',
            "uploadedById",
            'uploaderRole',
            "uploadedByRole"
        )
    ),
    "continuityLinkage" = COALESCE(
        "continuityLinkage",
        jsonb_build_object(
            'consultationId',
            "consultationId",
            'patientId',
            "patientId",
            'professionalId',
            "professionalId"
        )
    ),
    "replayLineage" = COALESCE(
        "replayLineage",
        CASE
            WHEN "idempotencyKey" IS NULL THEN NULL
            ELSE jsonb_build_object('idempotencyKey', "idempotencyKey")
        END
    ),
    "signedUrlPolicy" = COALESCE(
        "signedUrlPolicy",
        jsonb_build_object(
            'ttlSeconds',
            300,
            'accessScope',
            COALESCE("accessScope", 'clinical_participants')
        )
    );

CREATE INDEX IF NOT EXISTS "ConsultationClinicalAttachment_objectKey_idx" ON "ConsultationClinicalAttachment"("objectKey");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAttachment_visibilityStatus_createdAt_idx" ON "ConsultationClinicalAttachment"("visibilityStatus", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAttachment_quarantineState_createdAt_idx" ON "ConsultationClinicalAttachment"("quarantineState", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAttachment_retentionExpiresAt_idx" ON "ConsultationClinicalAttachment"("retentionExpiresAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAttachment_orphanCleanupAfter_idx" ON "ConsultationClinicalAttachment"("orphanCleanupAfter");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAttachment_legalHold_idx" ON "ConsultationClinicalAttachment"("legalHold");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAttachment_softDeletedAt_idx" ON "ConsultationClinicalAttachment"("softDeletedAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalAttachment_lifecycleState_updatedAt_idx" ON "ConsultationClinicalAttachment"("lifecycleState", "updatedAt");
