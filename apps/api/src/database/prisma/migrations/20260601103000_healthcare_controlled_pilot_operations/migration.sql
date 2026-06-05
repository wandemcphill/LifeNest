-- Controlled pilot operations layer: configuration, emergency freezes,
-- supervised onboarding, monitoring snapshots, and durable review queues.

CREATE TABLE IF NOT EXISTS "HealthcarePilotConfiguration" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "pilotEnabled" BOOLEAN NOT NULL DEFAULT false,
    "allowedRegions" TEXT[],
    "providerCap" INTEGER,
    "consultationCap" INTEGER,
    "escrowPaymentCapCents" INTEGER,
    "pharmacyRestrictions" JSONB,
    "allowedSpecialties" TEXT[],
    "freezeSwitches" JSONB,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "reason" TEXT NOT NULL,
    "reviewDueAt" TIMESTAMP(3),
    "lineage" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcarePilotConfiguration_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HealthcarePilotFreezeControl" (
    "id" TEXT NOT NULL,
    "controlType" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "reason" TEXT NOT NULL,
    "scope" JSONB,
    "expiresAt" TIMESTAMP(3),
    "reviewDueAt" TIMESTAMP(3),
    "lineage" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcarePilotFreezeControl_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HealthcarePilotProviderOnboarding" (
    "id" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "invitedBy" TEXT NOT NULL,
    "reviewerId" TEXT,
    "status" TEXT NOT NULL,
    "activationStage" TEXT NOT NULL,
    "probationVisibility" TEXT NOT NULL,
    "allowedRegions" TEXT[],
    "allowedSpecialties" TEXT[],
    "operationalNotes" JSONB,
    "discoveryRollout" JSONB,
    "lineage" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcarePilotProviderOnboarding_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HealthcarePilotMonitoringSnapshot" (
    "id" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL,
    "unresolvedIncidents" INTEGER NOT NULL DEFAULT 0,
    "staleReleasePendingEscrow" INTEGER NOT NULL DEFAULT 0,
    "trustEscalations" INTEGER NOT NULL DEFAULT 0,
    "suspendedProviders" INTEGER NOT NULL DEFAULT 0,
    "webhookFailures" INTEGER NOT NULL DEFAULT 0,
    "dlqBacklog" INTEGER NOT NULL DEFAULT 0,
    "reconciliationMismatches" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcarePilotMonitoringSnapshot_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HealthcarePilotReviewQueueItem" (
    "id" TEXT NOT NULL,
    "queueType" TEXT NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "priority" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "assignedTo" TEXT,
    "evidence" JSONB,
    "dueAt" TIMESTAMP(3),
    "lineage" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcarePilotReviewQueueItem_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcarePilotConfiguration_key_key" ON "HealthcarePilotConfiguration"("key");
CREATE UNIQUE INDEX IF NOT EXISTS "HealthcarePilotConfiguration_idempotencyKey_key" ON "HealthcarePilotConfiguration"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "HealthcarePilotConfiguration_pilotEnabled_updatedAt_idx" ON "HealthcarePilotConfiguration"("pilotEnabled", "updatedAt");
CREATE INDEX IF NOT EXISTS "HealthcarePilotConfiguration_actorId_createdAt_idx" ON "HealthcarePilotConfiguration"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "HealthcarePilotConfiguration_reviewDueAt_idx" ON "HealthcarePilotConfiguration"("reviewDueAt");

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcarePilotFreezeControl_idempotencyKey_key" ON "HealthcarePilotFreezeControl"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "HealthcarePilotFreezeControl_controlType_active_idx" ON "HealthcarePilotFreezeControl"("controlType", "active");
CREATE INDEX IF NOT EXISTS "HealthcarePilotFreezeControl_active_expiresAt_idx" ON "HealthcarePilotFreezeControl"("active", "expiresAt");
CREATE INDEX IF NOT EXISTS "HealthcarePilotFreezeControl_actorId_createdAt_idx" ON "HealthcarePilotFreezeControl"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "HealthcarePilotFreezeControl_reviewDueAt_idx" ON "HealthcarePilotFreezeControl"("reviewDueAt");

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcarePilotProviderOnboarding_inviteCode_key" ON "HealthcarePilotProviderOnboarding"("inviteCode");
CREATE UNIQUE INDEX IF NOT EXISTS "HealthcarePilotProviderOnboarding_idempotencyKey_key" ON "HealthcarePilotProviderOnboarding"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "HealthcarePilotProviderOnboarding_providerId_status_idx" ON "HealthcarePilotProviderOnboarding"("providerId", "status");
CREATE INDEX IF NOT EXISTS "HealthcarePilotProviderOnboarding_status_updatedAt_idx" ON "HealthcarePilotProviderOnboarding"("status", "updatedAt");
CREATE INDEX IF NOT EXISTS "HealthcarePilotProviderOnboarding_reviewerId_status_idx" ON "HealthcarePilotProviderOnboarding"("reviewerId", "status");
CREATE INDEX IF NOT EXISTS "HealthcarePilotProviderOnboarding_invitedBy_createdAt_idx" ON "HealthcarePilotProviderOnboarding"("invitedBy", "createdAt");

CREATE INDEX IF NOT EXISTS "HealthcarePilotMonitoringSnapshot_checkedAt_idx" ON "HealthcarePilotMonitoringSnapshot"("checkedAt");
CREATE INDEX IF NOT EXISTS "HealthcarePilotMonitoringSnapshot_status_checkedAt_idx" ON "HealthcarePilotMonitoringSnapshot"("status", "checkedAt");

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcarePilotReviewQueueItem_idempotencyKey_key" ON "HealthcarePilotReviewQueueItem"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "HealthcarePilotReviewQueueItem_queueType_status_idx" ON "HealthcarePilotReviewQueueItem"("queueType", "status");
CREATE INDEX IF NOT EXISTS "HealthcarePilotReviewQueueItem_priority_status_idx" ON "HealthcarePilotReviewQueueItem"("priority", "status");
CREATE INDEX IF NOT EXISTS "HealthcarePilotReviewQueueItem_assignedTo_status_idx" ON "HealthcarePilotReviewQueueItem"("assignedTo", "status");
CREATE INDEX IF NOT EXISTS "HealthcarePilotReviewQueueItem_subjectType_subjectId_idx" ON "HealthcarePilotReviewQueueItem"("subjectType", "subjectId");
CREATE INDEX IF NOT EXISTS "HealthcarePilotReviewQueueItem_dueAt_idx" ON "HealthcarePilotReviewQueueItem"("dueAt");
