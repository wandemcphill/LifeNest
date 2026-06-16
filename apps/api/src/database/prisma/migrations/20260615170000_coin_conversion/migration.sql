-- Phase 5: Coin -> Money conversion. Creators burn coins for withdrawable NGN.
-- Adds a 'conversion' coin reason and a durable, idempotent CoinConversion record.

ALTER TYPE "CoinReason" ADD VALUE IF NOT EXISTS 'conversion';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CoinConversionStatus') THEN
    CREATE TYPE "CoinConversionStatus" AS ENUM ('pending', 'succeeded', 'failed');
  END IF;
END$$;

CREATE TABLE "CoinConversion" (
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

CREATE UNIQUE INDEX "CoinConversion_reference_key" ON "CoinConversion"("reference");
CREATE INDEX "CoinConversion_userId_createdAt_idx" ON "CoinConversion"("userId", "createdAt");
CREATE INDEX "CoinConversion_status_idx" ON "CoinConversion"("status");

ALTER TABLE "CoinConversion"
    ADD CONSTRAINT "CoinConversion_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
