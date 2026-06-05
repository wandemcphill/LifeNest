ALTER TABLE "Consultation"
  ADD COLUMN IF NOT EXISTS "paymentStatus" TEXT DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS "protectedCheckoutMetadata" JSONB,
  ADD COLUMN IF NOT EXISTS "cancelledReason" TEXT;

ALTER TABLE "Prescription"
  ADD COLUMN IF NOT EXISTS "prescribingProviderId" TEXT,
  ADD COLUMN IF NOT EXISTS "diagnosis" TEXT,
  ADD COLUMN IF NOT EXISTS "notes" TEXT,
  ADD COLUMN IF NOT EXISTS "pharmacyId" TEXT,
  ADD COLUMN IF NOT EXISTS "medicationDetails" JSONB,
  ADD COLUMN IF NOT EXISTS "dosage" TEXT,
  ADD COLUMN IF NOT EXISTS "route" TEXT,
  ADD COLUMN IF NOT EXISTS "duration" TEXT,
  ADD COLUMN IF NOT EXISTS "precautions" JSONB,
  ADD COLUMN IF NOT EXISTS "refillPolicy" JSONB,
  ADD COLUMN IF NOT EXISTS "pharmacyFulfillment" JSONB,
  ADD COLUMN IF NOT EXISTS "parentPrescriptionId" TEXT,
  ADD COLUMN IF NOT EXISTS "revision" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "cancelledReason" TEXT,
  ADD COLUMN IF NOT EXISTS "issuedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "cancelledAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT,
  ADD COLUMN IF NOT EXISTS "actorId" TEXT,
  ADD COLUMN IF NOT EXISTS "actorRole" TEXT,
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "Prescription"
SET "issuedAt" = COALESCE("issuedAt", "createdAt"),
    "updatedAt" = COALESCE("updatedAt", "createdAt")
WHERE "issuedAt" IS NULL OR "updatedAt" IS NULL;

ALTER TABLE "MedicalTest"
  ADD COLUMN IF NOT EXISTS "orderGroupId" TEXT,
  ADD COLUMN IF NOT EXISTS "diagnosis" TEXT,
  ADD COLUMN IF NOT EXISTS "notes" TEXT,
  ADD COLUMN IF NOT EXISTS "cancelledReason" TEXT,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB,
  ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "MedicalTest"
SET "updatedAt" = COALESCE("updatedAt", "createdAt")
WHERE "updatedAt" IS NULL;

CREATE TABLE IF NOT EXISTS "ConsultationClinicalIntake" (
  "id" TEXT NOT NULL,
  "consultationId" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "professionalId" TEXT,
  "symptomSummary" TEXT,
  "painLocation" JSONB,
  "answers" JSONB,
  "triageMetadata" JSONB,
  "escalationRecommendation" JSONB,
  "routingLogic" JSONB,
  "actorId" TEXT,
  "actorRole" TEXT,
  "idempotencyKey" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConsultationClinicalIntake_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ConsultationClinicalTimelineEvent" (
  "id" TEXT NOT NULL,
  "consultationId" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "professionalId" TEXT,
  "eventType" TEXT NOT NULL,
  "actorId" TEXT,
  "actorRole" TEXT,
  "entityType" TEXT,
  "entityId" TEXT,
  "payload" JSONB,
  "idempotencyKey" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConsultationClinicalTimelineEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "Prescription_professionalId_createdAt_idx" ON "Prescription"("professionalId", "createdAt");
CREATE INDEX IF NOT EXISTS "Prescription_parentPrescriptionId_idx" ON "Prescription"("parentPrescriptionId");
CREATE INDEX IF NOT EXISTS "Prescription_consultationId_idempotencyKey_idx" ON "Prescription"("consultationId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "MedicalTest_orderGroupId_idx" ON "MedicalTest"("orderGroupId");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalIntake_consultationId_createdAt_idx" ON "ConsultationClinicalIntake"("consultationId", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalIntake_patientId_createdAt_idx" ON "ConsultationClinicalIntake"("patientId", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalIntake_professionalId_createdAt_idx" ON "ConsultationClinicalIntake"("professionalId", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "ConsultationClinicalIntake_consultationId_idempotencyKey_key" ON "ConsultationClinicalIntake"("consultationId", "idempotencyKey");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalTimelineEvent_consultationId_createdAt_idx" ON "ConsultationClinicalTimelineEvent"("consultationId", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalTimelineEvent_patientId_createdAt_idx" ON "ConsultationClinicalTimelineEvent"("patientId", "createdAt");
CREATE INDEX IF NOT EXISTS "ConsultationClinicalTimelineEvent_professionalId_createdAt_idx" ON "ConsultationClinicalTimelineEvent"("professionalId", "createdAt");
CREATE UNIQUE INDEX IF NOT EXISTS "ConsultationClinicalTimelineEvent_consultationId_idempotencyKey_key" ON "ConsultationClinicalTimelineEvent"("consultationId", "idempotencyKey");

ALTER TABLE "ConsultationClinicalIntake"
  ADD CONSTRAINT "ConsultationClinicalIntake_consultationId_fkey"
  FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ConsultationClinicalTimelineEvent"
  ADD CONSTRAINT "ConsultationClinicalTimelineEvent_consultationId_fkey"
  FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
