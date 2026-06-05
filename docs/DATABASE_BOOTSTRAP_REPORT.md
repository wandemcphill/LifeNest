# LifeNest Database Bootstrap Report

Date: 2026-06-04

Scope: Prisma bootstrap readiness for a brand-new PostgreSQL production database using `apps/api/src/database/prisma/schema.prisma` and `apps/api/src/database/prisma/migrations`.

## Bootstrap Verdict

The migration chain is ready for an empty PostgreSQL bootstrap after one migration defect was fixed during this audit.

Detected defect: `HealthcareRoomModerationReportStatus` in the final Prisma schema included `triaged`, but the migration chain did not create that enum value. This would cause schema drift after `prisma migrate deploy` from an empty database. A follow-up migration was added:

- `20260604100000_healthcare_room_moderation_status_triaged`

After the fix, all 63 Prisma enums have matching value sets between the final schema and the migration chain. Four enums still have order-only drift from earlier additive enum migrations: `VerificationStatus`, `VerificationSubjectType`, `HealthcareRoomConsentDecision`, and `ModerationStatus`. This is not an empty bootstrap blocker, but production code should not rely on PostgreSQL enum sort order for these values.

## Verification Summary

Commands run:

```powershell
$env:DATABASE_URL='postgresql://lifenest:lifenest@localhost:5432/lifenest?schema=public'
npm exec --workspace apps/api -- prisma validate --schema src/database/prisma/schema.prisma
npm run check:prisma:dev
npm run prisma:generate
npm exec --workspace apps/api -- prisma migrate diff --from-empty --to-schema-datamodel src/database/prisma/schema.prisma --script
```

Results:

- Prisma schema validation passed.
- Prisma readiness check passed with 102 models, 63 enums, PostgreSQL migration lock, 19 migration SQL files, generated client present, and seed command declared.
- Prisma Client generation passed with Prisma Client v5.22.0.
- Prisma rendered SQL from an empty starting point to the final datamodel successfully.
- A live `prisma migrate deploy` rehearsal was not executed because this environment does not provide a disposable PostgreSQL instance, and Docker is not installed. A live empty-database rehearsal remains required before production cutover.

## Migration Sequence

Prisma applies timestamped migration directories in lexicographic order. The two `20260531120000_*` migrations sort deterministically by full directory name and do not have a detected ordering conflict.

| Migration | Purpose | Risk | Notes |
| --- | --- | --- | --- |
| `20260527123000_phase1_foundation` | Establishes the base LifeNest relational schema, enums, indexes, and foreign keys. | High | Large foundational DDL. Empty bootstrap safe. Rollback after data lands requires restore or forward migration. |
| `20260527143000_nestreel_nestpulse_persistence` | Adds NestReel and NestPulse persistence structures. | Medium | Empty bootstrap safe. Review feed/action constraints before reusing against populated data. |
| `20260528110000_healthcare_marketplace_ecosystem` | Adds healthcare marketplace/provider ecosystem structures and extends verification enums. | Medium | Empty bootstrap safe. Enum additions are forward-only in normal PostgreSQL operations. |
| `20260528160000_trust_escrow_visit_safety` | Adds trust, escrow, visit-safety, fee-tier, and protection-policy structures. | High | Contains seed inserts for default fee tiers and protection policy. Empty bootstrap safe; existing databases can conflict if manually pre-seeded. |
| `20260530120000_durable_moderation_operations` | Adds durable moderation case/event operations and extends moderation statuses. | Medium | Empty bootstrap safe. Existing databases must satisfy new unique/idempotency constraints. |
| `20260530133000_wallet_ledger_business_key` | Adds ledger business-key uniqueness for financial idempotency. | High | Empty bootstrap safe. Existing ledgers require duplicate checks before applying. |
| `20260530143000_distributed_survivability_primitives` | Adds survivability primitives such as outbox, leases, and webhook delivery metadata. | Medium | Adds required webhook columns with defaults, which is safe for empty bootstrap and controlled backfill. |
| `20260530210000_trust_centric_auth` | Adds trust-centric authentication and account-safety structures. | Medium | Empty bootstrap safe. Auth rollback is operationally risky once identities use the new records. |
| `20260531120000_clinical_continuity_hardening` | Hardens prescriptions, medical tests, and clinical continuity metadata. | High | Contains data backfills for existing prescription/test rows. Empty bootstrap safe; populated databases should run preflight row-count and lock-impact checks. |
| `20260531120000_durable_healthcare_trust` | Adds durable healthcare trust, verification, and trust-evidence structures. | Medium | Empty bootstrap safe. Trust-state uniqueness should be checked before existing-data rollout. |
| `20260531133000_clinical_notes_attachments` | Adds clinical note attachment structures. | Medium | Empty bootstrap safe. Attachment ownership and cascade behavior should be monitored in production. |
| `20260531143000_clinical_access_governance` | Adds clinical access governance and audit structures. | Medium | Empty bootstrap safe. Rollback is sensitive because access/audit records may become compliance evidence. |
| `20260531170000_clinical_attachment_governance` | Adds attachment governance metadata and backfills attachment lineage/checksum fields. | High | Empty bootstrap safe. Existing attachment rows may be rewritten during backfill. |
| `20260601090000_healthcare_operational_governance` | Adds healthcare operational governance structures. | Medium | Empty bootstrap safe. Governance records should be retained rather than manually pruned. |
| `20260601103000_healthcare_controlled_pilot_operations` | Adds controlled pilot operations, admission, and operational tracking structures. | Medium | Empty bootstrap safe. Existing data must satisfy pilot uniqueness/idempotency constraints. |
| `20260601120000_nestreel_action_idempotency` | Adds NestReel action idempotency and duplicate protection. | High | Contains duplicate guard that can raise on populated data. Empty bootstrap safe. Existing deployments need duplicate `nestPulseActionId` cleanup before deploy. |
| `20260602100000_durable_appreciation_infrastructure` | Adds durable appreciation/tipping infrastructure and creator earnings records. | High | Empty bootstrap safe. Existing data risk comes from non-idempotent column additions and unique idempotency/earnings indexes. |
| `20260603100000_healthcare_rooms_continuity` | Adds healthcare room continuity, consent, messaging, moderation, and audit structures. | Medium | Mostly idempotent hand-written DDL. Original enum set missed `triaged`; fixed by the next migration. |
| `20260604100000_healthcare_room_moderation_status_triaged` | Adds missing `triaged` enum value for healthcare room moderation reports. | Low | Defect fix. Uses `ADD VALUE IF NOT EXISTS 'triaged' BEFORE 'in_review'`. |

