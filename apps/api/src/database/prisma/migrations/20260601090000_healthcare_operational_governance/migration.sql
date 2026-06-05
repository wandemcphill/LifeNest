-- Durable healthcare operational governance for reviewer accountability,
-- suspensions, escalations, incidents, reviewer access lineage, and discovery gating.

CREATE TABLE IF NOT EXISTS "HealthcareReviewerAccessEvent" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorRole" TEXT,
    "action" TEXT NOT NULL,
    "outcome" TEXT NOT NULL,
    "reason" TEXT,
    "subjectType" TEXT,
    "subjectId" TEXT,
    "source" TEXT NOT NULL,
    "metadata" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcareReviewerAccessEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HealthcareOperationalReview" (
    "id" TEXT NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "reviewerRole" TEXT,
    "reviewType" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "evidenceReviewed" JSONB,
    "previousStatus" TEXT,
    "nextStatus" TEXT,
    "escalationId" TEXT,
    "overrideLineage" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcareOperationalReview_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HealthcareOperationalSuspension" (
    "id" TEXT NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "suspensionType" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "reason" TEXT NOT NULL,
    "evidence" JSONB,
    "discoveryState" TEXT NOT NULL,
    "activeFrom" TIMESTAMP(3) NOT NULL,
    "activeUntil" TIMESTAMP(3),
    "reinstatementReviewedAt" TIMESTAMP(3),
    "reinstatedBy" TEXT,
    "appealState" TEXT NOT NULL DEFAULT 'none',
    "lineage" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcareOperationalSuspension_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HealthcareOperationalEscalation" (
    "id" TEXT NOT NULL,
    "escalationType" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "subjectType" TEXT,
    "subjectId" TEXT,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "reason" TEXT NOT NULL,
    "evidence" JSONB,
    "linkedEntities" JSONB,
    "assignedTo" TEXT,
    "lineage" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcareOperationalEscalation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HealthcareOperationalIncident" (
    "id" TEXT NOT NULL,
    "incidentType" TEXT NOT NULL,
    "severity" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "assignedTo" TEXT,
    "linkedEntities" JSONB,
    "escrowReference" TEXT,
    "paymentReference" TEXT,
    "moderationCaseId" TEXT,
    "consultationId" TEXT,
    "pharmacyId" TEXT,
    "providerId" TEXT,
    "postmortem" JSONB,
    "lineage" JSONB,
    "idempotencyKey" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcareOperationalIncident_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "HealthcareDiscoveryGovernance" (
    "id" TEXT NOT NULL,
    "subjectType" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "visibilityState" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "actorRole" TEXT,
    "activeFrom" TIMESTAMP(3) NOT NULL,
    "activeUntil" TIMESTAMP(3),
    "policy" JSONB,
    "source" TEXT NOT NULL,
    "lineage" JSONB,
    "idempotencyKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HealthcareDiscoveryGovernance_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcareReviewerAccessEvent_idempotencyKey_key" ON "HealthcareReviewerAccessEvent"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "HealthcareReviewerAccessEvent_actorId_createdAt_idx" ON "HealthcareReviewerAccessEvent"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "HealthcareReviewerAccessEvent_outcome_createdAt_idx" ON "HealthcareReviewerAccessEvent"("outcome", "createdAt");
CREATE INDEX IF NOT EXISTS "HealthcareReviewerAccessEvent_subjectType_subjectId_createdAt_idx" ON "HealthcareReviewerAccessEvent"("subjectType", "subjectId", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcareOperationalReview_idempotencyKey_key" ON "HealthcareOperationalReview"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalReview_subjectType_subjectId_createdAt_idx" ON "HealthcareOperationalReview"("subjectType", "subjectId", "createdAt");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalReview_reviewerId_createdAt_idx" ON "HealthcareOperationalReview"("reviewerId", "createdAt");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalReview_reviewType_decision_idx" ON "HealthcareOperationalReview"("reviewType", "decision");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalReview_escalationId_idx" ON "HealthcareOperationalReview"("escalationId");

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcareOperationalSuspension_idempotencyKey_key" ON "HealthcareOperationalSuspension"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalSuspension_subjectType_subjectId_status_idx" ON "HealthcareOperationalSuspension"("subjectType", "subjectId", "status");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalSuspension_suspensionType_status_idx" ON "HealthcareOperationalSuspension"("suspensionType", "status");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalSuspension_actorId_createdAt_idx" ON "HealthcareOperationalSuspension"("actorId", "createdAt");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalSuspension_activeUntil_idx" ON "HealthcareOperationalSuspension"("activeUntil");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalSuspension_discoveryState_idx" ON "HealthcareOperationalSuspension"("discoveryState");

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcareOperationalEscalation_idempotencyKey_key" ON "HealthcareOperationalEscalation"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalEscalation_escalationType_status_idx" ON "HealthcareOperationalEscalation"("escalationType", "status");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalEscalation_severity_status_idx" ON "HealthcareOperationalEscalation"("severity", "status");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalEscalation_subjectType_subjectId_createdAt_idx" ON "HealthcareOperationalEscalation"("subjectType", "subjectId", "createdAt");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalEscalation_assignedTo_status_idx" ON "HealthcareOperationalEscalation"("assignedTo", "status");

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcareOperationalIncident_idempotencyKey_key" ON "HealthcareOperationalIncident"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalIncident_incidentType_status_idx" ON "HealthcareOperationalIncident"("incidentType", "status");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalIncident_severity_status_idx" ON "HealthcareOperationalIncident"("severity", "status");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalIncident_assignedTo_status_idx" ON "HealthcareOperationalIncident"("assignedTo", "status");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalIncident_moderationCaseId_idx" ON "HealthcareOperationalIncident"("moderationCaseId");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalIncident_consultationId_idx" ON "HealthcareOperationalIncident"("consultationId");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalIncident_pharmacyId_idx" ON "HealthcareOperationalIncident"("pharmacyId");
CREATE INDEX IF NOT EXISTS "HealthcareOperationalIncident_providerId_idx" ON "HealthcareOperationalIncident"("providerId");

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcareDiscoveryGovernance_subjectType_subjectId_key" ON "HealthcareDiscoveryGovernance"("subjectType", "subjectId");
CREATE UNIQUE INDEX IF NOT EXISTS "HealthcareDiscoveryGovernance_idempotencyKey_key" ON "HealthcareDiscoveryGovernance"("idempotencyKey");
CREATE INDEX IF NOT EXISTS "HealthcareDiscoveryGovernance_visibilityState_updatedAt_idx" ON "HealthcareDiscoveryGovernance"("visibilityState", "updatedAt");
CREATE INDEX IF NOT EXISTS "HealthcareDiscoveryGovernance_activeUntil_idx" ON "HealthcareDiscoveryGovernance"("activeUntil");
CREATE INDEX IF NOT EXISTS "HealthcareDiscoveryGovernance_actorId_createdAt_idx" ON "HealthcareDiscoveryGovernance"("actorId", "createdAt");
