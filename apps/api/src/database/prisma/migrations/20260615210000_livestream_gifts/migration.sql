-- Phase 12: livestream gifts (coin + NGN) with creator share / platform commission.

CREATE TABLE "LivestreamGift" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "currency" TEXT NOT NULL,
    "amount" DECIMAL(20,2) NOT NULL,
    "creatorShare" DECIMAL(20,2) NOT NULL,
    "platformShare" DECIMAL(20,2) NOT NULL,
    "giftType" TEXT,
    "reference" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LivestreamGift_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LivestreamGift_reference_key" ON "LivestreamGift"("reference");
CREATE INDEX "LivestreamGift_recipientId_createdAt_idx" ON "LivestreamGift"("recipientId", "createdAt");
CREATE INDEX "LivestreamGift_roomId_createdAt_idx" ON "LivestreamGift"("roomId", "createdAt");
CREATE INDEX "LivestreamGift_senderId_createdAt_idx" ON "LivestreamGift"("senderId", "createdAt");
