-- Phase 8: Room Access System. Adds per-room access type + per-user grants.

CREATE TYPE "RoomAccessType" AS ENUM ('FREE', 'SUBSCRIPTION', 'ONE_TIME', 'INVITE_ONLY');
CREATE TYPE "RoomAccessGrantType" AS ENUM ('purchase', 'invite');

ALTER TABLE "Room"
  ADD COLUMN "accessType" "RoomAccessType" NOT NULL DEFAULT 'FREE',
  ADD COLUMN "accessPriceNgn" DECIMAL(20,2);

CREATE TABLE "RoomAccessGrant" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "grantType" "RoomAccessGrantType" NOT NULL,
    "reference" TEXT,
    "amountNgn" DECIMAL(20,2),
    "invitedBy" TEXT,
    "revokedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomAccessGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "RoomAccessGrant_reference_key" ON "RoomAccessGrant"("reference");
CREATE UNIQUE INDEX "RoomAccessGrant_roomId_userId_grantType_key" ON "RoomAccessGrant"("roomId", "userId", "grantType");
CREATE INDEX "RoomAccessGrant_userId_idx" ON "RoomAccessGrant"("userId");
CREATE INDEX "RoomAccessGrant_roomId_idx" ON "RoomAccessGrant"("roomId");

ALTER TABLE "RoomAccessGrant"
  ADD CONSTRAINT "RoomAccessGrant_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "RoomAccessGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
