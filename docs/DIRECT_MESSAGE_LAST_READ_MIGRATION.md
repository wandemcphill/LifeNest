# Direct message `lastReadAt` migration

Migration: `20261206120000_direct_message_last_read`

## Change

Adds nullable `DirectMessageParticipant.lastReadAt` for durable unread cursors.

## Safety

- Additive, nullable column (`ADD COLUMN IF NOT EXISTS`).
- No backfill required; null means all non-self messages count as unread until the participant opens the thread.
- Rollback: `ALTER TABLE "DirectMessageParticipant" DROP COLUMN IF EXISTS "lastReadAt";`

## Apply policy

- Apply on disposable/local/staging Postgres only after checklist approval.
- Do **not** apply to production without explicit approval.
