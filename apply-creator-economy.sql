-- ============================================================================
-- LifeNest Creator Economy — consolidated schema apply (Phases 3–12)
-- ============================================================================
-- Fallback for applying the 7 new migrations manually (e.g. Supabase SQL editor)
-- when `prisma migrate deploy` cannot run. Every statement is guarded so the
-- script is idempotent and safe to re-run. Additive only — no data is modified.
--
-- Covered migrations:
--   20260615150000_platform_payouts
--   20260615160000_coin_economy
--   20260615170000_coin_conversion
--   20260615180000_coin_tip_reasons
--   20260615190000_room_access
--   20260615200000_room_moderation
--   20260615210000_livestream_gifts
--
-- NOTE: This applies the schema only. If you use Prisma's migration history,
-- prefer `prisma migrate deploy`; after a manual apply you may want to
-- `prisma migrate resolve --applied <name>` for each to keep history in sync.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- Phase 3: PlatformPayout
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "PlatformPayout" (
    "id" TEXT NOT NULL,
    "amount" DECIMAL(20,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "provider" "PaymentProvider" NOT NULL,
    "reference" TEXT NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'pending',
    "sourceAccount" TEXT NOT NULL DEFAULT 'platform:fees',
    "initiatedBy" TEXT NOT NULL,
    "providerReference" TEXT,
    "walletPayoutId" TEXT,
    "destination" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlatformPayout_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PlatformPayout_reference_key" ON "PlatformPayout"("reference");
CREATE INDEX IF NOT EXISTS "PlatformPayout_status_idx" ON "PlatformPayout"("status");
CREATE INDEX IF NOT EXISTS "PlatformPayout_initiatedBy_idx" ON "PlatformPayout"("initiatedBy");

-- ---------------------------------------------------------------------------
-- Phase 4: Coin economy (CoinPurchase, CoinPurchaseLedger)
-- ---------------------------------------------------------------------------
ALTER TYPE "CoinReason" ADD VALUE IF NOT EXISTS 'purchase';
ALTER TYPE "CoinReason" ADD VALUE IF NOT EXISTS 'purchase_reversal';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CoinPurchaseStatus') THEN
    CREATE TYPE "CoinPurchaseStatus" AS ENUM ('pending', 'processing', 'succeeded', 'failed', 'reversed');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "CoinPurchase" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "coins" INTEGER NOT NULL,
    "amount" DECIMAL(20,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "provider" "PaymentProvider" NOT NULL,
    "packageId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "paymentReference" TEXT NOT NULL,
    "status" "CoinPurchaseStatus" NOT NULL DEFAULT 'pending',
    "providerReference" TEXT,
    "coinLedgerEntryId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CoinPurchase_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoinPurchase_reference_key" ON "CoinPurchase"("reference");
CREATE UNIQUE INDEX IF NOT EXISTS "CoinPurchase_paymentReference_key" ON "CoinPurchase"("paymentReference");
CREATE INDEX IF NOT EXISTS "CoinPurchase_userId_createdAt_idx" ON "CoinPurchase"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "CoinPurchase_status_idx" ON "CoinPurchase"("status");
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CoinPurchase_userId_fkey') THEN
    ALTER TABLE "CoinPurchase" ADD CONSTRAINT "CoinPurchase_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "CoinPurchaseLedger" (
    "id" TEXT NOT NULL,
    "coinPurchaseId" TEXT NOT NULL,
    "direction" "LedgerDirection" NOT NULL,
    "coins" INTEGER NOT NULL,
    "reason" "CoinReason" NOT NULL,
    "coinLedgerEntryId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CoinPurchaseLedger_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoinPurchaseLedger_idempotencyKey_key" ON "CoinPurchaseLedger"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "CoinPurchaseLedger_coinPurchaseId_createdAt_idx" ON "CoinPurchaseLedger"("coinPurchaseId", "createdAt");
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CoinPurchaseLedger_coinPurchaseId_fkey') THEN
    ALTER TABLE "CoinPurchaseLedger" ADD CONSTRAINT "CoinPurchaseLedger_coinPurchaseId_fkey"
      FOREIGN KEY ("coinPurchaseId") REFERENCES "CoinPurchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Phase 5: Coin -> Money conversion (CoinConversion)
-- ---------------------------------------------------------------------------
ALTER TYPE "CoinReason" ADD VALUE IF NOT EXISTS 'conversion';

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CoinConversionStatus') THEN
    CREATE TYPE "CoinConversionStatus" AS ENUM ('pending', 'succeeded', 'failed');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "CoinConversion" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "coins" INTEGER NOT NULL,
    "rate" DECIMAL(20,6) NOT NULL,
    "feePercent" DECIMAL(7,4) NOT NULL,
    "grossAmount" DECIMAL(20,2) NOT NULL,
    "feeAmount" DECIMAL(20,2) NOT NULL,
    "netAmount" DECIMAL(20,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "status" "CoinConversionStatus" NOT NULL DEFAULT 'succeeded',
    "reference" TEXT NOT NULL,
    "coinLedgerEntryId" TEXT,
    "walletLedgerEntryId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "CoinConversion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "CoinConversion_reference_key" ON "CoinConversion"("reference");
CREATE INDEX IF NOT EXISTS "CoinConversion_userId_createdAt_idx" ON "CoinConversion"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "CoinConversion_status_idx" ON "CoinConversion"("status");
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CoinConversion_userId_fkey') THEN
    ALTER TABLE "CoinConversion" ADD CONSTRAINT "CoinConversion_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Phase 6: Coin tip reasons
-- ---------------------------------------------------------------------------
ALTER TYPE "CoinReason" ADD VALUE IF NOT EXISTS 'tip_sent';
ALTER TYPE "CoinReason" ADD VALUE IF NOT EXISTS 'tip_received';

-- ---------------------------------------------------------------------------
-- Phase 8: Room access (RoomAccessType, RoomAccessGrant)
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'RoomAccessType') THEN
    CREATE TYPE "RoomAccessType" AS ENUM ('FREE', 'SUBSCRIPTION', 'ONE_TIME', 'INVITE_ONLY');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'RoomAccessGrantType') THEN
    CREATE TYPE "RoomAccessGrantType" AS ENUM ('purchase', 'invite');
  END IF;
END $$;

ALTER TABLE "Room" ADD COLUMN IF NOT EXISTS "accessType" "RoomAccessType" NOT NULL DEFAULT 'FREE';
ALTER TABLE "Room" ADD COLUMN IF NOT EXISTS "accessPriceNgn" DECIMAL(20,2);

CREATE TABLE IF NOT EXISTS "RoomAccessGrant" (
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
CREATE UNIQUE INDEX IF NOT EXISTS "RoomAccessGrant_reference_key" ON "RoomAccessGrant"("reference");
CREATE UNIQUE INDEX IF NOT EXISTS "RoomAccessGrant_roomId_userId_grantType_key" ON "RoomAccessGrant"("roomId", "userId", "grantType");
CREATE INDEX IF NOT EXISTS "RoomAccessGrant_userId_idx" ON "RoomAccessGrant"("userId");
CREATE INDEX IF NOT EXISTS "RoomAccessGrant_roomId_idx" ON "RoomAccessGrant"("roomId");
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RoomAccessGrant_roomId_fkey') THEN
    ALTER TABLE "RoomAccessGrant" ADD CONSTRAINT "RoomAccessGrant_roomId_fkey"
      FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'RoomAccessGrant_userId_fkey') THEN
    ALTER TABLE "RoomAccessGrant" ADD CONSTRAINT "RoomAccessGrant_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- Phase 10: Room moderation (RoomModerationAction)
-- ---------------------------------------------------------------------------
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'RoomModerationActionType') THEN
    CREATE TYPE "RoomModerationActionType" AS ENUM ('ban', 'unban', 'kick', 'mute', 'unmute', 'deafen', 'undeafen');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "RoomModerationAction" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "targetUserId" TEXT NOT NULL,
    "action" "RoomModerationActionType" NOT NULL,
    "performedBy" TEXT NOT NULL,
    "reason" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RoomModerationAction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "RoomModerationAction_roomId_targetUserId_idx" ON "RoomModerationAction"("roomId", "targetUserId");
CREATE INDEX IF NOT EXISTS "RoomModerationAction_roomId_action_active_idx" ON "RoomModerationAction"("roomId", "action", "active");

-- ---------------------------------------------------------------------------
-- Phase 12: Livestream gifts (LivestreamGift)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS "LivestreamGift" (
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
CREATE UNIQUE INDEX IF NOT EXISTS "LivestreamGift_reference_key" ON "LivestreamGift"("reference");
CREATE INDEX IF NOT EXISTS "LivestreamGift_recipientId_createdAt_idx" ON "LivestreamGift"("recipientId", "createdAt");
CREATE INDEX IF NOT EXISTS "LivestreamGift_roomId_createdAt_idx" ON "LivestreamGift"("roomId", "createdAt");
CREATE INDEX IF NOT EXISTS "LivestreamGift_senderId_createdAt_idx" ON "LivestreamGift"("senderId", "createdAt");

-- ============================================================================
-- Done. New enum VALUES (ALTER TYPE ... ADD VALUE) auto-commit and cannot run
-- inside an explicit transaction block — if your client wraps this in BEGIN,
-- run the `ALTER TYPE` lines separately first.
-- ============================================================================
