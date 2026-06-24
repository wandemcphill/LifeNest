-- P1-2: Durable payout/transfer webhook inbox (mirror of PaymentWebhookReceipt).
-- Replaces PayoutService's in-memory `processedWebhooks` Set, which lost all
-- dedup state on restart and was not shared between workers, so a provider
-- retry storm could re-finalize a payout. providerEventId is unique per
-- provider; a lease (leaseOwner + leaseUntil) lets a single worker claim an
-- event while allowing recovery if a crashed worker's lease expires.

CREATE TABLE "PayoutWebhookInbox" (
    "id" TEXT NOT NULL,
    "provider" "PaymentProvider" NOT NULL,
    "providerEventId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'processing',
    "reference" TEXT,
    "providerStatus" TEXT,
    "leaseOwner" TEXT,
    "leaseUntil" TIMESTAMP(3),
    "receivedCount" INTEGER NOT NULL DEFAULT 1,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "PayoutWebhookInbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PayoutWebhookInbox_key_key" ON "PayoutWebhookInbox"("key");

CREATE UNIQUE INDEX "PayoutWebhookInbox_provider_providerEventId_key" ON "PayoutWebhookInbox"("provider", "providerEventId");

CREATE INDEX "PayoutWebhookInbox_status_leaseUntil_idx" ON "PayoutWebhookInbox"("status", "leaseUntil");

CREATE INDEX "PayoutWebhookInbox_provider_receivedAt_idx" ON "PayoutWebhookInbox"("provider", "receivedAt");
