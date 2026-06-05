ALTER TYPE "VerificationStatus" ADD VALUE IF NOT EXISTS 'draft';
ALTER TYPE "VerificationStatus" ADD VALUE IF NOT EXISTS 'expired';
ALTER TYPE "VerificationSubjectType" ADD VALUE IF NOT EXISTS 'professional';
ALTER TYPE "VerificationSubjectType" ADD VALUE IF NOT EXISTS 'lab';
ALTER TYPE "VerificationSubjectType" ADD VALUE IF NOT EXISTS 'storefront';

CREATE TYPE "HealthcareProviderCategory" AS ENUM ('home_carer','elderly_caregiver','disability_support_worker','visiting_nurse','doctor_on_call','physiotherapist','occupational_therapist','speech_therapist','autism_support_worker','behavioral_support_worker','palliative_care_worker','hospice_caregiver','rehabilitation_assistant','medical_companion','chronic_illness_support_provider','maternity_support_worker','telehealth_consultant','wellness_practitioner','traditional_wellness_practitioner');
CREATE TYPE "PatientGroupSpecialization" AS ENUM ('elderly_care','autism_support','dementia_support','end_of_life_care','dangerous_behavior_support','rehabilitation_support','disability_support','chronic_illness_support','mobility_support','maternity_support','mental_health_support','special_needs_support');
CREATE TYPE "HealthcareToolKind" AS ENUM ('hoists','lifts','wheelchairs','oxygen_support','monitoring_devices','feeding_systems','rehabilitation_equipment','emergency_kits','accessibility_systems','behavioral_support_systems','mobility_aids');
CREATE TYPE "EquipmentFamiliarityLevel" AS ENUM ('beginner','experienced','certified');
CREATE TYPE "ProviderWorkPreference" AS ENUM ('full_time','part_time','contract','temporary','emergency_callouts','live_in_care','weekends','nights','flexible_shifts','on_demand');
CREATE TYPE "ProviderDeliveryType" AS ENUM ('remote','facility','home_visit');
CREATE TYPE "ProviderUrgencyType" AS ENUM ('routine','same_day','urgent','emergency');
CREATE TYPE "ProviderPricingUnit" AS ENUM ('hourly','daily','weekly','monthly','emergency','overnight','consultation');
CREATE TYPE "HealthcareCredentialType" AS ENUM ('professional_license','facility_registration','pharmacy_premises_license','superintendent_pharmacist_license','lab_accreditation','nafdac_registration','identity_document','affiliation_letter','qualification_certificate','care_training_certificate');
CREATE TYPE "CredentialDocumentScanStatus" AS ENUM ('required','not_required','pending','passed','failed');
CREATE TYPE "CredentialDocumentModerationStatus" AS ENUM ('pending','not_required','approved','rejected');
CREATE TYPE "ProviderTrustBadgeType" AS ENUM ('identity_verified','license_verified','credential_verified','background_reviewed','home_visit_ready','remote_consult_ready','emergency_response_ready','traditional_wellness_reviewed');
CREATE TYPE "ProviderBadgeState" AS ENUM ('submitted','in_review','approved','rejected','suspended','revoked','expired');
CREATE TYPE "SlotHoldStatus" AS ENUM ('held','booked','expired','released');

ALTER TABLE "Consultation"
  ADD COLUMN "endsAt" TIMESTAMP(3),
  ADD COLUMN "durationMinutes" INTEGER,
  ADD COLUMN "mode" TEXT,
  ADD COLUMN "deliveryType" "ProviderDeliveryType",
  ADD COLUMN "urgency" "ProviderUrgencyType",
  ADD COLUMN "serviceOfferingId" TEXT,
  ADD COLUMN "slotHoldId" TEXT,
  ADD COLUMN "paymentReference" TEXT,
  ADD COLUMN "homeVisitMetadata" JSONB;

ALTER TABLE "VerificationRequest"
  ADD COLUMN "credentialType" "HealthcareCredentialType",
  ADD COLUMN "evidenceMetadata" JSONB,
  ADD COLUMN "expiresAt" TIMESTAMP(3),
  ADD COLUMN "trustBadge" JSONB;

