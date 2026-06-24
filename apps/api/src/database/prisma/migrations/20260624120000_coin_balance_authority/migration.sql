-- P0-2: Coin durable balance authority (mirror of WalletBalanceMutation).
-- Replaces the in-memory CoinWallet balance authority with a durable,
-- versioned store. balanceVersion is the optimistic-concurrency token
-- incremented by every committed mutation; CoinBalanceMutation rows are the
-- idempotency markers (one per businessKey) that make credits/spends and
-- webhook replays safe across restarts and multiple instances.

ALTER TABLE "CoinWallet" ADD COLUMN "balanceVersion" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "CoinBalanceMutation" (
    "id" TEXT NOT NULL,
    "businessKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "balanceAfter" INTEGER NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoinBalanceMutation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "CoinBalanceMutation_businessKey_key" ON "CoinBalanceMutation"("businessKey");

CREATE INDEX "CoinBalanceMutation_userId_createdAt_idx" ON "CoinBalanceMutation"("userId", "createdAt");
