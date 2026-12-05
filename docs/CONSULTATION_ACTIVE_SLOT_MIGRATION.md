# Consultation active-slot unique index — migration assessment

Migration: `apps/api/src/database/prisma/migrations/20261206100000_consultation_active_slot_uniqueness`

## What it does

Creates a **partial unique index**:

```sql
CREATE UNIQUE INDEX IF NOT EXISTS "Consultation_professional_active_slot_key"
ON "Consultation" ("professionalId", "scheduledAt")
WHERE "status" NOT IN ('cancelled', 'completed', 'no_show');
```

Two active consultations cannot share the same professional start instant. Cancelled / completed / no_show rows remain free for rebooking.

## Compatibility

- Compatible with the current Prisma `Consultation` model (`professionalId`, `scheduledAt`, `status`).
- Uses `IF NOT EXISTS`, so re-apply is idempotent.
- Does **not** rewrite historical rows.

## Production / staging pre-check (required before apply)

Run against a read replica or disposable restore first. Do **not** apply to production without explicit approval.

```sql
SELECT "professionalId", "scheduledAt", COUNT(*) AS active_count
FROM "Consultation"
WHERE "status" NOT IN ('cancelled', 'completed', 'no_show')
GROUP BY "professionalId", "scheduledAt"
HAVING COUNT(*) > 1;
```

If any rows return:

1. Reconcile duplicates (keep the earliest paid/live booking; cancel or reschedule losers).
2. Re-run the query until empty.
3. Then apply the migration during a low-traffic window.

## Locking / availability impact

- Index build on PostgreSQL 16 for this partial unique index typically takes an AccessExclusive lock only briefly for metadata; large tables may still block writes while the index builds.
- Prefer staging soak first. On large production tables, schedule during low booking volume and monitor `pg_stat_progress_create_index` if available.
- Application-level conflict checks remain; the index is the durable concurrency backstop.

## Rollback

Safe rollback when the index is no longer wanted:

```sql
DROP INDEX IF EXISTS "Consultation_professional_active_slot_key";
```

Rollback does not delete consultation rows. After drop, concurrent double-book risk returns to application-check-only.

## Automated coverage

`apps/api/test/consultation-db-authority.spec.ts` includes concurrent booking, cancel-then-rebook, and reschedule conflict cases. Disposable PostgreSQL CI continues to run `prisma migrate deploy` including this migration.