CREATE TABLE "ProfessionalProfile" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "displayName" TEXT,
  "headline" TEXT,
  "bio" TEXT,
  "carePhilosophy" TEXT,
  "primaryCategory" "HealthcareProviderCategory" NOT NULL,
  "providerCategories" "HealthcareProviderCategory"[],
  "dynamicCategoryLabels" TEXT[],
  "patientGroups" "PatientGroupSpecialization"[],
  "yearsOfExperience" INTEGER NOT NULL DEFAULT 0,
  "languages" TEXT[],
  "workPreferences" "ProviderWorkPreference"[],
  "shiftPreferences" TEXT[],
  "serviceRadiusKm" INTEGER,
  "homeVisits" BOOLEAN NOT NULL DEFAULT false,
  "remoteConsultations" BOOLEAN NOT NULL DEFAULT true,
  "soloTeamPreference" TEXT NOT NULL DEFAULT 'either',
  "emergencyAvailability" BOOLEAN NOT NULL DEFAULT false,
  "escrowPreference" TEXT NOT NULL DEFAULT 'not_configured',
  "allowUnscheduledBookings" BOOLEAN NOT NULL DEFAULT false,
  "profileVisibility" TEXT NOT NULL DEFAULT 'draft',
  "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'submitted',
  "moderationStatus" TEXT NOT NULL DEFAULT 'pending',
  "safetyReview" JSONB,
  "qualifications" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProfessionalProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProfessionalProfile_userId_key" ON "ProfessionalProfile"("userId");
CREATE INDEX "ProfessionalProfile_primaryCategory_verificationStatus_idx" ON "ProfessionalProfile"("primaryCategory", "verificationStatus");
CREATE INDEX "ProfessionalProfile_emergencyAvailability_idx" ON "ProfessionalProfile"("emergencyAvailability");

CREATE TABLE "ProfessionalCredential" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "credentialType" "HealthcareCredentialType" NOT NULL,
  "title" TEXT NOT NULL,
  "issuingBody" TEXT,
  "jurisdiction" TEXT,
  "licenseNumberHash" TEXT,
  "licenseNumberLast4" TEXT,
  "issuedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'submitted',
  "publicDisplayMode" TEXT NOT NULL DEFAULT 'badge_only',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProfessionalCredential_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CredentialDocument" (
  "id" TEXT NOT NULL,
  "credentialId" TEXT,
  "verificationRequestId" TEXT,
  "ownerId" TEXT NOT NULL,
  "objectKey" TEXT NOT NULL,
  "sha256" TEXT NOT NULL,
  "mimeType" TEXT NOT NULL,
  "sizeBytes" INTEGER,
  "filename" TEXT,
  "scanStatus" "CredentialDocumentScanStatus" NOT NULL DEFAULT 'required',
  "moderationStatus" "CredentialDocumentModerationStatus" NOT NULL DEFAULT 'pending',
  "private" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CredentialDocument_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VerificationReviewEvent" (
  "id" TEXT NOT NULL,
  "requestId" TEXT NOT NULL,
  "previousStatus" "VerificationStatus",
  "nextStatus" "VerificationStatus" NOT NULL,
  "actorId" TEXT,
  "reasonCode" TEXT,
  "noteMetadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VerificationReviewEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProviderTrustBadge" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "badgeType" "ProviderTrustBadgeType" NOT NULL,
  "state" "ProviderBadgeState" NOT NULL DEFAULT 'submitted',
  "label" TEXT NOT NULL,
  "sourceCredentialIds" TEXT[],
  "visibleFrom" TIMESTAMP(3),
  "visibleUntil" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProviderTrustBadge_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProfessionalEquipmentFamiliarity" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "tool" "HealthcareToolKind" NOT NULL,
  "familiarity" "EquipmentFamiliarityLevel" NOT NULL,
  CONSTRAINT "ProfessionalEquipmentFamiliarity_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProfessionalWorkHistory" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "organization" TEXT NOT NULL,
  "role" TEXT NOT NULL,
  "startedAt" TIMESTAMP(3),
  "endedAt" TIMESTAMP(3),
  "current" BOOLEAN NOT NULL DEFAULT false,
  "location" TEXT,
  "description" TEXT,
  "verificationStatus" "VerificationStatus" NOT NULL DEFAULT 'submitted',
  CONSTRAINT "ProfessionalWorkHistory_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProfessionalServiceOffering" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" "HealthcareProviderCategory" NOT NULL,
  "patientGroups" "PatientGroupSpecialization"[],
  "modes" TEXT[],
  "deliveryTypes" "ProviderDeliveryType"[],
  "urgencyTypes" "ProviderUrgencyType"[],
  "durationMinutes" INTEGER NOT NULL DEFAULT 30,
  "pricing" JSONB NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProfessionalServiceOffering_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProviderServiceArea" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "city" TEXT,
  "radiusKm" INTEGER,
  "centerLatitude" DECIMAL(10,7),
  "centerLongitude" DECIMAL(10,7),
  "homeVisit" BOOLEAN NOT NULL DEFAULT false,
  "remote" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "ProviderServiceArea_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProviderAvailabilityRule" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "serviceOfferingId" TEXT,
  "dayOfWeek" INTEGER NOT NULL,
  "localStartTime" TEXT NOT NULL,
  "localEndTime" TEXT NOT NULL,
  "timezone" TEXT NOT NULL,
  "slotMinutes" INTEGER NOT NULL DEFAULT 30,
  "bufferBeforeMin" INTEGER NOT NULL DEFAULT 0,
  "bufferAfterMin" INTEGER NOT NULL DEFAULT 0,
  "deliveryTypes" "ProviderDeliveryType"[],
  "urgencyTypes" "ProviderUrgencyType"[],
  "effectiveFrom" TIMESTAMP(3),
  "effectiveUntil" TIMESTAMP(3),
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ProviderAvailabilityRule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProviderAvailabilityException" (
  "id" TEXT NOT NULL,
  "ruleId" TEXT,
  "profileId" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "exceptionType" TEXT NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ProviderAvailabilityException_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SlotHold" (
  "id" TEXT NOT NULL,
  "profileId" TEXT NOT NULL,
  "serviceOfferingId" TEXT,
  "patientId" TEXT NOT NULL,
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "mode" TEXT NOT NULL,
  "deliveryType" "ProviderDeliveryType" NOT NULL,
  "urgency" "ProviderUrgencyType" NOT NULL,
  "status" "SlotHoldStatus" NOT NULL DEFAULT 'held',
  "idempotencyKey" TEXT,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  "paymentReference" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "SlotHold_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ProfessionalEquipmentFamiliarity_profileId_tool_key" ON "ProfessionalEquipmentFamiliarity"("profileId", "tool");
