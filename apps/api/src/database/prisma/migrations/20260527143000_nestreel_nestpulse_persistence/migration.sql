-- CreateEnum
CREATE TYPE "NestReelTrustTier" AS ENUM ('verified_educator', 'recovery_guide', 'wellness_mentor', 'community_beacon', 'awareness_catalyst');

-- CreateEnum
CREATE TYPE "NestReelModerationStatus" AS ENUM ('approved', 'review_required', 'rejected', 'escalated');

-- CreateEnum
CREATE TYPE "NestPulseAction" AS ENUM ('like', 'save', 'completion', 'tip', 'boost', 'report');

-- CreateEnum
CREATE TYPE "NestPulseActionStatus" AS ENUM ('accepted', 'blocked');

-- CreateEnum
CREATE TYPE "NestPulseLedgerDirection" AS ENUM ('credit', 'debit', 'neutral');

-- CreateEnum
CREATE TYPE "NestPulseLedgerReason" AS ENUM ('manual_credit', 'visibility_action', 'tip_split', 'boost_spend', 'unsafe_amplification_blocked', 'insufficient_coins');

-- CreateTable
CREATE TABLE "NestReel" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "caption" TEXT NOT NULL,
    "category" "DistrictCode" NOT NULL,
    "durationSeconds" INTEGER NOT NULL,
    "creatorId" TEXT NOT NULL,
    "creatorDisplayName" TEXT NOT NULL,
    "creatorTrustTier" "NestReelTrustTier" NOT NULL,
    "creatorVerified" BOOLEAN NOT NULL DEFAULT false,
    "tags" TEXT[],
    "thumbnailTone" TEXT NOT NULL,
    "mediaUrl" TEXT,
    "aiConfidence" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "professionalEscalationAvailable" BOOLEAN NOT NULL DEFAULT true,
    "trustScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "educationalValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "saveRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "completionRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "communitySupport" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "tipSupport" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "boostCoins" INTEGER NOT NULL DEFAULT 0,
    "misinformationRisk" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "moderationStatus" "NestReelModerationStatus" NOT NULL DEFAULT 'review_required',
    "healthClaimReviewRequired" BOOLEAN NOT NULL DEFAULT false,
    "alternativeFor" TEXT,
    "depthParentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NestReel_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "NestReel_duration_max_check" CHECK ("durationSeconds" <= 180),
    CONSTRAINT "NestReel_nonnegative_boost_check" CHECK ("boostCoins" >= 0),
    CONSTRAINT "NestReel_signal_bounds_check" CHECK (
        "aiConfidence" >= 0 AND "aiConfidence" <= 1 AND
        "trustScore" >= 0 AND "trustScore" <= 1 AND
        "educationalValue" >= 0 AND "educationalValue" <= 1 AND
        "saveRate" >= 0 AND "saveRate" <= 1 AND
        "completionRate" >= 0 AND "completionRate" <= 1 AND
        "communitySupport" >= 0 AND "communitySupport" <= 1 AND
        "tipSupport" >= 0 AND "tipSupport" <= 1 AND
        "misinformationRisk" >= 0 AND "misinformationRisk" <= 1
    )
);

