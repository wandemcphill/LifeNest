-- Healthcare rooms continuity infrastructure.
-- Makes consultation/support rooms server-authoritative with durable
-- participants, consent, lifecycle, and moderation report lineage.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HealthcareRoomType') THEN
    CREATE TYPE "HealthcareRoomType" AS ENUM ('consultation', 'support', 'creator_live');
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HealthcareRoomLifecycle') THEN
    CREATE TYPE "HealthcareRoomLifecycle" AS ENUM (
      'scheduled',
      'waiting',
      'active',
      'degraded',
      'reconnecting',
      'ended',
      'failed'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HealthcareRoomParticipantRole') THEN
    CREATE TYPE "HealthcareRoomParticipantRole" AS ENUM (
      'patient',
      'provider',
      'clinical_moderator'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HealthcareRoomConsentKind') THEN
    CREATE TYPE "HealthcareRoomConsentKind" AS ENUM (
      'consultation_entry',
      'recording'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HealthcareRoomConsentDecision') THEN
    CREATE TYPE "HealthcareRoomConsentDecision" AS ENUM (
      'granted',
      'revoked',
      'declined'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HealthcareRoomModerationReportStatus') THEN
    CREATE TYPE "HealthcareRoomModerationReportStatus" AS ENUM (
      'submitted',
      'in_review',
      'resolved',
      'dismissed',
      'escalated'
    );
  END IF;
END $$;

ALTER TABLE "Room"
  ADD COLUMN IF NOT EXISTS "healthcareType" "HealthcareRoomType",
  ADD COLUMN IF NOT EXISTS "healthcareLifecycle" "HealthcareRoomLifecycle" NOT NULL DEFAULT 'scheduled',
  ADD COLUMN IF NOT EXISTS "creatorLiveEnabled" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS "Room_healthcareType_healthcareLifecycle_idx"
  ON "Room"("healthcareType", "healthcareLifecycle");

CREATE TABLE IF NOT EXISTS "HealthcareRoomParticipant" (
  "id" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "role" "HealthcareRoomParticipantRole" NOT NULL,
  "joinedAt" TIMESTAMP(3),
  "leftAt" TIMESTAMP(3),
  "removedAt" TIMESTAMP(3),
  "removedBy" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "HealthcareRoomParticipant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcareRoomParticipant_roomId_userId_role_key"
  ON "HealthcareRoomParticipant"("roomId", "userId", "role");

CREATE INDEX IF NOT EXISTS "HealthcareRoomParticipant_roomId_role_idx"
  ON "HealthcareRoomParticipant"("roomId", "role");

CREATE INDEX IF NOT EXISTS "HealthcareRoomParticipant_userId_role_idx"
  ON "HealthcareRoomParticipant"("userId", "role");

CREATE TABLE IF NOT EXISTS "HealthcareRoomConsentRecord" (
  "id" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "actorId" TEXT,
  "consentKind" "HealthcareRoomConsentKind" NOT NULL,
  "decision" "HealthcareRoomConsentDecision" NOT NULL,
  "policyVersion" TEXT NOT NULL,
  "grantedAt" TIMESTAMP(3),
  "revokedAt" TIMESTAMP(3),
  "ipAddress" TEXT,
  "deviceId" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "HealthcareRoomConsentRecord_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "HealthcareRoomConsentRecord_roomId_userId_consentKind_createdAt_idx"
  ON "HealthcareRoomConsentRecord"("roomId", "userId", "consentKind", "createdAt");

CREATE INDEX IF NOT EXISTS "HealthcareRoomConsentRecord_userId_consentKind_decision_idx"
  ON "HealthcareRoomConsentRecord"("userId", "consentKind", "decision");

CREATE INDEX IF NOT EXISTS "HealthcareRoomConsentRecord_actorId_createdAt_idx"
  ON "HealthcareRoomConsentRecord"("actorId", "createdAt");

CREATE TABLE IF NOT EXISTS "HealthcareRoomLifecycleEvent" (
  "id" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "fromLifecycle" "HealthcareRoomLifecycle",
  "toLifecycle" "HealthcareRoomLifecycle" NOT NULL,
  "actorId" TEXT,
  "actorRole" TEXT,
  "reason" TEXT,
  "idempotencyKey" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "HealthcareRoomLifecycleEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "HealthcareRoomLifecycleEvent_idempotencyKey_key"
  ON "HealthcareRoomLifecycleEvent"("idempotencyKey");

CREATE INDEX IF NOT EXISTS "HealthcareRoomLifecycleEvent_roomId_createdAt_idx"
  ON "HealthcareRoomLifecycleEvent"("roomId", "createdAt");

CREATE INDEX IF NOT EXISTS "HealthcareRoomLifecycleEvent_toLifecycle_createdAt_idx"
  ON "HealthcareRoomLifecycleEvent"("toLifecycle", "createdAt");

CREATE INDEX IF NOT EXISTS "HealthcareRoomLifecycleEvent_actorId_createdAt_idx"
  ON "HealthcareRoomLifecycleEvent"("actorId", "createdAt");

CREATE TABLE IF NOT EXISTS "HealthcareRoomModerationReport" (
  "id" TEXT NOT NULL,
  "roomId" TEXT NOT NULL,
  "reporterId" TEXT,
  "subjectUserId" TEXT,
  "subjectRole" "HealthcareRoomParticipantRole",
  "parentReportId" TEXT,
  "moderationCaseId" TEXT,
  "category" TEXT NOT NULL,
  "reason" TEXT,
  "status" "HealthcareRoomModerationReportStatus" NOT NULL DEFAULT 'submitted',
  "lineage" JSONB,
  "metadata" JSONB,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "HealthcareRoomModerationReport_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "HealthcareRoomModerationReport_roomId_status_idx"
  ON "HealthcareRoomModerationReport"("roomId", "status");

CREATE INDEX IF NOT EXISTS "HealthcareRoomModerationReport_reporterId_createdAt_idx"
  ON "HealthcareRoomModerationReport"("reporterId", "createdAt");

CREATE INDEX IF NOT EXISTS "HealthcareRoomModerationReport_subjectUserId_createdAt_idx"
  ON "HealthcareRoomModerationReport"("subjectUserId", "createdAt");

CREATE INDEX IF NOT EXISTS "HealthcareRoomModerationReport_parentReportId_idx"
  ON "HealthcareRoomModerationReport"("parentReportId");

CREATE INDEX IF NOT EXISTS "HealthcareRoomModerationReport_moderationCaseId_idx"
  ON "HealthcareRoomModerationReport"("moderationCaseId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'HealthcareRoomParticipant_roomId_fkey'
  ) THEN
    ALTER TABLE "HealthcareRoomParticipant"
      ADD CONSTRAINT "HealthcareRoomParticipant_roomId_fkey"
      FOREIGN KEY ("roomId") REFERENCES "Room"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'HealthcareRoomParticipant_userId_fkey'
  ) THEN
    ALTER TABLE "HealthcareRoomParticipant"
      ADD CONSTRAINT "HealthcareRoomParticipant_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'HealthcareRoomConsentRecord_roomId_fkey'
  ) THEN
    ALTER TABLE "HealthcareRoomConsentRecord"
      ADD CONSTRAINT "HealthcareRoomConsentRecord_roomId_fkey"
      FOREIGN KEY ("roomId") REFERENCES "Room"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'HealthcareRoomConsentRecord_userId_fkey'
  ) THEN
    ALTER TABLE "HealthcareRoomConsentRecord"
      ADD CONSTRAINT "HealthcareRoomConsentRecord_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'HealthcareRoomConsentRecord_actorId_fkey'
  ) THEN
    ALTER TABLE "HealthcareRoomConsentRecord"
      ADD CONSTRAINT "HealthcareRoomConsentRecord_actorId_fkey"
      FOREIGN KEY ("actorId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'HealthcareRoomLifecycleEvent_roomId_fkey'
  ) THEN
    ALTER TABLE "HealthcareRoomLifecycleEvent"
      ADD CONSTRAINT "HealthcareRoomLifecycleEvent_roomId_fkey"
      FOREIGN KEY ("roomId") REFERENCES "Room"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'HealthcareRoomModerationReport_roomId_fkey'
  ) THEN
    ALTER TABLE "HealthcareRoomModerationReport"
      ADD CONSTRAINT "HealthcareRoomModerationReport_roomId_fkey"
      FOREIGN KEY ("roomId") REFERENCES "Room"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'HealthcareRoomModerationReport_reporterId_fkey'
  ) THEN
    ALTER TABLE "HealthcareRoomModerationReport"
      ADD CONSTRAINT "HealthcareRoomModerationReport_reporterId_fkey"
      FOREIGN KEY ("reporterId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'HealthcareRoomModerationReport_subjectUserId_fkey'
  ) THEN
    ALTER TABLE "HealthcareRoomModerationReport"
      ADD CONSTRAINT "HealthcareRoomModerationReport_subjectUserId_fkey"
      FOREIGN KEY ("subjectUserId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'HealthcareRoomModerationReport_moderationCaseId_fkey'
  ) THEN
    ALTER TABLE "HealthcareRoomModerationReport"
      ADD CONSTRAINT "HealthcareRoomModerationReport_moderationCaseId_fkey"
      FOREIGN KEY ("moderationCaseId") REFERENCES "ModerationCase"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;
