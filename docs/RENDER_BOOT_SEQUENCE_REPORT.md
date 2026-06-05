# Render Boot Sequence Report

Date: 2026-06-04

Scope: THREAD J static production boot simulation for the LifeNest API, worker, and scheduler Render services. This report does not redesign runtime systems or add feature work. It traces the first Render startup path from build through readiness using `render.yaml`, package scripts, Nest bootstrap code, Prisma/Redis lifecycle hooks, worker/scheduler entrypoints, outbox startup, websocket gateways, and LiveKit token initialization.

Verification command run:

```powershell
npm run check:runtime-env
```

Result: passed. This guard checks the staging/certification/production `.env.*.example` inventories; it does not prove that `render.yaml` provides every strict runtime secret at first Render boot.

## Boot Order

1. Render build starts from `render.yaml`.
   - API, worker, and scheduler use `npm run render:build:api`.
   - That script runs `npm ci --workspace lifenest-api --include-workspace-root`, `npm run prisma:generate`, and `npm --workspace apps/api run build`.
   - Build-time Prisma Client generation should prevent the generated-client fallback path from being used at runtime.

2. Render pre-deploy migration runs.
   - API, worker, and scheduler use `npm run render:predeploy:prisma`.
   - That script runs `prisma validate` and `prisma migrate deploy` against `apps/api/src/database/prisma/schema.prisma`.
   - Runtime environment validation is not invoked by this Render pre-deploy script, so missing strict runtime secrets can still appear only when the service process starts.

3. API process starts with `npm run render:start:api`.
   - Entrypoint: `apps/api/src/main.ts`.
   - The process defaults `LIFENEST_QUEUE_RUNTIME_ROLE` to `api`.
   - `validateRuntimeEnvironment({ service: 'api' })` runs before `NestFactory.create`.
   - In `NODE_ENV=staging` or `NODE_ENV=production`, validation is strict and requires database, Redis, JWT, encryption, BullMQ, and payment provider secrets.
   - On validation failure or later bootstrap failure, `main.ts` logs `api.startup_failed` and calls `process.exit(1)`.

4. Nest application context is created.
   - Entrypoint: `NestFactory.create(AppModule, { rawBody: true })`.
   - Core import order in `AppModule`: `PrismaModule`, `RedisModule`, `PrivacyModule`, `OperationalOutboxModule`, `AuditModule`, `SecurityModule`, `AwarenessModule`, `AuthModule`, `HealthModule`, then product/runtime modules, ending with `ObservabilityModule`.
   - Global prefix `api`, CORS, request IDs, filters, validation pipes, and shutdown hooks are registered before `app.listen`.

5. Prisma initializes.
   - `PrismaService.onModuleInit()` calls `$connect()`.
   - If the actual Prisma Client is generated and the database is unreachable, Nest bootstrap should fail.
   - If Prisma Client is missing, the local fallback proxy does not fail at `$connect`; model/query access later throws `Prisma Client is not generated...`. The Render build path should avoid this by running `prisma generate`.

6. Redis and BullMQ initialize lazily in the API process.
   - `RedisModule` registers `QueueRegistryService`, `DistributedLeaseService`, and `SchedulerOwnerService`.
   - BullMQ queue producers are created lazily by `QueueRegistryService.getQueue()`.
   - Redis connection is validated by `/api/ready`, not by `NestFactory.create`.
   - `SecurityService` creates an ioredis client with `lazyConnect: true`; rate-limit calls fall back to memory if Redis operations fail.

7. Operational outbox starts.
   - `OperationalOutboxService.onModuleInit()` starts a dispatch interval unless `OPERATIONAL_OUTBOX_AUTORUN` is `0`, `false`, or `disabled`.
   - Dispatch tick failures are caught and logged; they do not fail Nest boot.

8. Domain hydration hooks run.
   - Wallet, payments, protected transactions, visit safety, moderation, consultations, healthcare pilot operations, and pharmacy verification attempt durable hydration on module init.
   - Most hydration failures are caught and degrade to in-memory/default state rather than failing boot.
   - This improves startup survivability but means readiness does not prove every domain cache has hydrated.

9. Scheduler registration in the API role is skipped or degraded.
   - Scheduler modules register processors only when the runtime role can process.
   - API role can produce but does not process scheduled work.
   - Scheduled enqueue attempts are role-aware and log skipped claims when not in a scheduler role.