-- CreateTable
CREATE TABLE "NestReelAction" (
    "id" TEXT NOT NULL,
    "reelId" TEXT NOT NULL,
    "action" "NestPulseAction" NOT NULL,
    "actorId" TEXT NOT NULL,
    "amountCoins" INTEGER NOT NULL DEFAULT 0,
    "accepted" BOOLEAN NOT NULL DEFAULT false,
    "moderationStatus" "NestReelModerationStatus" NOT NULL,
    "misinformationRisk" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "visibilityScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "nestPulseActionId" TEXT,
    "amplificationBlocked" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NestReelAction_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NestPulseAccount" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "accountType" TEXT NOT NULL DEFAULT 'user',
    "availableCoins" INTEGER NOT NULL DEFAULT 0,
    "lifetimeEarned" INTEGER NOT NULL DEFAULT 0,
    "lifetimeSpent" INTEGER NOT NULL DEFAULT 0,
    "lastCoinLedgerHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NestPulseAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NestPulseCoinLedgerEntry" (
    "id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "accountId" TEXT NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "amountCoins" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "reference" TEXT NOT NULL,
    "reason" "NestPulseLedgerReason" NOT NULL,
    "metadata" JSONB,
    "previousHash" TEXT NOT NULL,
    "entryHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NestPulseCoinLedgerEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "NestPulseCoinLedgerEntry_positive_amount_check" CHECK ("amountCoins" > 0),
    CONSTRAINT "NestPulseCoinLedgerEntry_nonnegative_balance_check" CHECK ("balanceAfter" >= 0)
);

-- CreateTable
CREATE TABLE "NestPulseActionLedgerEntry" (
    "id" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "reelId" TEXT NOT NULL,
    "action" "NestPulseAction" NOT NULL,
    "actorId" TEXT NOT NULL,
    "creatorId" TEXT,
    "status" "NestPulseActionStatus" NOT NULL,
    "direction" "NestPulseLedgerDirection" NOT NULL,
    "amountCoins" INTEGER NOT NULL DEFAULT 0,
    "visibilityDelta" JSONB NOT NULL,
    "amplificationBlocked" BOOLEAN NOT NULL DEFAULT false,
    "blockReason" TEXT,
    "contentSafety" JSONB NOT NULL,
    "tipSplit" JSONB,
    "boost" JSONB,
    "coinLedgerEntryIds" TEXT[],
    "metadata" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NestPulseActionLedgerEntry_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "NestPulseActionLedgerEntry_nonnegative_amount_check" CHECK ("amountCoins" >= 0)
);

-- CreateTable
CREATE TABLE "NestPulseVisibilityState" (
    "id" TEXT NOT NULL,
    "reelId" TEXT NOT NULL,
    "likes" INTEGER NOT NULL DEFAULT 0,
    "saves" INTEGER NOT NULL DEFAULT 0,
    "completions" INTEGER NOT NULL DEFAULT 0,
    "reports" INTEGER NOT NULL DEFAULT 0,
    "tipCoins" INTEGER NOT NULL DEFAULT 0,
    "boostCoins" INTEGER NOT NULL DEFAULT 0,
    "communitySupportDelta" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "saveRateDelta" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "completionRateDelta" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "tipSupportDelta" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "boostEffectiveScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "amplificationBlocked" BOOLEAN NOT NULL DEFAULT false,
    "lastActionAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NestPulseVisibilityState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "NestReel_category_moderationStatus_idx" ON "NestReel"("category", "moderationStatus");

-- CreateIndex
CREATE INDEX "NestReel_creatorId_idx" ON "NestReel"("creatorId");

-- CreateIndex
CREATE INDEX "NestReel_alternativeFor_idx" ON "NestReel"("alternativeFor");

-- CreateIndex
CREATE INDEX "NestReel_depthParentId_idx" ON "NestReel"("depthParentId");

-- CreateIndex
CREATE INDEX "NestReelAction_reelId_createdAt_idx" ON "NestReelAction"("reelId", "createdAt");

-- CreateIndex
CREATE INDEX "NestReelAction_actorId_createdAt_idx" ON "NestReelAction"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "NestReelAction_action_accepted_idx" ON "NestReelAction"("action", "accepted");

-- CreateIndex
CREATE UNIQUE INDEX "NestPulseAccount_accountId_key" ON "NestPulseAccount"("accountId");

-- CreateIndex
CREATE INDEX "NestPulseAccount_accountType_idx" ON "NestPulseAccount"("accountType");

-- CreateIndex
CREATE INDEX "NestPulseCoinLedgerEntry_accountId_createdAt_idx" ON "NestPulseCoinLedgerEntry"("accountId", "createdAt");

-- CreateIndex
CREATE INDEX "NestPulseCoinLedgerEntry_reference_idx" ON "NestPulseCoinLedgerEntry"("reference");

-- CreateIndex
CREATE INDEX "NestPulseCoinLedgerEntry_sequence_idx" ON "NestPulseCoinLedgerEntry"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "NestPulseActionLedgerEntry_idempotencyKey_key" ON "NestPulseActionLedgerEntry"("idempotencyKey");

-- CreateIndex
CREATE INDEX "NestPulseActionLedgerEntry_actorId_createdAt_idx" ON "NestPulseActionLedgerEntry"("actorId", "createdAt");

-- CreateIndex
CREATE INDEX "NestPulseActionLedgerEntry_creatorId_createdAt_idx" ON "NestPulseActionLedgerEntry"("creatorId", "createdAt");

-- CreateIndex
CREATE INDEX "NestPulseActionLedgerEntry_reelId_createdAt_idx" ON "NestPulseActionLedgerEntry"("reelId", "createdAt");

-- CreateIndex
CREATE INDEX "NestPulseActionLedgerEntry_action_status_idx" ON "NestPulseActionLedgerEntry"("action", "status");

-- CreateIndex
CREATE INDEX "NestPulseActionLedgerEntry_sequence_idx" ON "NestPulseActionLedgerEntry"("sequence");

-- CreateIndex
CREATE UNIQUE INDEX "NestPulseVisibilityState_reelId_key" ON "NestPulseVisibilityState"("reelId");

-- CreateIndex
CREATE INDEX "NestPulseVisibilityState_lastActionAt_idx" ON "NestPulseVisibilityState"("lastActionAt");

-- AddForeignKey
ALTER TABLE "NestReelAction" ADD CONSTRAINT "NestReelAction_reelId_fkey" FOREIGN KEY ("reelId") REFERENCES "NestReel"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NestPulseCoinLedgerEntry" ADD CONSTRAINT "NestPulseCoinLedgerEntry_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "NestPulseAccount"("accountId") ON DELETE RESTRICT ON UPDATE CASCADE;