CREATE INDEX "CredentialDocument_ownerId_idx" ON "CredentialDocument"("ownerId");
CREATE INDEX "ProviderAvailabilityRule_profileId_dayOfWeek_active_idx" ON "ProviderAvailabilityRule"("profileId", "dayOfWeek", "active");
CREATE INDEX "SlotHold_profileId_startsAt_endsAt_idx" ON "SlotHold"("profileId", "startsAt", "endsAt");
CREATE INDEX "SlotHold_patientId_idempotencyKey_idx" ON "SlotHold"("patientId", "idempotencyKey");

ALTER TABLE "ProfessionalProfile" ADD CONSTRAINT "ProfessionalProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfessionalCredential" ADD CONSTRAINT "ProfessionalCredential_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ProfessionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CredentialDocument" ADD CONSTRAINT "CredentialDocument_credentialId_fkey" FOREIGN KEY ("credentialId") REFERENCES "ProfessionalCredential"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "CredentialDocument" ADD CONSTRAINT "CredentialDocument_verificationRequestId_fkey" FOREIGN KEY ("verificationRequestId") REFERENCES "VerificationRequest"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ProviderTrustBadge" ADD CONSTRAINT "ProviderTrustBadge_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ProfessionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfessionalEquipmentFamiliarity" ADD CONSTRAINT "ProfessionalEquipmentFamiliarity_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ProfessionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfessionalWorkHistory" ADD CONSTRAINT "ProfessionalWorkHistory_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ProfessionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProfessionalServiceOffering" ADD CONSTRAINT "ProfessionalServiceOffering_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ProfessionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProviderServiceArea" ADD CONSTRAINT "ProviderServiceArea_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ProfessionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProviderAvailabilityRule" ADD CONSTRAINT "ProviderAvailabilityRule_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ProfessionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ProviderAvailabilityRule" ADD CONSTRAINT "ProviderAvailabilityRule_serviceOfferingId_fkey" FOREIGN KEY ("serviceOfferingId") REFERENCES "ProfessionalServiceOffering"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ProviderAvailabilityException" ADD CONSTRAINT "ProviderAvailabilityException_ruleId_fkey" FOREIGN KEY ("ruleId") REFERENCES "ProviderAvailabilityRule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SlotHold" ADD CONSTRAINT "SlotHold_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "ProfessionalProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "SlotHold" ADD CONSTRAINT "SlotHold_serviceOfferingId_fkey" FOREIGN KEY ("serviceOfferingId") REFERENCES "ProfessionalServiceOffering"("id") ON DELETE SET NULL ON UPDATE CASCADE;
