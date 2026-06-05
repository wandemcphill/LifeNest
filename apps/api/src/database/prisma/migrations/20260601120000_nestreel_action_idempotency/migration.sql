ALTER TABLE "NestReelAction"
  ADD COLUMN IF NOT EXISTS "idempotencyKey" TEXT;

UPDATE "NestReelAction" action
SET "idempotencyKey" = NULLIF(action."metadata"->>'idempotencyKey', '')
WHERE action."idempotencyKey" IS NULL
  AND action."metadata" ? 'idempotencyKey'
  AND NULLIF(action."metadata"->>'idempotencyKey', '') IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "NestReelAction" duplicate
    WHERE duplicate."id" <> action."id"
      AND NULLIF(duplicate."metadata"->>'idempotencyKey', '') =
          NULLIF(action."metadata"->>'idempotencyKey', '')
  );

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM (
      SELECT "nestPulseActionId"
      FROM "NestReelAction"
      WHERE "nestPulseActionId" IS NOT NULL
      GROUP BY "nestPulseActionId"
      HAVING COUNT(*) > 1
    ) duplicate_nestpulse_actions
  ) THEN
    RAISE EXCEPTION 'Cannot add NestReelAction_nestPulseActionId_key: duplicate nestPulseActionId rows exist';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "NestReelAction_nestPulseActionId_key"
  ON "NestReelAction"("nestPulseActionId");

CREATE UNIQUE INDEX IF NOT EXISTS "NestReelAction_idempotencyKey_key"
  ON "NestReelAction"("idempotencyKey");