10. Websocket gateways register with Nest.
    - Gateways exist for chat, presence, rooms, and support.
    - No external websocket dependency or third-party connection is opened during boot.
    - Database and auth checks occur per socket/request path.

11. LiveKit initialization is request-time only.
    - The token service reads `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_WS_URL` when a token is requested.
    - Missing LiveKit configuration does not fail boot; the first media-token request returns service unavailable.

12. API readiness is exposed.
    - Render web service health path is `/api/ready`.
    - `/api/ready` checks Postgres, Prisma migrations, Redis, and BullMQ producers.
    - `/api/health` is shallow liveness only and must not be used as Render readiness.

13. Worker and scheduler processes start with `npm run render:start:worker`.
    - Entrypoint: `apps/api/src/modules/redis/worker-entrypoint.ts`.
    - Worker role defaults to `worker,scheduler` if not supplied, but `render.yaml` explicitly sets `worker` for workers and `worker,scheduler` for scheduler.
    - Strict runtime env validation runs before the worker readiness server is started.
    - BullMQ workers and QueueEvents are created for all queue names when the role can process.
    - A Nest application context is also bootstrapped so module processors and domain services are available.
    - `/healthz` reports process liveness; `/readyz` reports Redis/BullMQ/domain-context readiness.

14. Scheduler-specific boot path.
    - The scheduler Render service runs the worker entrypoint with `LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler`.
    - Scheduler modules acquire durable leases through `DistributedLeaseService` and enqueue BullMQ jobs via `SchedulerOwnerService`.
    - Duplicate scheduler attempts are guarded by lease rows and deterministic queue job IDs.

## Critical Dependencies

Hard boot gates:

- `DATABASE_URL` with a valid `postgres:` or `postgresql:` URL in strict runtime.
- `REDIS_URL` with a valid `redis:` or `rediss:` URL in strict runtime.
- `BULLMQ_PREFIX`.
- `JWT_SECRET`.
- `ENCRYPTION_KEY`.
- `PAYSTACK_SECRET_KEY`.
- `PAYSTACK_WEBHOOK_SECRET`.
- `KORAPAY_SECRET_KEY`.
- `KORAPAY_WEBHOOK_SECRET`.
- Generated Prisma Client from `prisma generate`.
- Successful Prisma `$connect()` during Nest module initialization.

Readiness gates:

- Postgres responds to `SELECT 1`.
- `_prisma_migrations` exists, has at least one finished migration, and has no unfinished/unrolled-back migration unless `LIFENEST_PRISMA_READINESS_CHECK=false`.
- Redis responds through BullMQ queue client ping.
- BullMQ producer queues can return job counts.
- Worker and scheduler BullMQ workers and QueueEvents complete `waitUntilReady()`.
- Worker/scheduler domain Nest application context completes module initialization.

Request-time dependencies:

