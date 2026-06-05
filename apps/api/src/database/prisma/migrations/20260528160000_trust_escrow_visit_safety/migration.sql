-- TrustCore, EscrowCore, and VisitSafetyCore additive schema.

CREATE TYPE "TransactionProtectionMode" AS ENUM ('direct', 'escrow_optional', 'escrow_required');
CREATE TYPE "TransactionProtectionPolicyScope" AS ENUM ('platform', 'category', 'provider', 'product');
CREATE TYPE "ProtectedTransactionEntityType" AS ENUM ('storefront_order', 'consultation', 'healthcare_booking', 'provider_service', 'lab_test_order', 'product', 'category', 'platform');
CREATE TYPE "EscrowTransactionStatus" AS ENUM ('quoted', 'awaiting_payment', 'funded_held', 'accepted', 'in_progress', 'completion_submitted', 'release_pending', 'released', 'disputed', 'refunded', 'cancelled', 'expired', 'auto_release_pending');
CREATE TYPE "EscrowReleaseMethod" AS ENUM ('qr', 'pin', 'admin_override', 'auto_release');
CREATE TYPE "EscrowReleaseAttemptStatus" AS ENUM ('accepted', 'rejected', 'replayed', 'expired', 'blocked');
CREATE TYPE "EscrowDisputeStatus" AS ENUM ('open', 'evidence_requested', 'under_review', 'escalated', 'resolved_released', 'resolved_refunded', 'resolved_split', 'rejected', 'cancelled');
CREATE TYPE "TrustSignalCode" AS ENUM ('escrow_available', 'protected_checkout', 'trusted_provider', 'verified_transaction');
CREATE TYPE "VisitSafetySessionStatus" AS ENUM ('scheduled', 'checked_in', 'checked_out', 'no_checkout', 'suspicious', 'escalated', 'cancelled');
CREATE TYPE "VisitSafetyEventType" AS ENUM ('scheduled', 'arrival_check_in', 'gps_ping', 'departure_check_out', 'suspicious_duration', 'no_checkout_detected', 'admin_note');

