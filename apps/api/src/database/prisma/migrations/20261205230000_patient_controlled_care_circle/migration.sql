CREATE TYPE "CaregiverGrantStatus" AS ENUM ('pending', 'active', 'revoked');

CREATE TABLE "CaregiverAccessGrant" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "caregiverId" TEXT NOT NULL,
  "status" "CaregiverGrantStatus" NOT NULL DEFAULT 'pending',
  "permissions" TEXT[] NOT NULL,
  "invitedById" TEXT NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "expiresAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CaregiverAccessGrant_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CaregiverAccessGrant_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CaregiverAccessGrant_caregiverId_fkey" FOREIGN KEY ("caregiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CaregiverAccessGrant_patientId_caregiverId_key" ON "CaregiverAccessGrant"("patientId", "caregiverId");
CREATE INDEX "CaregiverAccessGrant_caregiverId_status_idx" ON "CaregiverAccessGrant"("caregiverId", "status");
CREATE INDEX "CaregiverAccessGrant_patientId_status_idx" ON "CaregiverAccessGrant"("patientId", "status");
