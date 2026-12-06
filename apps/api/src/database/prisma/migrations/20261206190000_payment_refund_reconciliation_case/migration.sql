-- Additive durable refund reconciliation cases for contradictory terminal events
-- and other unresolved refund accounting discrepancies.

CREATE TYPE "PaymentRefundReconciliationClassification" AS ENUM (
  'contradictory_webhook',
  'provider_status_mismatch',
  'ambiguous_submission',
  'provider_lookup_unavailable',
  'authoritative_not_found',
  'identity_mismatch',
  'wallet_reversal_failure',
  'accounting_discrepancy'
);

CREATE TYPE "PaymentRefundReconciliationStatus" AS ENUM (
  'open',
  'resolved'
);

CREATE TABLE "PaymentRefundReconciliationCase" (
  "id" TEXT NOT NULL,
  "paymentReference" TEXT NOT NULL,
  "refundReference" TEXT NOT NULL,
  "provider" "PaymentProvider" NOT NULL,
  "merchantRefundReference" TEXT,
  "providerRefundReference" TEXT,
  "previousStatus" "RefundStatus",
  "incomingStatus" "RefundStatus",
  "classification" "PaymentRefundReconciliationClassification" NOT NULL,
  "evidence" JSONB,
  "status" "PaymentRefundReconciliationStatus" NOT NULL DEFAULT 'open',
  "resolutionDecision" TEXT,
  "resolvedByUserId" TEXT,
  "resolutionReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "PaymentRefundReconciliationCase_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PaymentRefundReconciliationCase_status_createdAt_idx"
  ON "PaymentRefundReconciliationCase"("status", "createdAt");

CREATE INDEX "PaymentRefundReconciliationCase_refundReference_idx"
  ON "PaymentRefundReconciliationCase"("refundReference");

CREATE INDEX "PaymentRefundReconciliationCase_paymentReference_idx"
  ON "PaymentRefundReconciliationCase"("paymentReference");

CREATE INDEX "PaymentRefundReconciliationCase_provider_createdAt_idx"
  ON "PaymentRefundReconciliationCase"("provider", "createdAt");