CREATE TABLE "TransactionProtectionPolicy" (
    "id" TEXT NOT NULL,
    "scope" "TransactionProtectionPolicyScope" NOT NULL,
    "scopeId" TEXT NOT NULL,
    "mode" "TransactionProtectionMode" NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "TransactionProtectionPolicy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EscrowFeeTier" (
    "id" TEXT NOT NULL,
    "minAmount" DECIMAL(20,2) NOT NULL,
    "maxAmount" DECIMAL(20,2),
    "feeAmount" DECIMAL(20,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EscrowFeeTier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EscrowTransaction" (
    "id" TEXT NOT NULL,
    "protectedReference" TEXT NOT NULL,
    "paymentReference" TEXT,
    "buyerId" TEXT NOT NULL,
    "recipientId" TEXT NOT NULL,
    "recipientType" TEXT NOT NULL,
    "entityType" "ProtectedTransactionEntityType" NOT NULL,
    "entityId" TEXT NOT NULL,
    "status" "EscrowTransactionStatus" NOT NULL DEFAULT 'awaiting_payment',
    "protectionMode" "TransactionProtectionMode" NOT NULL,
    "principalAmount" DECIMAL(20,2) NOT NULL,
    "escrowFeeAmount" DECIMAL(20,2) NOT NULL DEFAULT 0,
    "totalPaymentAmount" DECIMAL(20,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'NGN',
    "autoReleaseAt" TIMESTAMP(3),
    "paymentExpiresAt" TIMESTAMP(3),
    "fundedAt" TIMESTAMP(3),
    "releasedAt" TIMESTAMP(3),
    "disputedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EscrowTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EscrowTransition" (
    "id" TEXT NOT NULL,
    "escrowId" TEXT NOT NULL,
    "fromStatus" "EscrowTransactionStatus",
    "toStatus" "EscrowTransactionStatus" NOT NULL,
    "actorId" TEXT,
    "reason" TEXT NOT NULL,
    "idempotencyKey" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EscrowTransition_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EscrowReleaseChallenge" (
    "id" TEXT NOT NULL,
    "escrowId" TEXT NOT NULL,
    "method" "EscrowReleaseMethod" NOT NULL,
    "secretHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "actorId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EscrowReleaseChallenge_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EscrowReleaseAttempt" (
    "id" TEXT NOT NULL,
    "escrowId" TEXT NOT NULL,
    "challengeId" TEXT,
    "method" "EscrowReleaseMethod" NOT NULL,
    "status" "EscrowReleaseAttemptStatus" NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "actorId" TEXT,
    "failureReason" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EscrowReleaseAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EscrowDispute" (
    "id" TEXT NOT NULL,
    "escrowId" TEXT NOT NULL,
    "openedById" TEXT NOT NULL,
    "status" "EscrowDisputeStatus" NOT NULL DEFAULT 'open',
    "reason" TEXT NOT NULL,
    "severity" "ModerationSeverity" NOT NULL DEFAULT 'medium',
    "escalationTier" TEXT,
    "activeKey" TEXT,
    "resolution" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "resolvedAt" TIMESTAMP(3),
    CONSTRAINT "EscrowDispute_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EscrowDisputeEvidence" (
    "id" TEXT NOT NULL,
    "disputeId" TEXT NOT NULL,
    "submittedById" TEXT NOT NULL,
    "evidenceType" TEXT NOT NULL,
    "storageObjectKey" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EscrowDisputeEvidence_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EscrowReconciliationReport" (
    "id" TEXT NOT NULL,
    "filters" JSONB,
    "summary" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EscrowReconciliationReport_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "TrustSignalSnapshot" (
    "id" TEXT NOT NULL,
    "escrowId" TEXT,
    "entityType" "ProtectedTransactionEntityType" NOT NULL,
    "entityId" TEXT NOT NULL,
    "signal" "TrustSignalCode" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TrustSignalSnapshot_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VisitSafetySession" (
    "id" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "providerId" TEXT,
    "entityType" "ProtectedTransactionEntityType",
    "entityId" TEXT,
    "status" "VisitSafetySessionStatus" NOT NULL DEFAULT 'scheduled',
    "expectedStartedAt" TIMESTAMP(3),
    "expectedDurationMinutes" INTEGER,
    "checkedInAt" TIMESTAMP(3),
    "checkedOutAt" TIMESTAMP(3),
    "durationSeconds" INTEGER,
    "suspicious" BOOLEAN NOT NULL DEFAULT false,
    "suspiciousReasons" TEXT[],
    "noCheckoutDetectedAt" TIMESTAMP(3),
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "VisitSafetySession_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "VisitSafetyLog" (
    "id" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "eventType" "VisitSafetyEventType" NOT NULL,
    "latitude" DECIMAL(10,7),
    "longitude" DECIMAL(10,7),
    "accuracyMeters" DECIMAL(10,2),
    "actorId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "VisitSafetyLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TransactionProtectionPolicy_scope_scopeId_key" ON "TransactionProtectionPolicy"("scope", "scopeId");
CREATE INDEX "TransactionProtectionPolicy_scope_mode_idx" ON "TransactionProtectionPolicy"("scope", "mode");
CREATE INDEX "EscrowFeeTier_currency_active_idx" ON "EscrowFeeTier"("currency", "active");
CREATE UNIQUE INDEX "EscrowTransaction_protectedReference_key" ON "EscrowTransaction"("protectedReference");
CREATE UNIQUE INDEX "EscrowTransaction_paymentReference_key" ON "EscrowTransaction"("paymentReference");
CREATE INDEX "EscrowTransaction_buyerId_createdAt_idx" ON "EscrowTransaction"("buyerId", "createdAt");
CREATE INDEX "EscrowTransaction_recipientId_status_idx" ON "EscrowTransaction"("recipientId", "status");
CREATE INDEX "EscrowTransaction_entityType_entityId_idx" ON "EscrowTransaction"("entityType", "entityId");
CREATE INDEX "EscrowTransaction_status_autoReleaseAt_idx" ON "EscrowTransaction"("status", "autoReleaseAt");
CREATE UNIQUE INDEX "EscrowTransition_idempotencyKey_key" ON "EscrowTransition"("idempotencyKey");
CREATE INDEX "EscrowTransition_escrowId_createdAt_idx" ON "EscrowTransition"("escrowId", "createdAt");
CREATE INDEX "EscrowReleaseChallenge_escrowId_method_idx" ON "EscrowReleaseChallenge"("escrowId", "method");
CREATE INDEX "EscrowReleaseChallenge_expiresAt_idx" ON "EscrowReleaseChallenge"("expiresAt");
CREATE UNIQUE INDEX "EscrowReleaseAttempt_idempotencyKey_key" ON "EscrowReleaseAttempt"("idempotencyKey");
CREATE INDEX "EscrowReleaseAttempt_escrowId_createdAt_idx" ON "EscrowReleaseAttempt"("escrowId", "createdAt");
CREATE UNIQUE INDEX "EscrowDispute_activeKey_key" ON "EscrowDispute"("activeKey");
CREATE INDEX "EscrowDispute_status_createdAt_idx" ON "EscrowDispute"("status", "createdAt");
CREATE INDEX "EscrowDispute_escrowId_status_idx" ON "EscrowDispute"("escrowId", "status");
CREATE INDEX "EscrowDispute_openedById_idx" ON "EscrowDispute"("openedById");
CREATE INDEX "EscrowDisputeEvidence_disputeId_createdAt_idx" ON "EscrowDisputeEvidence"("disputeId", "createdAt");
CREATE INDEX "EscrowReconciliationReport_createdAt_idx" ON "EscrowReconciliationReport"("createdAt");
CREATE INDEX "TrustSignalSnapshot_entityType_entityId_idx" ON "TrustSignalSnapshot"("entityType", "entityId");
CREATE INDEX "TrustSignalSnapshot_signal_active_idx" ON "TrustSignalSnapshot"("signal", "active");
CREATE INDEX "VisitSafetySession_participantId_createdAt_idx" ON "VisitSafetySession"("participantId", "createdAt");
CREATE INDEX "VisitSafetySession_providerId_createdAt_idx" ON "VisitSafetySession"("providerId", "createdAt");
CREATE INDEX "VisitSafetySession_status_createdAt_idx" ON "VisitSafetySession"("status", "createdAt");
CREATE INDEX "VisitSafetyLog_sessionId_createdAt_idx" ON "VisitSafetyLog"("sessionId", "createdAt");
CREATE INDEX "VisitSafetyLog_eventType_createdAt_idx" ON "VisitSafetyLog"("eventType", "createdAt");

ALTER TABLE "EscrowTransition" ADD CONSTRAINT "EscrowTransition_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EscrowReleaseChallenge" ADD CONSTRAINT "EscrowReleaseChallenge_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EscrowReleaseAttempt" ADD CONSTRAINT "EscrowReleaseAttempt_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EscrowDispute" ADD CONSTRAINT "EscrowDispute_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EscrowDisputeEvidence" ADD CONSTRAINT "EscrowDisputeEvidence_disputeId_fkey" FOREIGN KEY ("disputeId") REFERENCES "EscrowDispute"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TrustSignalSnapshot" ADD CONSTRAINT "TrustSignalSnapshot_escrowId_fkey" FOREIGN KEY ("escrowId") REFERENCES "EscrowTransaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "VisitSafetyLog" ADD CONSTRAINT "VisitSafetyLog_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "VisitSafetySession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "EscrowFeeTier" ("id", "minAmount", "maxAmount", "feeAmount", "currency", "active", "updatedAt")
VALUES
  ('escrow_fee_ngn_under_10000', 0, 9999.99, 200, 'NGN', true, CURRENT_TIMESTAMP),
  ('escrow_fee_ngn_10000_50000', 10000, 49999.99, 500, 'NGN', true, CURRENT_TIMESTAMP),
  ('escrow_fee_ngn_50000_200000', 50000, 199999.99, 1000, 'NGN', true, CURRENT_TIMESTAMP),
  ('escrow_fee_ngn_200000_500000', 200000, 499999.99, 2000, 'NGN', true, CURRENT_TIMESTAMP),
  ('escrow_fee_ngn_above_500000', 500000, NULL, 4000, 'NGN', true, CURRENT_TIMESTAMP);

INSERT INTO "TransactionProtectionPolicy" ("id", "scope", "scopeId", "mode", "metadata", "updatedAt")
VALUES (
  'transaction_policy_platform_default',
  'platform',
  'default',
  'direct',
  '{"reason":"backward-compatible default; stricter provider/category/product policy can override"}'::jsonb,
  CURRENT_TIMESTAMP
);
