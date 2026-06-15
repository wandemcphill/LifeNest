# LifeNest Production Deployment Rehearsal

Date: 2026-06-12

Verdict: NOT APPROVED

This is a deployment rehearsal based on source code and local command execution. It is not a certification. Existing certification documents were not accepted as proof.

## Required Validation Results

| Command | Result | Evidence |
| --- | --- | --- |
| `npm --workspace apps/api run typecheck` | PASS | TypeScript completed with exit code 0. |
| `npm run check:api:direct` | PASS | 259 API direct specs passed, 0 failed. Coverage included auth refresh replay/concurrency, scoped consultations, wallet concurrency, duplicate webhooks, escrow release protection, realtime authorization/recovery, storage/media pipeline, scheduler leases, and subscription authorization. |
| `prisma validate` | FAIL without env | `DATABASE_URL` was missing, Prisma returned P1012. This is a deployability gate, not a schema syntax failure. |
| `DATABASE_URL=postgresql://... prisma validate --schema src/database/prisma/schema.prisma` | PASS | Schema validated successfully once `DATABASE_URL` was present. |
| `flutter analyze` | FAIL | 60 issues: warnings for unused imports/fields and info-level deprecated API usage. Analyzer exits non-zero in this repo. |
| `flutter test` | FAIL | 183 passed, 44 failed before final completion. Failures included golden diffs, missing widget targets, duplicate text assertions, and a `LifeNestSpark` inherited-widget lifecycle assertion. |

Additional rehearsal commands:

| Command | Result | Evidence |
| --- | --- | --- |
| `npm run check:infra` | PASS | Verified Dockerfile source contract, compose static contract, staging compose contract, Kubernetes contract, and CI evidence wiring. |
| `npm run check:runtime-env` | PASS | Runtime env example check passed. |
| `npm run check:env` | PASS | Parsed 50 example env vars plus Compose, Kubernetes, and script env usage. |
| `npm run check:stage3:source` | PASS | Source gate passed for queued placeholder scan, media contract, notification/moderation processor boundary, and healthcare/media exposure. |
| `npm run check:hardening` | PASS | Verified 7 hardening groups. |
| `npm run check:backup` | PASS with live restore skipped | Render managed Postgres backup config and runbook exist; live restore proof skipped because `DATABASE_RESTORE_URL` was not set. |
| `npm run check:compose` | SKIPPED | Docker CLI unavailable in this environment. |
| `npm run check:docker-build` | SKIPPED | Docker CLI unavailable in this environment. |
| `npm run check:prisma:dev` | PARTIAL | Schema/migrations present, Prisma CLI installed, 25 migration files found. Prisma validate and generated client checks skipped because `DATABASE_URL` was not set and generated client was absent before `prisma generate`. |

## Phase 1: Deployability Verification