- LiveKit credentials: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_WS_URL`.
- Object storage credentials: `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY`, plus endpoint/bucket config as needed.
- Redis rate-limit backend operations, with memory fallback if Redis operations fail.

Durability dependencies that can degrade without failing boot:

- Operational outbox model/table availability.
- Durable hydration tables for wallet, payments, escrow/protected transactions, moderation, visit safety, consultations, pharmacy verification, and healthcare pilot operations.
- `distributedLease` model/table for scheduler ownership. Missing durable lease persistence causes scheduler claim failures, but the scheduler module call sites catch and log enqueue failures during module init.

## Required Env Variables

Required by strict runtime validation for API, worker, and scheduler:

- `NODE_ENV=staging` or `NODE_ENV=production`.
- `DATABASE_URL`.
- `REDIS_URL`.
- `BULLMQ_PREFIX`.
- `JWT_SECRET`.
- `ENCRYPTION_KEY`.
- `PAYSTACK_SECRET_KEY`.
- `PAYSTACK_WEBHOOK_SECRET`.
- `KORAPAY_SECRET_KEY`.
- `KORAPAY_WEBHOOK_SECRET`.

Required by Render process shape:

- API: `PORT`, `LIFENEST_QUEUE_RUNTIME_ROLE=api`, `LIFENEST_INSTANCE_ID`.
- Worker: `WORKER_HEALTH_PORT`, `PORT`, `LIFENEST_QUEUE_RUNTIME_ROLE=worker`, `LIFENEST_INSTANCE_ID`.
- Scheduler: `WORKER_HEALTH_PORT`, `PORT`, `LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler`, `LIFENEST_INSTANCE_ID`.

Recommended readiness/operations variables:

- `LIFENEST_RUNTIME_ENV_VALIDATION=strict` for explicitness, even though staging and production imply strict validation.
- `LIFENEST_PRISMA_READINESS_CHECK=true`.
- `LIFENEST_LOG_FORMAT=json`.
- `CORS_ORIGINS` or `ALLOWED_ORIGINS`.
- `JWT_EXPIRES_IN`.
- `REFRESH_TOKEN_EXPIRES_IN_DAYS`.
- `AUTH_RATE_LIMIT_BACKEND`.
- `LIFENEST_RATE_LIMIT_PREFIX`.

Queue and scheduler tuning variables with defaults:

- `BULLMQ_ATTEMPTS`.
- `BULLMQ_BACKOFF_DELAY_MS`.
- `BULLMQ_REMOVE_COMPLETE_AGE_SECONDS`.
- `BULLMQ_REMOVE_COMPLETE_COUNT`.
- `BULLMQ_REMOVE_FAIL_AGE_SECONDS`.
- `BULLMQ_REMOVE_FAIL_COUNT`.
- `BULLMQ_DEAD_LETTER_RETENTION_DAYS`.
- `REPLAY_PROCESSING_CONCURRENCY`.
- `MEDIA_TRANSCODING_CONCURRENCY`.
- `PUSH_NOTIFICATIONS_CONCURRENCY`.
- `MODERATION_EVENTS_CONCURRENCY`.
- `PROTECTED_TRANSACTION_TIMEOUTS_CONCURRENCY`.
- `VISIT_SAFETY_NO_CHECKOUT_CONCURRENCY`.
- `HEALTHCARE_MARKETPLACE_OPS_CONCURRENCY`.
- `PROTECTED_TRANSACTION_TIMEOUTS_QUEUE_INTERVAL_MS`.
- `VISIT_SAFETY_NO_CHECKOUT_QUEUE_INTERVAL_MS`.
- `HEALTHCARE_MARKETPLACE_OPS_QUEUE_INTERVAL_MS`.
- `LIFENEST_LEASE_OWNER_ID` if a stable scheduler owner ID is preferred over `HOSTNAME`.

Outbox variables with defaults:

- `OPERATIONAL_OUTBOX_AUTORUN`.
- `OPERATIONAL_OUTBOX_DISPATCH_INTERVAL_MS`.
- `OPERATIONAL_OUTBOX_DISPATCH_LIMIT`.
- `OPERATIONAL_OUTBOX_RETRY_DELAY_MS`.
- `OPERATIONAL_OUTBOX_MAX_ATTEMPTS`.
- `OPERATIONAL_OUTBOX_STALE_PROCESSING_MS`.

Request-time media/storage variables:

- LiveKit: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_WS_URL`, `LIFENEST_RTC_TOKEN_TTL_SECONDS`.
- Object storage: `OBJECT_STORAGE_PROVIDER`, `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_REGION`, `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY`, `OBJECT_STORAGE_PRIVATE_BUCKET`, `OBJECT_STORAGE_PUBLIC_BUCKET`, `OBJECT_STORAGE_PRIVATE_PREFIX`, `OBJECT_STORAGE_SIGNED_URL_TTL_SECONDS`, `OBJECT_STORAGE_MAX_SIGNED_URL_TTL_SECONDS`.

## First Failure Points

