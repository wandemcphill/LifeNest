-- Institution commerce — service catalog + bookings. Payments reuse the escrow/
-- protected-transactions rails (no new money path). Bookings are idempotent per
-- (organizationId, reference). Revenue is recognized on paid/completed bookings.

CREATE TYPE "OrgBookingStatus" AS ENUM (
  'requested', 'confirmed', 'paid', 'completed', 'cancelled', 'no_show'
);

CREATE TABLE "ServiceListing" (
  "id"              TEXT NOT NULL,
  "organizationId"  TEXT NOT NULL,
  "branchId"        TEXT,
  "name"            TEXT NOT NULL,
  "description"     TEXT,
  "priceNgn"        INTEGER NOT NULL DEFAULT 0,
  "durationMinutes" INTEGER,
  "category"        TEXT NOT NULL DEFAULT 'general',
  "active"          BOOLEAN NOT NULL DEFAULT true,
  "createdAt"       TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"       TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ServiceListing_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ServiceListing_organizationId_idx" ON "ServiceListing"("organizationId");

CREATE TABLE "OrgBooking" (
  "id"               TEXT NOT NULL,
  "organizationId"   TEXT NOT NULL,
  "branchId"         TEXT,
  "serviceListingId" TEXT NOT NULL,
  "customerId"       TEXT NOT NULL,
  "scheduledFor"     TIMESTAMP(3) NOT NULL,
  "status"           "OrgBookingStatus" NOT NULL DEFAULT 'requested',
  "amountNgn"        INTEGER NOT NULL DEFAULT 0,
  "reference"        TEXT NOT NULL,
  "paymentReference" TEXT,
  "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"        TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OrgBooking_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "OrgBooking_organizationId_reference_key" ON "OrgBooking"("organizationId", "reference");
CREATE INDEX "OrgBooking_organizationId_idx" ON "OrgBooking"("organizationId");
CREATE INDEX "OrgBooking_serviceListingId_idx" ON "OrgBooking"("serviceListingId");

ALTER TABLE "OrgBooking"
  ADD CONSTRAINT "OrgBooking_serviceListingId_fkey"
  FOREIGN KEY ("serviceListingId") REFERENCES "ServiceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
