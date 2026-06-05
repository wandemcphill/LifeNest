-- Durable creator appreciation infrastructure.
-- Keeps wallet-backed appreciation receipts private and isolated from ranking.

ALTER TABLE "CreatorProfile"
ADD COLUMN "tippingEnabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "ProfessionalProfile"
ADD COLUMN "tippingEnabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Tip"
ADD COLUMN "idempotencyKey" TEXT,
ADD COLUMN "requestHash" TEXT,
ADD COLUMN "status" TEXT NOT NULL DEFAULT 'accepted',
ADD COLUMN "contextType" TEXT NOT NULL DEFAULT 'nestreel',
ADD COLUMN "contentType" TEXT,
ADD COLUMN "contentId" TEXT,
ADD COLUMN "note" TEXT,
ADD COLUMN "senderReceipt" JSONB,
ADD COLUMN "creatorReceipt" JSONB,
ADD COLUMN "safetySnapshot" JSONB,
ADD COLUMN "walletLedgerEntryIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN "auditEventId" TEXT,
ADD COLUMN "metadata" JSONB,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "AppreciationIdempotencyRecord" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "senderId" TEXT NOT NULL,
  "requestHash" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'accepted',
  "tipId" TEXT,
  "response" JSONB NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "AppreciationIdempotencyRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CreatorEarningsEntry" (
  "id" TEXT NOT NULL,
  "tipId" TEXT NOT NULL,
  "recipientId" TEXT NOT NULL,
  "recipientType" "TipRecipientType" NOT NULL,
  "grossAmount" DECIMAL(20,2) NOT NULL,
  "platformFee" DECIMAL(20,2) NOT NULL,
  "creatorAmount" DECIMAL(20,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "status" TEXT NOT NULL DEFAULT 'pending',
  "holdUntil" TIMESTAMP(3) NOT NULL,
  "availableAt" TIMESTAMP(3),
  "receipt" JSONB NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "CreatorEarningsEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Tip_idempotencyKey_key" ON "Tip"("idempotencyKey");
CREATE INDEX "Tip_recipientId_status_createdAt_idx" ON "Tip"("recipientId", "status", "createdAt");
CREATE INDEX "Tip_contentType_contentId_idx" ON "Tip"("contentType", "contentId");
CREATE INDEX "Tip_auditEventId_idx" ON "Tip"("auditEventId");

CREATE UNIQUE INDEX "AppreciationIdempotencyRecord_key_key" ON "AppreciationIdempotencyRecord"("key");
CREATE UNIQUE INDEX "AppreciationIdempotencyRecord_tipId_key" ON "AppreciationIdempotencyRecord"("tipId");
CREATE INDEX "AppreciationIdempotencyRecord_senderId_createdAt_idx" ON "AppreciationIdempotencyRecord"("senderId", "createdAt");

CREATE UNIQUE INDEX "CreatorEarningsEntry_tipId_key" ON "CreatorEarningsEntry"("tipId");
CREATE INDEX "CreatorEarningsEntry_recipientId_status_createdAt_idx" ON "CreatorEarningsEntry"("recipientId", "status", "createdAt");
CREATE INDEX "CreatorEarningsEntry_holdUntil_status_idx" ON "CreatorEarningsEntry"("holdUntil", "status");

ALTER TABLE "CreatorEarningsEntry"
ADD CONSTRAINT "CreatorEarningsEntry_tipId_fkey"
FOREIGN KEY ("tipId") REFERENCES "Tip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