1. Missing payment secrets in the Render blueprint.
   - `render.yaml` shared staging env vars generate `JWT_SECRET` and `ENCRYPTION_KEY`, and wire `DATABASE_URL` and `REDIS_URL`.
   - It does not define `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `KORAPAY_SECRET_KEY`, or `KORAPAY_WEBHOOK_SECRET`.
   - Because `NODE_ENV=staging`, `validateRuntimeEnvironment()` is strict and requires those four payment secrets.
   - Expected first boot result as written: API, worker, and scheduler fail before Nest bootstrap with `runtime.env.invalid`.

2. `.env.render.example` conflicts with strict runtime behavior.
   - `.env.render.example` labels payment provider secrets optional and empty.
   - Runtime validation treats them as critical in staging and production.
   - This is a documentation/config mismatch likely to cause first Render boot failure.

3. Invalid or missing `DATABASE_URL` / `REDIS_URL`.
   - Strict runtime validation fails on missing values, malformed URLs, or unsupported protocols.
   - In production only, placeholder and localhost database/Redis targets are also rejected.

4. Prisma Client generation failure.
   - Build should fail during `npm run prisma:generate`.
   - If this is bypassed, the runtime fallback proxy can let the process start but `/api/ready` and first model access fail.

5. Prisma database connection failure during API Nest bootstrap.
   - `PrismaService.onModuleInit()` calls `$connect()`.
   - API bootstrap catches this and exits with `api.startup_failed`.
   - Worker/scheduler domain context readiness fails and `/readyz` stays 503 if the readiness server has already started.

6. Prisma migration table or failed migrations.
   - `render:predeploy:prisma` should block failed migration deployment.
   - `/api/ready` still checks `_prisma_migrations`; missing table, no applied migrations, or unfinished migrations return 503.

7. Redis outage at startup.
   - API can pass Nest boot because Redis is not eagerly connected by the API module path.
   - `/api/ready` returns 503 because Redis and BullMQ checks fail.
   - Worker/scheduler `waitUntilReady()` fails; `/healthz` can remain alive while `/readyz` reports `not_ready`.

8. Missing `JWT_SECRET`.
   - Strict validation catches this before Nest starts.
   - `AuthModule` and `JwtStrategy` also throw if the validator were bypassed.

9. Missing durable lease persistence.
   - `DistributedLeaseService` requires Prisma `distributedLease` persistence outside test/local fallback.
   - Scheduler module init call sites catch and log initial enqueue failures, so this may not stop boot.
   - Operationally, scheduled sweeps will not be trustworthy until the lease model/table is present and migrated.

10. LiveKit env mismatch.
    - Code expects `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_WS_URL`.
    - `.env.render.example` and `.env.production.example` list the LiveKit variables expected by the runtime.
    - This does not fail boot, but the first room media token request fails with service unavailable.

11. Outbox autorun failure after boot.
    - Outbox interval starts by default.
    - Tick failures are logged and swallowed, so startup can look successful while event dispatch is degraded.

12. Circular module imports.
    - Static scans found no explicit startup error path for circular Nest imports and no existing import-cycle guard in package scripts.
    - This audit did not introduce a new dependency-cycle tool. A full TypeScript/Nest build remains the authoritative cycle smoke check.

13. Sync filesystem startup dependency.
    - Runtime API boot path does not depend on synchronous filesystem reads.
    - The only API-side sync filesystem check found is in `apps/api/src/runtime/prisma-runtime-check.ts`, a standalone runtime check script that uses `existsSync` for the Prisma schema path. It is not invoked by the current Render start commands.

## Startup Risks

- BLOCKER: The current Render staging blueprint is not first-boot safe as written because strict runtime validation requires payment provider secrets that are not present in `render.yaml`.
- BLOCKER: Render pre-deploy migration can pass before strict runtime validation runs, so the failed deployment may be discovered only at service start rather than before migration work.
- HIGH: Worker and scheduler private services expose `/readyz`, but `render.yaml` does not declare an HTTP health check path for those private services. They can remain process-alive but operationally not ready after Redis/DB failures.
- HIGH: `/api/health` is shallow and must not be used for Render readiness or external uptime checks that imply production traffic safety.
- HIGH: Hydration failures for important durable domains are intentionally swallowed in several services. This prevents startup collapse, but `/api/ready` does not prove wallet/payment/moderation/consultation hydration completed.
- HIGH: Missing `distributedLease` persistence does not necessarily fail boot, but scheduler ownership and duplicate suppression degrade.
- MEDIUM: LiveKit request-time config uses `LIVEKIT_*`; Render/prod examples now expose matching manual secret slots.
- MEDIUM: Object storage starts with an unconfigured stub provider if credentials are absent. This does not fail boot but can make upload/media paths unavailable after readiness.
- MEDIUM: `OPERATIONAL_OUTBOX_AUTORUN` defaults to enabled, and dispatch failures are logged asynchronously. Readiness does not include outbox backlog or dispatcher health.
- MEDIUM: Redis outage after API listen is handled by readiness degradation, but any external system using only liveness could route traffic into a degraded API.
- LOW: API CORS defaults to an empty allowed-origin list if `CORS_ORIGINS`/`ALLOWED_ORIGINS` is unset. This is not a boot failure but can look like frontend outage after successful Render boot.
- LOW: `render.yaml` defines a staging environment only. A production Render blueprint is not present in this repository snapshot.

## Health Check Recommendations

- Keep Render web service `healthCheckPath` set to `/api/ready`.
- Do not use `/api/health` for traffic readiness. It only confirms the process can answer a shallow liveness request.
- Keep `LIFENEST_PRISMA_READINESS_CHECK=true` for Render first boot and production. Disable it only for a time-boxed emergency with an explicit incident note.
- Configure private worker and scheduler monitoring to call `http://<service>:10000/readyz` where Render networking allows it.
- Treat worker/scheduler `/healthz` as liveness only; it must not be used to confirm queue processing readiness.
- Alert on these startup/runtime events:
  - `runtime.env.invalid`
  - `api.startup_failed`
  - `api.ready` missing after deployment
  - `/api/ready` 503
  - `worker.not_ready`
  - `worker.error`
  - `readiness.server.started` missing from worker/scheduler logs
  - `scheduler.lease_contention` sustained above normal
  - scheduler lease claim failures
  - `operational_outbox_dispatch_tick_failed`
