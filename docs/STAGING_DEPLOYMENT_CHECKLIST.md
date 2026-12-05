# LifeNest staging deployment checklist

Status: ready for **approval-gated** staging deploy. Do **not** deploy production from this checklist.

Validated against [`render.yaml`](../render.yaml) and current API/mobile release gates on `main`.

## Architecture (staging)

| Service | Role |
| --- | --- |
| `lifenest-staging-api` | Public NestJS API (`/api/ready` health) |
| `lifenest-staging-worker` | Private BullMQ worker |
| `lifenest-staging-scheduler` | Private worker+scheduler role |
| `lifenest-staging-postgres` | PostgreSQL 16 |
| `lifenest-staging-redis` | Redis-compatible Key Value |
| `lifenest-staging-shared` | Shared env group (`sync: false` for payment/LiveKit secrets) |

## Pre-deploy checks

1. Confirm `main` SHA and green CI (`static-canon`, `mobile-verify`, `postgres-integration`).
2. Confirm Flutter CI executed (not skipped) and API typecheck/build executed.
3. Confirm disposable Postgres migration job applied all migrations, including `20261206100000_consultation_active_slot_uniqueness`.
4. Run active-slot duplicate pre-check on staging DB (see [`CONSULTATION_ACTIVE_SLOT_MIGRATION.md`](CONSULTATION_ACTIVE_SLOT_MIGRATION.md)). Do not apply if duplicates exist.
5. Confirm secret **names** present in Render (do not paste values): Paystack, Korapay, LiveKit, JWT/encryption, object storage, Health Vault keys, `DATABASE_URL`, `REDIS_URL`.
6. Confirm `CORS_ORIGINS` / `ALLOWED_ORIGINS` match intended staging web origins.
7. Confirm build/start/predeploy scripts: `render:build:api`, `render:predeploy:prisma`, `render:start:api` / `render:start:worker`.

## Deploy steps (staging only, after explicit approval)

1. Obtain explicit approval in chat/ticket for staging deploy.
2. Blueprint sync / deploy via Render for the staging environment only.
3. Watch predeploy `prisma migrate deploy` logs.
4. Verify `GET /api/ready` on the staging API.
5. Smoke: auth login, Care Circle invite accept/revoke, consultation hold/book, pharmacy authorize path (no live charge), Health Vault create/list as owner.
6. Confirm worker/scheduler process roles via `LIFENEST_QUEUE_RUNTIME_ROLE`.

## Explicitly out of scope without separate approval

- Production migrations
- Production deploy
- Live Paystack/Korapay charges against real cards
- Destructive storage or patient-record deletion
- Claiming WASM release readiness (JS web build only)

## Rollback notes

- API/worker: redeploy previous Render deploy.
- Migration-specific: see consultation active-slot rollback SQL; do not drop tables.
