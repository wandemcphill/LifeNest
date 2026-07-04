-- Donor foundation: blood type, emergency-responder opt-in, coarse location
-- bucket (never exact), and donation history. Underpins the Phase 2 emergency
-- matching engine.

CREATE TABLE "DonorProfile" (
  "userId"                     TEXT NOT NULL,
  "bloodType"                  TEXT,
  "isEmergencyResponder"       BOOLEAN NOT NULL DEFAULT false,
  "locationBucket"             TEXT,
  "lastDonationAt"             TIMESTAMP(3),
  "lifetimeDonations"          INTEGER NOT NULL DEFAULT 0,
  "consentedEmergencyMatching" BOOLEAN NOT NULL DEFAULT false,
  "createdAt"                  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"                  TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DonorProfile_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX "DonorProfile_bloodType_idx" ON "DonorProfile"("bloodType");
CREATE INDEX "DonorProfile_isEmergencyResponder_idx" ON "DonorProfile"("isEmergencyResponder");