## Schema And Constraint Audit

Ordering:

- Migration directory ordering is deterministic.
- The duplicate timestamp prefix on two clinical/trust migrations is safe because their full names sort consistently and no direct dependency conflict was detected.

Foreign keys and cascades:

- The migration chain contains a mix of `CASCADE`, `RESTRICT`, and `SET NULL` delete behaviors.
- Child/session/support records commonly cascade from their parent records.
- Financial, ledger, wallet, consultation, and other core business records generally use restrictive relationships, which reduces accidental financial or clinical data deletion.
- Optional reviewer/actor/user references commonly use `SET NULL`, preserving audit records when an optional actor is removed.

Indexes and unique constraints:

- Empty bootstrap is safe for all unique constraints.
- Existing-data rollout requires duplicate preflight checks for ledger business keys, moderation idempotency keys, clinical idempotency keys, NestReel action idempotency keys, tip idempotency keys, creator earnings `tipId`, and pilot/governance subject uniqueness.

Enum evolution:

- No enum value is missing after `20260604100000_healthcare_room_moderation_status_triaged`.
- PostgreSQL enum additions are effectively forward-only operational changes. Rollback should be handled by restore or forward migration, not by trying to remove enum values in place.
- Do not compare the order of `VerificationStatus`, `VerificationSubjectType`, `HealthcareRoomConsentDecision`, or `ModerationStatus` values in SQL.

Nullable to required transitions:

- No migration was found that adds a required column without a default or backfill.
- Required columns added to existing tables are protected by defaults or explicit update steps.

Data migrations:

- `20260528160000_trust_escrow_visit_safety` inserts default escrow fee and transaction protection policy rows.
- `20260531120000_clinical_continuity_hardening` backfills prescription and medical test timestamps.
- `20260531170000_clinical_attachment_governance` backfills clinical attachment governance fields.
- `20260601120000_nestreel_action_idempotency` backfills action idempotency keys and raises if unsafe duplicate legacy action data exists.

## Risk Assessment

Rollback risk: High

Prisma migrations do not include down migrations, and several changes are PostgreSQL enum additions or large foundational table additions. Production rollback should be database restore, blue/green cutback before writes, or forward-fix migration.

Data-loss risk: Low for empty bootstrap, moderate for populated rollout

No destructive DDL such as `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, or bulk `DELETE` was detected in the migration chain. The main data-loss risk is operational: cascade behavior after application deletes, or manual rollback attempts on a populated database.

Manual intervention risk: Low for empty bootstrap, moderate for existing database deploy

An empty database should not need manual intervention after the enum fix. Existing databases require preflight checks for duplicate unique keys, pre-seeded escrow/protection rows, and duplicate legacy NestReel action references.

## Production Notes

- Set `DATABASE_URL` to the target PostgreSQL database before running Prisma commands.
- Run a disposable empty PostgreSQL rehearsal before production:

```powershell
npm exec --workspace apps/api -- prisma migrate deploy --schema src/database/prisma/schema.prisma
npm run prisma:generate
```

- For deeper migration-chain verification, run migration diff with a real shadow database:

```powershell
npm exec --workspace apps/api -- prisma migrate diff --from-empty --to-migrations src/database/prisma/migrations --shadow-database-url $env:SHADOW_DATABASE_URL --script
```

- Do not manually rerun individual non-idempotent migrations. Let Prisma's `_prisma_migrations` table control applied state.
- Back up any populated production database before applying this chain.
- For existing environments, run duplicate preflight checks before the high-risk unique-index migrations.
- Keep enum value changes forward-only. If an enum correction is needed, add a follow-up migration rather than editing applied migration history.

## Final Readiness Status

For a brand-new production database, the repository is ready for bootstrap by audit and Prisma validation, with one required follow-up migration added to close enum drift. The only remaining gap is a live `prisma migrate deploy` rehearsal against a disposable empty PostgreSQL database, which could not be performed in this local environment because no PostgreSQL service or Docker runtime is available.
