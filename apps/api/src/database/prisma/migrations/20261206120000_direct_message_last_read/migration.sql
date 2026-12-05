-- Durable per-participant unread cursor for direct message threads.
-- Safe to apply on empty or existing participant rows (nullable column).
ALTER TABLE "DirectMessageParticipant"
ADD COLUMN IF NOT EXISTS "lastReadAt" TIMESTAMP(3);
