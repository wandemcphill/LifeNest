-- Phase 3: Platform Wallet. Durable audit record for admin-initiated
-- withdrawals of accumulated platform fees (platform:fees) to a bank account.

CREATE TABLE "PlatformPayout" (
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

CREATE UNIQUE INDEX "PlatformPayout_reference_key" ON "PlatformPayout"("reference");
CREATE INDEX "PlatformPayout_status_idx" ON "PlatformPayout"("status");
CREATE INDEX "PlatformPayout_initiatedBy_idx" ON "PlatformPayout"("initiatedBy");
