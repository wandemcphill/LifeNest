-- Phase 4: Coin Economy. Coin package purchases paid in NGN via Paystack/Korapay.
-- Adds purchase reasons to CoinReason and durable CoinPurchase + CoinPurchaseLedger
-- records. Fulfillment credits the existing hash-chained CoinWallet exactly once.

-- New coin ledger reasons for purchase fulfillment and refund reversal.
ALTER TYPE "CoinReason" ADD VALUE IF NOT EXISTS 'purchase';
ALTER TYPE "CoinReason" ADD VALUE IF NOT EXISTS 'purchase_reversal';

-- Lifecycle status for a coin purchase.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CoinPurchaseStatus') THEN
    CREATE TYPE "CoinPurchaseStatus" AS ENUM ('pending', 'processing', 'succeeded', 'failed', 'reversed');
  END IF;
END$$;

CREATE TABLE "CoinPurchase" (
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

CREATE UNIQUE INDEX "CoinPurchase_reference_key" ON "CoinPurchase"("reference");
CREATE UNIQUE INDEX "CoinPurchase_paymentReference_key" ON "CoinPurchase"("paymentReference");
CREATE INDEX "CoinPurchase_userId_createdAt_idx" ON "CoinPurchase"("userId", "createdAt");
CREATE INDEX "CoinPurchase_status_idx" ON "CoinPurchase"("status");

ALTER TABLE "CoinPurchase"
    ADD CONSTRAINT "CoinPurchase_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "CoinPurchaseLedger" (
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

CREATE UNIQUE INDEX "CoinPurchaseLedger_idempotencyKey_key" ON "CoinPurchaseLedger"("idempotencyKey");
CREATE INDEX "CoinPurchaseLedger_coinPurchaseId_createdAt_idx" ON "CoinPurchaseLedger"("coinPurchaseId", "createdAt");

ALTER TABLE "CoinPurchaseLedger"
    ADD CONSTRAINT "CoinPurchaseLedger_coinPurchaseId_fkey"
    FOREIGN KEY ("coinPurchaseId") REFERENCES "CoinPurchase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
