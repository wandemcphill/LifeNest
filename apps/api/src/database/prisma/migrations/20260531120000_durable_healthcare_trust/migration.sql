-- Durable provider/pharmacy trust legitimacy and review lineage.

CREATE TABLE "PharmacyLegitimacyRecord" (
  "id" TEXT NOT NULL,
  "pharmacyId" TEXT NOT NULL,
  "submittedById" TEXT,
  "status" "VerificationStatus" NOT NULL DEFAULT 'submitted',
  "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'submitted',
  "nafdacRequired" BOOLEAN NOT NULL DEFAULT true,
  "premisesLicense" TEXT,
  "superintendentPharmacistLicense" TEXT,
  "nafdacRegistrationNumbers" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "jurisdiction" TEXT,
  "regulatorEvidence" JSONB,
  "verificationEvidence" JSONB,
  "fulfillmentStatus" TEXT NOT NULL DEFAULT 'not_verified',
  "verifiedBy" TEXT,
  "approvedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "suspendedAt" TIMESTAMP(3),
  "suspendedBy" TEXT,
  "suspensionReason" TEXT,
  "revokedAt" TIMESTAMP(3),
  "revokedBy" TEXT,
  "revocationReason" TEXT,
  "invalidatedAt" TIMESTAMP(3),
  "appealState" TEXT NOT NULL DEFAULT 'none',
  "reviewHistory" JSONB,
  "escalationHistory" JSONB,
  "notes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "discoveryEligible" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PharmacyLegitimacyRecord_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PharmacyLegitimacyRecord_pharmacyId_status_idx"
  ON "PharmacyLegitimacyRecord"("pharmacyId", "status");
CREATE INDEX "PharmacyLegitimacyRecord_status_expiresAt_idx"
  ON "PharmacyLegitimacyRecord"("status", "expiresAt");
CREATE INDEX "PharmacyLegitimacyRecord_suspendedAt_idx"
  ON "PharmacyLegitimacyRecord"("suspendedAt");
CREATE INDEX "PharmacyLegitimacyRecord_revokedAt_idx"
  ON "PharmacyLegitimacyRecord"("revokedAt");
CREATE INDEX "PharmacyLegitimacyRecord_discoveryEligible_idx"
  ON "PharmacyLegitimacyRecord"("discoveryEligible");

CREATE TABLE "HealthcareTrustLineageEvent" (
  "id" TEXT NOT NULL,
  "subjectType" TEXT NOT NULL,
  "subjectId" TEXT NOT NULL,
  "previousStatus" "VerificationStatus",
  "nextStatus" "VerificationStatus" NOT NULL,
  "actorId" TEXT,
  "reasonCode" TEXT,
  "noteMetadata" JSONB,
  "source" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "HealthcareTrustLineageEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "HealthcareTrustLineageEvent_subjectType_subjectId_createdAt_idx"
  ON "HealthcareTrustLineageEvent"("subjectType", "subjectId", "createdAt");
CREATE INDEX "HealthcareTrustLineageEvent_actorId_idx"
  ON "HealthcareTrustLineageEvent"("actorId");
CREATE INDEX "HealthcareTrustLineageEvent_nextStatus_idx"
  ON "HealthcareTrustLineageEvent"("nextStatus");