- Add a deployment checklist item to verify the four payment secrets in Render before first boot, even for staging drills, unless runtime validation is intentionally relaxed in code by a separate approved thread.
- Keep a deployment checklist item to verify LiveKit uses real `LIVEKIT_*` values before media-token testing.
- For first Render startup, wait for both:
  - API `/api/ready` returns 200.
  - Worker and scheduler `/readyz` return 200.
- Preserve fail-closed behavior for the API web service. A dependency outage should keep `/api/ready` at 503 rather than allowing Render to route traffic.

## Render Readiness Assessment

Overall assessment: FAIL for first Render boot as currently configured.

The codebase has several strong startup safeguards: strict runtime environment validation, Prisma generation in the build script, migration deployment before start, API readiness checks for Postgres/Redis/BullMQ/migrations, worker `/readyz`, deterministic queue job IDs, and durable scheduler leases.

However, the Render blueprint does not currently provide all env vars required by strict validation. With `NODE_ENV=staging`, the first expected failure is `runtime.env.invalid` for missing `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `KORAPAY_SECRET_KEY`, and `KORAPAY_WEBHOOK_SECRET`. Because validation runs before Nest bootstrap, the API will not listen, and worker/scheduler processes will not reach their readiness server if the same shared env group is used unchanged.

Component readiness grades:

- API web boot: FAIL until strict payment secrets are present in Render.
- API dependency readiness: CONDITIONAL PASS once env secrets, Postgres, migrations, Redis, and BullMQ are healthy.
- Prisma/migration path: PASS for build/pre-deploy structure; CONDITIONAL on migration success and generated client availability.
- Redis/BullMQ startup behavior: CONDITIONAL PASS for fail-closed readiness; WARN because API boot itself does not eagerly connect Redis.
- Worker boot: FAIL until strict payment secrets are present; CONDITIONAL PASS after env is fixed and `/readyz` is monitored.
- Scheduler boot: FAIL until strict payment secrets are present; CONDITIONAL PASS after env is fixed, Redis is ready, and `distributedLease` persistence is migrated.
- Operational outbox startup: CONDITIONAL PASS; dispatch failures do not fail boot and require separate operational monitoring.
- Websocket startup: PASS for boot; request/socket-time auth and database failures remain runtime concerns.
- LiveKit startup: WARN; not boot-blocking, and media-token requests still require real `LIVEKIT_*` values at request time.
- Object storage startup: WARN; not boot-blocking, but unconfigured credentials leave media upload/signing paths degraded.

Production readiness conclusion:

LifeNest should not be treated as Render production-ready from this repository snapshot without first reconciling Render env configuration with strict runtime validation and adding/confirming health monitoring for private worker and scheduler services. Once those blockers are addressed, the existing boot design is mostly fail-closed: the API readiness endpoint should prevent traffic during Postgres, migration, Redis, or BullMQ turbulence, while worker/scheduler `/readyz` exposes queue-processing readiness separately from process liveness.
