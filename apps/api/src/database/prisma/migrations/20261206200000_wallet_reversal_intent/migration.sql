-- Durable wallet reversal intents for partial shortfall idempotency across restarts.

CREATE TABLE "WalletReversalIntent" (
  "id" TEXT NOT NULL,
  "businessKey" TEXT NOT NULL,
  "accountId" TEXT NOT NULL,
  "accountType" TEXT NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'NGN',
  "reference" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "requestedAmount" DECIMAL(20,2) NOT NULL,
  "reversedAmount" DECIMAL(20,2) NOT NULL,
  "shortfallAmount" DECIMAL(20,2) NOT NULL,
  "status" TEXT NOT NULL,
  "ledgerEntryId" TEXT,
  "originalReference" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "WalletReversalIntent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WalletReversalIntent_businessKey_key" ON "WalletReversalIntent"("businessKey");
CREATE INDEX "WalletReversalIntent_accountId_currency_createdAt_idx" ON "WalletReversalIntent"("accountId", "currency", "createdAt");
CREATE INDEX "WalletReversalIntent_reference_idx" ON "WalletReversalIntent"("reference");