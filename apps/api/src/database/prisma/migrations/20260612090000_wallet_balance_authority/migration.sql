-- Wallet durable balance authority (THREAD AF).
-- balanceVersion: optimistic-concurrency token incremented by every committed
-- mutation inside the advisory-lock critical section.
ALTER TABLE "Wallet" ADD COLUMN "balanceVersion" INTEGER NOT NULL DEFAULT 0;

-- Idempotency marker rows for durable balance mutations (one per businessKey).
CREATE TABLE "WalletBalanceMutation" (
    "id" TEXT NOT NULL,
    "businessKey" TEXT NOT NULL,
    "walletKey" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "amount" DECIMAL(20,2) NOT NULL,
    "balanceAfter" DECIMAL(20,2) NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WalletBalanceMutation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "WalletBalanceMutation_businessKey_key" ON "WalletBalanceMutation"("businessKey");

CREATE INDEX "WalletBalanceMutation_walletKey_createdAt_idx" ON "WalletBalanceMutation"("walletKey", "createdAt");
