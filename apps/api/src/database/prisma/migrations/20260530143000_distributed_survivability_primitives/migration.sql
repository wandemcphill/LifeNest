CREATE TYPE "WebhookProcessingStatus" AS ENUM ('received', 'processing', 'applied', 'failed', 'retryable');

ALTER TABLE "PaymentWebhookReceipt"
  ADD COLUMN "processingStatus" "WebhookProcessingStatus" NOT NULL DEFAULT 'received',
  ADD COLUMN "transactionReference" TEXT,
  ADD COLUMN "providerEvent" TEXT,
  ADD COLUMN "providerStatus" TEXT,
  ADD COLUMN "processingAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "lastError" TEXT,
  ADD COLUMN "claimedAt" TIMESTAMP(3),
  ADD COLUMN "leaseUntil" TIMESTAMP(3),
  ADD COLUMN "appliedAt" TIMESTAMP(3),
  ADD COLUMN "failedAt" TIMESTAMP(3);

CREATE INDEX "PaymentWebhookReceipt_processingStatus_leaseUntil_idx" ON "PaymentWebhookReceipt"("processingStatus", "leaseUntil");
CREATE INDEX "PaymentWebhookReceipt_transactionReference_idx" ON "PaymentWebhookReceipt"("transactionReference");

CREATE TABLE "OperationalOutboxEvent" (
  "id" TEXT NOT NULL,
  "aggregateType" TEXT NOT NULL,
  "aggregateId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "idempotencyKey" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'pending',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "lastError" TEXT,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "OperationalOutboxEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OperationalOutboxEvent_idempotencyKey_key" ON "OperationalOutboxEvent"("idempotencyKey");
CREATE INDEX "OperationalOutboxEvent_status_availableAt_idx" ON "OperationalOutboxEvent"("status", "availableAt");
CREATE INDEX "OperationalOutboxEvent_aggregateType_aggregateId_idx" ON "OperationalOutboxEvent"("aggregateType", "aggregateId");

CREATE TABLE "DistributedLease" (
  "id" TEXT NOT NULL,
  "resource" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "leaseUntil" TIMESTAMP(3) NOT NULL,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "DistributedLease_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DistributedLease_resource_key" ON "DistributedLease"("resource");
CREATE INDEX "DistributedLease_leaseUntil_idx" ON "DistributedLease"("leaseUntil");