| Component | Result | Source Evidence | Rehearsal Notes |
| --- | --- | --- | --- |
| API service | PASS with mobile-release caveat | `apps/api/src/main.ts` validates runtime env, installs crash handlers, sets `/api/health` and `/api/ready`; `render.yaml` defines `lifenest-staging-api` with 2 instances and health path `/api/ready`. | API typecheck and direct specs pass. API can build logically, but full product deployment cannot be approved while mobile validation fails. |
| Worker service | PASS source/config; live container not exercised | `apps/api/src/modules/redis/worker-entrypoint.ts` creates BullMQ workers, `/healthz`, `/readyz`, dead-letter publishing, and exits non-zero if not ready; `render.yaml` defines 2 worker instances. | Direct tests cover queue contracts and worker/scheduler boundaries. Docker unavailable, so worker container boot was not executed locally. |
| Scheduler service | PASS source/config; live container not exercised | `render.yaml` defines `lifenest-staging-scheduler`; worker entrypoint uses `LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler`; direct specs verified lease contention/failover. | Scheduler behavior is source-tested, but not live-compose exercised here. |
| PostgreSQL | PASS config; live DB not exercised | `render.yaml` declares managed Postgres 16; Prisma schema targets PostgreSQL; migrations directory contains 25 migrations. | No live Postgres was available in this rehearsal. Readiness code checks `SELECT 1` and migration table health. |
| Redis | PASS config; live Redis not exercised | `render.yaml` declares keyvalue Redis with `noeviction`; worker/API require `REDIS_URL`; readiness checks Redis. | No live Redis was available here. Realtime and queues degrade/fail based on source tests and direct specs. |
| BullMQ | PASS source/config; live Redis-backed queues not exercised | Queue contracts define replay, media, push, moderation, protected-timeout, visit-safety, and healthcare-ops queues with retry/dead-letter policy. | Direct API specs cover queue contracts and scheduler dedupe. No real Redis queue runtime was started. |
| Cloudflare R2 | PASS config validation; live R2 not exercised | Runtime env fails closed if R2 credentials/buckets are missing; storage provider implements SigV4 signed PUT/GET/DELETE. | Direct tests cover S3-compatible signed object write/read/delete and media pipeline logic. No real R2 credentials were present. |
| LiveKit | PASS fail-closed token service; live LiveKit not exercised | `LiveKitTokenService` refuses tokens without `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_WS_URL`; tests cover configured and unconfigured paths. | Real LiveKit room join/media transport was not exercised. |
| WebSocket infrastructure | PASS source/direct tests; multi-node live not exercised | `RealtimeGateway` revalidates cached socket users against active refresh/device sessions, scopes room subscriptions to participants/admins, and denies domain recovery to non-admins. | Direct specs cover normal recovery, scoped room IDs, admin domain scopes, duplicate suppression, and revoked-session revalidation. No two-node live Socket.IO deployment was started. |
| Environment validation | PASS | `runtime-env.ts` requires database, Redis, BullMQ prefix, JWT, encryption, payment secrets, and R2 credentials when R2 is selected; source tests cover fail-closed storage config. | Exact `prisma validate` fails without `DATABASE_URL`, which is acceptable as a gate but blocks raw local validation. |
| Prisma migrations | PASS source; live deploy not executed | 25 migration folders plus `migration_lock.toml`; `prisma-runtime-check.ts` runs `migrate deploy` and `migrate status` in deploy mode. | Live `migrate deploy` was not run because no rehearsal database was available. |

## Phase 2: Production Operation Rehearsal

| Area | Result | Evidence |
| --- | --- | --- |
| User onboarding | PASS API direct | Direct specs passed for registration, login/session creation, refresh rotation replay rejection, concurrent refresh single winner, revoked session rejection for realtime reuse, and multi-device continuity. |
| Logout | PARTIAL | Session revocation paths are tested for revoked realtime/device sessions. A full browser/mobile logout journey is not clean because mobile test suite fails. |
| Multi-device login | PASS API direct | Auth direct specs cover trusted devices and device-session revocation. |
| Wallet | PASS API direct | Direct specs passed for durable credit/debit, settlement, withdrawal/payout request, reconciliation, double-payout race, concurrent mutation, replay after restart, and durable balance authority. |
| Payments | PASS API direct | Direct specs passed for intent/provider handling, webhook inbox, duplicate webhook retry, late failed webhook non-regression, refund/chargeback reversal, and reconciliation. |
| Escrow | PASS API direct | Direct specs passed for create/fund/release/refund/dispute, stale release-pending protection, double-release protection, timeout sweep, and actor access guards. |
| Notifications | PASS API direct, PARTIAL realtime live | Direct specs passed for durable notifications and realtime/outbox publication. Live websocket delivery/reconnect was source-tested, not live multi-node exercised. |
| Realtime | PASS API direct, PARTIAL live | Direct specs passed for disconnect/recover logic, scope authorization, duplicate suppression, and revoked-session revalidation. Redis pub/sub multi-node behavior was not live exercised because Docker/Redis were unavailable. |
| Storage | PASS API direct, PARTIAL external | Direct specs passed for local and S3-compatible signed object write/read/delete, policy blocks, quarantine, media scan/transcode/manifest/delete. Real R2 was not exercised. |
| Admin | PARTIAL | API direct specs cover moderation, reports-style moderation operations, trust/safety, protected transactions, and operational queues. Admin web runtime/build was not part of required command set in this rehearsal. |

## Phase 3: Failure Simulation Summary

