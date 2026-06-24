-- R4: Tipping reconciliation marker.
-- Closes the tipping orphaned-debit window: a crash between the wallet
-- debit/platform credit and the Tip+CreatorEarningsEntry transaction can leave a
-- `tip:<idempotencyKey>:sender_debit` ledger entry with no Tip row. The sweeper
-- detects these and REVERSES the money (sender re-credited, platform fee unwound),
-- which conserves balance exactly and fabricates no domain state. One row per
-- appreciation idempotencyKey (unique businessKey) makes the reversal claim atomic
-- across instances; the money movement itself is additionally idempotent via the
-- wallet store's deterministic reversal business keys.

CREATE TABLE "TipReconciliation" (
    "id" TEXT NOT NULL,
    "businessKey" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "grossAmount" DECIMAL(20,2) NOT NULL,
    "platformFee" DECIMAL(20,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "status" TEXT NOT NULL DEFAULT 'reversing',
    "senderReversalReference" TEXT,
    "platformReversalReference" TEXT,
    "leaseOwner" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TipReconciliation_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TipReconciliation_businessKey_key" ON "TipReconciliation"("businessKey");

CREATE INDEX "TipReconciliation_status_detectedAt_idx" ON "TipReconciliation"("status", "detectedAt");
