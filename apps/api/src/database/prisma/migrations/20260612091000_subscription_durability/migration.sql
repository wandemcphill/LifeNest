-- Subscription durability (THREAD AF): reshape Subscription to match
-- PrismaSubscriptionDurableStore.toRow(). Existing rows are migrated in place:
-- targetId/targetType fan out into creatorId/replayCourseId/storefrontId,
-- active collapses into status/accessGranted, startsAt renames to startedAt.

ALTER TABLE "Subscription"
  ADD COLUMN "creatorId" TEXT,
  ADD COLUMN "storefrontId" TEXT,
  ADD COLUMN "replayCourseId" TEXT,
  ADD COLUMN "planType" TEXT NOT NULL DEFAULT 'creator_membership',
  ADD COLUMN "tier" TEXT NOT NULL DEFAULT 'monthly',
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'active',
  ADD COLUMN "accessGranted" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN "platformAmount" DECIMAL(20,2) NOT NULL DEFAULT 0,
  ADD COLUMN "creatorAmount" DECIMAL(20,2) NOT NULL DEFAULT 0,
  ADD COLUMN "platformPercentage" INTEGER NOT NULL DEFAULT 40,
  ADD COLUMN "creatorPercentage" INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Data migration for pre-existing rows.
UPDATE "Subscription" SET
  "creatorId" = CASE WHEN "targetType" IN ('creator', 'district') THEN "targetId" END,
  "replayCourseId" = CASE WHEN "targetType" = 'replay_course' THEN "targetId" END,
  "storefrontId" = CASE WHEN "targetType" = 'storefront' THEN "targetId" END,
  "planType" = CASE "targetType"
    WHEN 'replay_course' THEN 'replay_course'
    WHEN 'storefront' THEN 'storefront'
    ELSE 'creator_membership'
  END,
  "tier" = CASE WHEN "targetType" = 'replay_course' THEN 'course' ELSE 'monthly' END,
  "status" = CASE
    WHEN "cancelledAt" IS NOT NULL THEN 'cancelled'
    WHEN "active" THEN 'active'
    ELSE 'expired'
  END,
  "accessGranted" = "active",
  -- 40/60 platform split, backfilled from the gross amount.
  "platformAmount" = ROUND("amount" * 0.4, 2),
  "creatorAmount" = "amount" - ROUND("amount" * 0.4, 2),
  "startedAt" = "startsAt";

DROP INDEX "Subscription_userId_targetType_idx";

ALTER TABLE "Subscription"
  DROP COLUMN "targetId",
  DROP COLUMN "targetType",
  DROP COLUMN "active",
  DROP COLUMN "startsAt";

DROP TYPE "SubscriptionTargetType";

CREATE INDEX "Subscription_userId_status_idx" ON "Subscription"("userId", "status");

CREATE INDEX "Subscription_creatorId_status_idx" ON "Subscription"("creatorId", "status");
