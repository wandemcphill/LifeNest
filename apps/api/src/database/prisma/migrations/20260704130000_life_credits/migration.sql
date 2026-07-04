-- Life Credits: a NON-CASHABLE ledger. Earned on health behaviours (screenings,
-- education, campaign volunteering, referrals, kept appointments), redeemed only
-- for discounts on health services. No convert-to-cash path exists by design.
-- Idempotent per (userId, reference).

CREATE TYPE "LifeCreditDirection" AS ENUM ('earn', 'redeem');

CREATE TABLE "LifeCreditEntry" (
  "id"           TEXT NOT NULL,
  "userId"       TEXT NOT NULL,
  "direction"    "LifeCreditDirection" NOT NULL,
  "amount"       INTEGER NOT NULL,
  "reason"       TEXT,
  "redemption"   TEXT,
  "reference"    TEXT NOT NULL,
  "balanceAfter" INTEGER NOT NULL,
  "createdAt"    TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LifeCreditEntry_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "LifeCreditEntry_userId_reference_key" ON "LifeCreditEntry"("userId", "reference");
CREATE INDEX "LifeCreditEntry_userId_idx" ON "LifeCreditEntry"("userId");
