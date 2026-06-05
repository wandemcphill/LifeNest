-- Durable clinical notes and attachment metadata for consultation continuity.

CREATE TABLE "ConsultationClinicalNote" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "professionalId" TEXT,
    "noteType" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "structuredData" JSONB,
    "actorId" TEXT,
    "actorRole" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsultationClinicalNote_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ConsultationClinicalAttachment" (
    "id" TEXT NOT NULL,
    "consultationId" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "professionalId" TEXT,
    "uploadedById" TEXT,
    "uploadedByRole" TEXT,
    "attachmentKind" TEXT NOT NULL,
    "objectKey" TEXT NOT NULL,
    "sha256" TEXT,
    "mimeType" TEXT,
    "filename" TEXT,
    "sizeBytes" INTEGER,
    "notes" TEXT,
    "metadata" JSONB,
    "moderationStatus" TEXT,
    "escalationState" TEXT,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsultationClinicalAttachment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ConsultationClinicalNote_consultationId_createdAt_idx" ON "ConsultationClinicalNote"("consultationId", "createdAt");
CREATE INDEX "ConsultationClinicalNote_patientId_createdAt_idx" ON "ConsultationClinicalNote"("patientId", "createdAt");
CREATE INDEX "ConsultationClinicalNote_professionalId_createdAt_idx" ON "ConsultationClinicalNote"("professionalId", "createdAt");
CREATE UNIQUE INDEX "ConsultationClinicalNote_consultationId_idempotencyKey_key" ON "ConsultationClinicalNote"("consultationId", "idempotencyKey");

CREATE INDEX "ConsultationClinicalAttachment_consultationId_createdAt_idx" ON "ConsultationClinicalAttachment"("consultationId", "createdAt");
CREATE INDEX "ConsultationClinicalAttachment_patientId_createdAt_idx" ON "ConsultationClinicalAttachment"("patientId", "createdAt");
CREATE INDEX "ConsultationClinicalAttachment_professionalId_createdAt_idx" ON "ConsultationClinicalAttachment"("professionalId", "createdAt");
CREATE UNIQUE INDEX "ConsultationClinicalAttachment_consultationId_idempotencyKey_key" ON "ConsultationClinicalAttachment"("consultationId", "idempotencyKey");

ALTER TABLE "ConsultationClinicalNote"
    ADD CONSTRAINT "ConsultationClinicalNote_consultationId_fkey"
    FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ConsultationClinicalAttachment"
    ADD CONSTRAINT "ConsultationClinicalAttachment_consultationId_fkey"
    FOREIGN KEY ("consultationId") REFERENCES "Consultation"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