| Failure Class | Result | Evidence |
| --- | --- | --- |
| Redis unavailable | PARTIAL | Runtime env requires `REDIS_URL`; readiness reports Redis/BullMQ unavailable. Direct specs cover queue roles, but no live Redis outage was simulated. |
| Worker restart | PARTIAL | Worker exits non-zero on not-ready state and exposes `/readyz`; direct queue specs passed. Live process restart not executed. |
| Scheduler restart | PASS source/direct | Distributed lease direct specs passed for contention, renewal, lease release, and scheduler failover enqueue. |
| API restart | PARTIAL | Auth, wallet, payments, notifications, moderation, healthcare, and storage hydration direct specs passed. Live API process restart not executed. |
| Database restart | PARTIAL | Durable hydration specs passed. Live DB restart not executed. |
| Duplicate webhook | PASS | Direct specs passed for duplicate paid webhooks and webhook inbox idempotency. |
| Replay attack | PASS | Auth refresh replay and wallet business-key replay specs passed. |
| Double payout | PASS | Concurrent payout race spec passed: exactly one funded, one rejected. |
| Double settlement | PASS with caveat | Direct specs cover business-key duplicate durable settlement rows. Source logs in tests show one duplicate settlement drift scenario used for reconciliation detection, so reconciliation must remain an operational control. |
| Double release | PASS | Cross-worker release-pending and release idempotency specs passed. |
| Concurrent wallet mutation | PASS | Concurrent debit/credit/payout direct specs passed under durable balance authority. |
| Lost websocket connection | PASS direct | Recovery specs passed for scoped events and authoritative refresh. |
| Duplicate event publication | PASS direct | Realtime idempotency key and duplicate suppression covered. |
| Missing storage credentials | PASS | Runtime env storage validation test passed: staging boot fails closed when R2 is selected without credentials. |
| Upload/download failure | PASS direct | Storage direct tests cover failed scan quarantine, blocked downloads, deleted/quarantined objects, and S3-compatible request failures. |

## Phase 4: Observability

Verified:

- Structured JSON runtime logging in `runtime-env.ts`.
- Fatal alert path in `alerting.ts`, with optional `ALERT_WEBHOOK_URL`.
- API `/api/health`, `/api/ready`, `/api/readiness`.
- Worker `/healthz`, `/readyz`.
- Readiness includes PostgreSQL, Prisma migrations, Redis, and BullMQ.
- Worker logs completed/failed jobs and dead-letters exhausted failures.
- Backup/restore runbook and pre-deploy snapshot requirement exist.

Blind spots:

- Alert webhook is optional and was not live-tested against a paging provider.
- No metrics exporter or dashboard query validation was executed.
- Docker unavailable, so no container logs, multi-node readiness transitions, or real restart behavior were observed.
- No live Postgres restore was executed because `DATABASE_RESTORE_URL` was not set.
- Mobile analyzer/test failures mean client release observability and UX error handling are not clean enough for full production.

## Phase 5: Production Risk Review

| Risk | Level | Evidence |
| --- | --- | --- |
| Financial risk | MEDIUM | Wallet/escrow/payment direct specs are strong, including replay, duplicate webhook, concurrency, chargeback, and double-release protection. Remaining risk is lack of live provider/R2/DB rehearsal and one reconciliation drift path requiring operational control. |
| Security risk | MEDIUM | Auth refresh replay, revoked realtime sessions, participant-scoped realtime, consultation scoping, storage policy, and admin gates pass direct tests. Remaining risk is no live multi-node or external provider credential rehearsal. |
| Operational risk | HIGH | Docker unavailable, live worker/scheduler/API restart not exercised, live restore skipped, and alert webhook not tested. |
| Infrastructure risk | HIGH | Source config is present, but live PostgreSQL, Redis, BullMQ, R2, LiveKit, and multi-node Socket.IO were not stood up in this environment. |
| Scalability risk | MEDIUM | Render config has 2 API instances and 2 workers, durable wallet authority, Redis pub/sub, and scheduler leases. No load or multi-node live test was executed. |
| Reputational risk | HIGH | `flutter analyze` and `flutter test` fail. Shipping with failing mobile validation risks broken client screens and visible regressions. |

## Final Verdict

NOT APPROVED

The backend source and direct API rehearsal are much stronger than earlier risk posture: critical financial, auth, storage, moderation, realtime authorization, and queue behaviors passed direct tests. However, deployment approval cannot be granted because required mobile validation fails, exact Prisma validation fails without deployment env, Docker/live topology could not be executed, and no real Postgres/Redis/R2/LiveKit deployment rehearsal occurred.
