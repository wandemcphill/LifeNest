-- Content-license marketplace — creator→institution licensing. Payments reuse
-- the escrow/protected-transactions rails (entityType 'content_license'); the
-- platform take-rate is the content_license commission category. Agreements are
-- idempotent per (listingId, licenseeOrgId, reference).

CREATE TABLE "LicenseListing" (
  "id"            TEXT NOT NULL,
  "assetId"       TEXT NOT NULL,
  "creatorId"     TEXT NOT NULL,
  "title"         TEXT NOT NULL,
  "priceNgn"      INTEGER NOT NULL DEFAULT 0,
  "usageScope"    TEXT NOT NULL DEFAULT 'educational',
  "territory"     TEXT NOT NULL DEFAULT 'worldwide',
  "termDays"      INTEGER NOT NULL DEFAULT 365,
  "exclusivity"   TEXT NOT NULL DEFAULT 'non_exclusive',
  "rightsCleared" BOOLEAN NOT NULL DEFAULT false,
  "active"        BOOLEAN NOT NULL DEFAULT false,
  "createdAt"     TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LicenseListing_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "LicenseListing_creatorId_idx" ON "LicenseListing"("creatorId");
CREATE INDEX "LicenseListing_assetId_idx" ON "LicenseListing"("assetId");

CREATE TABLE "LicenseAgreement" (
  "id"                     TEXT NOT NULL,
  "listingId"              TEXT NOT NULL,
  "assetId"                TEXT NOT NULL,
  "creatorId"              TEXT NOT NULL,
  "licenseeOrgId"          TEXT NOT NULL,
  "amountNgn"              INTEGER NOT NULL DEFAULT 0,
  "status"                 TEXT NOT NULL DEFAULT 'requested',
  "grantedRights"          JSONB NOT NULL,
  "reference"              TEXT NOT NULL,
  "startsAt"               TIMESTAMP(3) NOT NULL,
  "expiresAt"              TIMESTAMP(3) NOT NULL,
  "protectedTransactionId" TEXT,
  "protectedReference"     TEXT,
  "escrowFeeAmount"        INTEGER,
  "createdAt"              TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"              TIMESTAMP(3) NOT NULL,
  CONSTRAINT "LicenseAgreement_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "LicenseAgreement_listingId_licenseeOrgId_reference_key" ON "LicenseAgreement"("listingId", "licenseeOrgId", "reference");
CREATE INDEX "LicenseAgreement_licenseeOrgId_idx" ON "LicenseAgreement"("licenseeOrgId");
CREATE INDEX "LicenseAgreement_assetId_idx" ON "LicenseAgreement"("assetId");

ALTER TABLE "LicenseAgreement"
  ADD CONSTRAINT "LicenseAgreement_listingId_fkey"
  FOREIGN KEY ("listingId") REFERENCES "LicenseListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
