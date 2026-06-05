ALTER TYPE "ModerationStatus" ADD VALUE IF NOT EXISTS 'in_review';
ALTER TYPE "ModerationStatus" ADD VALUE IF NOT EXISTS 'crisis_escalated';
ALTER TYPE "ModerationStatus" ADD VALUE IF NOT EXISTS 'medical_escalated';
ALTER TYPE "ModerationStatus" ADD VALUE IF NOT EXISTS 'dismissed';

ALTER TABLE "ModerationCase"
  ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT,
  ADD COLUMN IF NOT EXISTS "lastActionKey" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "ModerationCase_idempotencyKey_key"
  ON "ModerationCase"("idempotencyKey");

CREATE UNIQUE INDEX IF NOT EXISTS "ModerationCase_lastActionKey_key"
  ON "ModerationCase"("lastActionKey");

CREATE INDEX IF NOT EXISTS "ModerationCase_status_updatedAt_idx"
  ON "ModerationCase"("status", "updatedAt");

CREATE INDEX IF NOT EXISTS "ModerationCase_subjectType_subjectId_idx"
  ON "ModerationCase"("subjectType", "subjectId");

CREATE TABLE IF NOT EXISTS "ModerationCaseEvent" (
  "id" TEXT NOT NULL,
  "caseId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "fromStatus" "ModerationStatus",
  "toStatus" "ModerationStatus" NOT NULL,
  "actorId" TEXT,
  "actorRole" TEXT,
  "note" TEXT,
  "idempotencyKey" TEXT,
  "amplificationLocked" BOOLEAN,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ModerationCaseEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ModerationCaseEvent_idempotencyKey_key"
  ON "ModerationCaseEvent"("idempotencyKey");

CREATE INDEX IF NOT EXISTS "ModerationCaseEvent_caseId_createdAt_idx"
  ON "ModerationCaseEvent"("caseId", "createdAt");

CREATE INDEX IF NOT EXISTS "ModerationCaseEvent_actorId_createdAt_idx"
  ON "ModerationCaseEvent"("actorId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ModerationCaseEvent_caseId_fkey'
  ) THEN
    ALTER TABLE "ModerationCaseEvent"
      ADD CONSTRAINT "ModerationCaseEvent_caseId_fkey"
      FOREIGN KEY ("caseId") REFERENCES "ModerationCase"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
