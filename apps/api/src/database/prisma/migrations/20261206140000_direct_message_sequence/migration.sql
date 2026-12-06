-- Additive per-thread monotonic message sequences and sequence-based read cursors.
-- Preserves existing message history and maps lastReadAt onto lastReadSequence.

ALTER TABLE "DirectMessageThread"
ADD COLUMN IF NOT EXISTS "nextSequence" BIGINT NOT NULL DEFAULT 1;

ALTER TABLE "DirectMessage"
ADD COLUMN IF NOT EXISTS "sequence" BIGINT;

ALTER TABLE "DirectMessageParticipant"
ADD COLUMN IF NOT EXISTS "lastReadSequence" BIGINT;

-- Backfill sequences in send order (createdAt, then id) within each thread.
WITH ordered AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "threadId"
      ORDER BY "createdAt" ASC, "id" ASC
    ) AS seq
  FROM "DirectMessage"
  WHERE "sequence" IS NULL
)
UPDATE "DirectMessage" AS dm
SET "sequence" = ordered.seq
FROM ordered
WHERE dm."id" = ordered."id"
  AND dm."sequence" IS NULL;

-- Threads with no messages keep nextSequence = 1; otherwise advance past the max.
UPDATE "DirectMessageThread" AS thread
SET "nextSequence" = COALESCE(stats."maxSequence", 0) + 1
FROM (
  SELECT "threadId", MAX("sequence") AS "maxSequence"
  FROM "DirectMessage"
  GROUP BY "threadId"
) AS stats
WHERE thread."id" = stats."threadId";

-- Map existing timestamp cursors onto the highest message sequence at or before lastReadAt.
UPDATE "DirectMessageParticipant" AS participant
SET "lastReadSequence" = cursor."readSequence"
FROM (
  SELECT
    p."threadId",
    p."userId",
    MAX(m."sequence") AS "readSequence"
  FROM "DirectMessageParticipant" AS p
  INNER JOIN "DirectMessage" AS m
    ON m."threadId" = p."threadId"
   AND m."createdAt" <= p."lastReadAt"
  WHERE p."lastReadAt" IS NOT NULL
    AND p."lastReadSequence" IS NULL
  GROUP BY p."threadId", p."userId"
) AS cursor
WHERE participant."threadId" = cursor."threadId"
  AND participant."userId" = cursor."userId"
  AND participant."lastReadSequence" IS NULL;

ALTER TABLE "DirectMessage"
ALTER COLUMN "sequence" SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "DirectMessage_threadId_sequence_key"
ON "DirectMessage"("threadId", "sequence");

CREATE INDEX IF NOT EXISTS "DirectMessage_threadId_sequence_idx"
ON "DirectMessage"("threadId", "sequence");
