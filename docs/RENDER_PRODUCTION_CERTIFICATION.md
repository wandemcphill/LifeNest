# Render Production Certification

Thread: W - Render Production Certification  
Repository: `C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged`  
Audit date: 2026-06-04  
Scope: static re-audit of `render.yaml`, Render boot scripts, runtime environment validation, readiness endpoints, Prisma migration flow, and provider wiring for API, Admin, Worker, Scheduler, Redis, Postgres, LiveKit, storage, Paystack, and Korapay. No deployment was performed and no infrastructure file was modified.

## Executive Verdict

Production verdict: **NO-GO**.

The current Render blueprint is substantially stronger than a source-only deployment plan: it defines managed Redis, managed Postgres, two API instances, two worker instances, one scheduler instance, Prisma migration predeploy commands, strict runtime environment validation, and API readiness gated on Postgres, Prisma migrations, Redis, and BullMQ.

It is not production certified because the blueprint is still a **staging** topology, does not deploy the Admin app, does not include complete object-storage secret wiring, leaves LiveKit provider success dependent on manually supplied secrets and untested real media joins, and cannot prove Paystack/Korapay live operation until real provider secrets and provider smoke tests are supplied. Worker and scheduler readiness endpoints exist in code, but the Render private-service definitions do not expose a Render-level health check equivalent.

## Verified Render Topology

| Component | Render Definition | Status | Certification Notes |
| --- | --- | --- | --- |
| API | `lifenest-staging-api`, `type: web`, `numInstances: 2` | Partially production-shaped | Has build, predeploy, start command, `/api/ready` health check, DB/Redis env injection, and strict runtime env. Still named and configured as staging. |
| Admin | Not present in `render.yaml` | Missing | `apps/admin` exists as a Next app with `dev` and `build`, but no Render service and no production start command are defined. |
| Worker | `lifenest-staging-worker`, `type: pserv`, `numInstances: 2` | Partially production-shaped | Uses the API build and worker entrypoint with `LIFENEST_QUEUE_RUNTIME_ROLE=worker`. Code exposes `/healthz` and `/readyz` on `WORKER_HEALTH_PORT=10000`; Render service has no explicit health check path. |
| Scheduler | `lifenest-staging-scheduler`, `type: pserv`, `numInstances: 1` | Partially production-shaped | Uses the same worker entrypoint with `LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler`. Singleton count is correct for scheduler intent, but lease ownership and readiness must be operationally monitored outside Render health checks. |
| Redis | `lifenest-staging-redis`, `type: keyvalue`, starter plan, `noeviction` | Staging-ready | Internal dependency is wired into API, worker, and scheduler as `REDIS_URL`. Starter plan is not a production capacity certification. |
| Postgres | `lifenest-staging-postgres`, Postgres 16, `basic-256mb` | Staging-ready | Internal dependency is wired into API, worker, and scheduler as `DATABASE_URL`. `basic-256mb` is not a production capacity certification. |
| Prisma migration | `npm run render:predeploy:prisma` on API, worker, scheduler | Partially safe | `prisma validate` and `prisma migrate deploy` are declared. `migrate deploy` is idempotent, but running predeploy on every service can create duplicate migration attempts or contention. A single migration runner is safer for production. |
| LiveKit | `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_WS_URL` slots | Provider-gated | Runtime token service signs LiveKit tokens and fails closed if values are absent. Render provides manual secret slots, but real room joins, reconnect, and provider operation are not certified by the blueprint alone. |
| Storage providers | `OBJECT_STORAGE_PROVIDER=cloudflare_r2` plus TTL/policy env only | Blocked for production uploads | R2/S3 provider code exists, but Render omits `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY`, and explicit bucket values. Signed URL creation fails closed when R2 config is incomplete. |
| Paystack | Secret and webhook secret slots | Provider-gated | Provider-backed initialization, verify, refund, and webhook signature code exist. Render startup fails in strict mode if required Paystack secrets are absent. Live provider smoke tests remain required. |
| Korapay | Secret and webhook secret slots | Provider-gated | Provider-backed initialization, verify, refund, and webhook signature code exist. Render startup fails in strict mode if required Korapay secrets are absent. Live provider smoke tests remain required. |

## Boot Sequence

1. Render provisions the `lifenest` project under a single `staging` environment with network isolation and protected permissions.
2. Render creates the shared env group `lifenest-staging-shared`.
3. Render provisions Redis as `lifenest-staging-redis`.
4. Render provisions Postgres as `lifenest-staging-postgres`.
5. API, worker, and scheduler each run `npm run render:build:api`.
6. The build command installs API workspace dependencies, runs Prisma generate, and compiles the API TypeScript project.
7. API, worker, and scheduler each run `npm run render:predeploy:prisma`.
8. The predeploy command runs Prisma schema validation and `prisma migrate deploy`.
9. API starts with `npm run render:start:api`, which runs `node dist/main.js`.
10. API bootstrap sets the queue runtime role to `api`, validates strict runtime env, configures `/api`, starts Nest, and exposes `/api/health`, `/api/ready`, and `/api/readiness`.
11. Worker starts with `npm run render:start:worker`, which runs `node dist/modules/redis/worker-entrypoint.js`.
12. Worker bootstrap validates strict runtime env, initializes BullMQ worker processing for configured queue names, creates the Nest application context, and exposes `/healthz` and `/readyz`.
13. Scheduler starts with the same worker entrypoint, but with `LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler`.
14. Scheduler can both process worker queues and run scheduler ownership logic through the app context.
15. Render health gating is explicit only for the API via `/api/ready`.

## Dependency Graph

```mermaid
flowchart TD
  Render["Render staging environment"] --> Env["lifenest-staging-shared env group"]
  Render --> Pg["Render Postgres 16"]
  Render --> Redis["Render Key Value Redis"]
  Env --> Api["API web service x2"]
  Env --> Worker["Worker private service x2"]
  Env --> Scheduler["Scheduler private service x1"]
  Pg --> Api
  Pg --> Worker
  Pg --> Scheduler
  Redis --> Api
  Redis --> Worker
  Redis --> Scheduler
  Api --> Prisma["Prisma Client and migrations"]
  Worker --> BullMQ["BullMQ workers"]
  Scheduler --> BullMQ
  Api --> Paystack["Paystack provider"]
  Api --> Korapay["Korapay provider"]
  Api --> LiveKit["LiveKit token service"]
  Api --> Storage["R2/S3/local storage provider"]
  Admin["Admin Next app"] -. missing from render.yaml .-> Api
```

## Secret Inventory

| Secret or Config | Render State | Boot Critical | Production Certification Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Injected from Render Postgres | Yes | Strict runtime validation rejects missing, malformed, and localhost values in staging/production. |
| `REDIS_URL` | Injected from Render Key Value | Yes | Strict runtime validation rejects missing, malformed, and localhost values in staging/production. |
| `BULLMQ_PREFIX` | `lifenest-render-staging` | Yes | Present. Production should use an environment-specific prefix, not the staging label. |
| `JWT_SECRET` | `generateValue: true` | Yes | Present. Generated Render secret is acceptable if kept stable across deploys. |
| `ENCRYPTION_KEY` | `generateValue: true` | Yes | Present. Generated value must be stable and rotation-managed for production. |
| `ENCRYPTION_KEY_ID` | `render-staging-v1` | No | Present but explicitly staging-named. |
| `PAYSTACK_SECRET_KEY` | `sync: false` | Yes in strict runtime | Required before API/worker/scheduler can boot in staging/production. |
| `PAYSTACK_WEBHOOK_SECRET` | `sync: false` | Yes in strict runtime | Required before boot; also required for webhook authenticity. |
| `PAYSTACK_PUBLIC_KEY` | `sync: false` | No | Needed for client-facing Paystack flows if the frontend uses it. |
| `KORAPAY_SECRET_KEY` | `sync: false` | Yes in strict runtime | Required before API/worker/scheduler can boot in staging/production. |
| `KORAPAY_WEBHOOK_SECRET` | `sync: false` | Yes in strict runtime | Required before boot; also required for webhook authenticity. |
| `KORAPAY_PUBLIC_KEY` | `sync: false` | No | Needed for client-facing Korapay flows if the frontend uses it. |
| `LIVEKIT_API_KEY` | `sync: false` | No | Required for successful media-token requests, but not checked at process boot. |
| `LIVEKIT_API_SECRET` | `sync: false` | No | Required for successful media-token requests, but not checked at process boot. |
| `LIVEKIT_WS_URL` | `sync: false` | No | Required for successful media-token responses, but not checked at process boot. |
| `OBJECT_STORAGE_PROVIDER` | `cloudflare_r2` | No | Present. Selects R2-compatible provider. |
| `OBJECT_STORAGE_ENDPOINT` | Missing from `render.yaml` | No | Required for R2 signed URLs. Current Render config leaves R2 signing unavailable. |
| `OBJECT_STORAGE_ACCESS_KEY_ID` | Missing from `render.yaml` | No | Required for R2/S3 signed URLs. |
| `OBJECT_STORAGE_SECRET_ACCESS_KEY` | Missing from `render.yaml` | No | Required for R2/S3 signed URLs. |
| `OBJECT_STORAGE_PRIVATE_BUCKET` | Missing from `render.yaml` | No | Code has a default, but production should not rely on implicit buckets. |
| `OBJECT_STORAGE_PUBLIC_BUCKET` | Missing from `render.yaml` | No | Code has a default, but production should not rely on implicit buckets. |
| `CORS_ORIGINS` / `ALLOWED_ORIGINS` | API URL only | No | Present but likely incomplete for Admin/mobile web production origins. |

## Health Check Inventory

| Surface | Endpoint | Render Health Check | Behavior |
| --- | --- | --- | --- |
| API liveness | `/api/health` | No | Always returns a lightweight healthy response when process is alive. Does not check dependencies. |
| API readiness | `/api/ready` | Yes | Checks Postgres, Prisma migrations, Redis, and BullMQ producers. Returns 503 when a dependency is unavailable. |
| API readiness alias | `/api/readiness` | No | Calls the same readiness path as `/api/ready`. |
| Worker liveness | `/healthz` | No explicit Render health check | Returns process liveness plus queue/runtime role metadata. |
| Worker readiness | `/readyz` | No explicit Render health check | Returns 200 only when worker runtime is ready; returns 503 with readiness error otherwise. |
| Scheduler liveness | `/healthz` | No explicit Render health check | Same entrypoint as worker. |
| Scheduler readiness | `/readyz` | No explicit Render health check | Same readiness server as worker, with scheduler runtime role metadata. |
| Admin | None | None | No Render admin service exists. |
| Redis | Managed provider | Provider-level only | No app-level direct health endpoint except API readiness and worker/scheduler readiness. |
| Postgres | Managed provider | Provider-level only | No app-level direct health endpoint except API readiness and worker/scheduler readiness. |

## Readiness Endpoint Inventory

### API `/api/ready`

Dependency checks:

- `postgres`: executes `SELECT 1`.
- `prismaMigrations`: verifies no unfinished migrations and at least one applied migration unless `LIFENEST_PRISMA_READINESS_CHECK=false`.
- `redis`: calls queue registry Redis check.
- `bullmq`: checks BullMQ producer readiness.
- `runtime`: returns queue runtime role metadata.

Production interpretation: this is a solid fail-closed readiness endpoint for API traffic. It protects against missing DB, failed migrations, missing Redis, and BullMQ producer failure.

### Worker and Scheduler `/readyz`

Dependency checks:

- Uses the worker runtime readiness state.
- Reports queue list, runtime roles, `canProcess`, `canSchedule`, and readiness error.
- Returns 503 when worker runtime is not ready.

Production interpretation: the code has the right endpoint shape, but Render private-service configuration does not declare a health check path. Operations must explicitly scrape or monitor these private endpoints, or add Render-supported health gating if available for the service type.

## Provider Readiness

### LiveKit

LiveKit is the only runtime media provider found in active API/Admin/contracts surfaces. A targeted runtime scan for `Agora`, `AGORA_`, `agora`, `/agora/token`, and `provider: 'agora'` under `render.yaml`, `apps/api/src`, `apps/admin`, and `packages/contracts/src` returned no matches.

The token service reads `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_WS_URL` at request time. Missing values return `ServiceUnavailableException` and do not fail process boot.

Production status: **provider-gated, not fully certified**. The migration from Agora-era runtime dependency appears complete for active runtime code, but real LiveKit room joins, reconnect behavior, and provider operational flows are not proven by Render configuration alone.

### Storage Providers

`OBJECT_STORAGE_PROVIDER=cloudflare_r2` selects the R2-compatible provider. The provider implementation signs R2/S3 URLs with SigV4 and fails closed if endpoint or credentials are missing. Render currently provides only the provider name and policy TTL/prefix values.

Production status: **blocked for real uploads and attachments**. Render must supply endpoint, access key, secret key, and explicit buckets before signed upload/download URLs can work. Until then, upload intent paths can fail with storage service unavailable.

### Paystack

The Paystack provider supports live transaction initialization, transaction verification, refunds, and webhook signature verification. The controller path for `POST /api/payments/intents` calls the provider-backed initialization method.

Production status: **provider-gated**. Render includes manual secret slots, and strict runtime validation requires Paystack secret and webhook secret before boot. Real Paystack operation still requires live or approved sandbox credentials, webhook URL registration, and provider smoke tests.

### Korapay

The Korapay provider supports live transaction initialization, transaction verification, refunds, and webhook signature verification. The controller path for `POST /api/payments/intents` can select Korapay through the provider-backed initialization method.

Production status: **provider-gated**. Render includes manual secret slots, and strict runtime validation requires Korapay secret and webhook secret before boot. Real Korapay operation still requires live or approved sandbox credentials, webhook URL registration, and provider smoke tests.

## Failure Propagation Analysis

| Failure | Expected Propagation | Production Risk |
| --- | --- | --- |
| Missing `DATABASE_URL` | Strict runtime validation fails API/worker/scheduler startup. | Safe fail-closed. |
| Missing `REDIS_URL` | Strict runtime validation fails API/worker/scheduler startup. | Safe fail-closed. |
| Missing payment secrets | Strict runtime validation fails API/worker/scheduler startup. | Safe fail-closed, but all runtime services depend on secrets even if a role does not directly initialize payments. |
| Missing LiveKit secrets | API/worker/scheduler still boot; media-token requests fail closed. | Safer than fake tokens, but readiness does not reveal media outage. |
| Missing R2/S3 storage credentials | API/worker/scheduler still boot; signed URL creation fails closed. | Readiness does not reveal storage outage; real upload/attachment launch is blocked. |
| Postgres unavailable | API `/api/ready` returns 503; worker/scheduler context or runtime readiness should fail. | Good dependency gating. |
| Redis unavailable | API `/api/ready` returns 503; worker/scheduler queue runtime should fail or become not ready. | Good dependency gating, but private-service readiness must be monitored. |
| Failed Prisma migration | API `/api/ready` returns 503 through migration check. | Good API gating. Multi-service predeploy may duplicate migration attempts. |
| BullMQ producer unavailable | API `/api/ready` returns 503. | Good API gating. |
| Worker queue runtime failure | Worker `/readyz` returns 503. | Endpoint exists, but Render pserv config does not declare a health check path. |
| Scheduler runtime failure | Scheduler `/readyz` returns 503. | Endpoint exists, but Render pserv config does not declare a health check path. |
| Admin app required | No Render service exists. | Production admin launch is blocked. |
| Redis memory pressure | Redis uses `noeviction`; writes can fail instead of evicting queue/lock state. | Safer than silent eviction, but starter capacity is not production certified. |
| Postgres capacity pressure | Basic 256 MB plan can saturate under production traffic. | Capacity and HA risk; not production certified. |

## Production Blockers

1. `render.yaml` defines only a `staging` environment and staging-named services.
2. Admin is absent from Render; there is no Admin web service, no production `next start` command, and no admin health check.
3. R2/S3 object storage cannot be production-certified because Render omits endpoint, access key, secret key, and explicit bucket env vars.
4. LiveKit has manual secret slots but is not boot-readiness checked and has no Render-level provider smoke test.
5. Paystack and Korapay have real provider code paths, but production certification still requires real credentials, registered webhooks, and payment smoke tests.
6. API, worker, and scheduler all run the Prisma predeploy command. Production should avoid concurrent multi-service migration runners.
7. Worker and scheduler readiness endpoints exist in code but are not declared as Render health checks in the private-service definitions.
8. Redis and Postgres plans are staging-class, not production capacity or resilience certified.
9. CORS origins are API-only and do not include an Admin production origin.
10. Storage, LiveKit, payment, worker, and scheduler failures are not all represented in the single Render API health check.

## Staging-Ready Strengths

1. API deploy shape is real enough for staging turbulence: two instances, managed Postgres, managed Redis, strict env validation, and `/api/ready`.
2. Worker deploy shape is real enough for queue runtime testing: two instances, Redis/Postgres wiring, strict env validation, and `/readyz`.
3. Scheduler has a singleton Render service with explicit scheduler runtime role.
4. Prisma generate, schema validation, and migration deploy are wired into Render boot.
5. Runtime env validation fails closed for critical DB, Redis, JWT, encryption, Paystack, and Korapay values in staging/production.
6. LiveKit no longer falls back to fake tokens; it fails closed when not configured.
7. Storage no longer silently pretends to provide R2/S3 signing; incomplete R2/S3 config fails closed on signed URL generation.

## Production Go/No-Go Verdict

**No-go for production.**

LifeNest is now close to a realistic **staging** Render runtime for API, workers, scheduler, Redis, Postgres, Prisma migrations, and turbulence exercises. It should not be treated as production-certified until the following minimum conditions are met:

1. A production Render environment exists with production-named services, plans, env groups, and origins.
2. Admin is added to the Render topology with a production start command and health/readiness coverage.
3. Object storage env is completed and signed upload/download flows are smoke-tested against the real provider.
4. Paystack and Korapay live or approved sandbox credentials are installed and transaction/webhook smoke tests pass.
5. LiveKit credentials are installed and end-to-end room join/reconnect smoke tests pass.
6. Prisma migration execution is owned by one predeploy path or migration job.
7. Worker and scheduler readiness are monitored operationally, not just exposed in process.
8. Redis and Postgres plans are upgraded or explicitly capacity-certified for the intended launch envelope.

Final certification statement: **I would trust this Render blueprint for controlled staging runtime validation. I would not trust it for production healthcare/payment launch yet.**

## Audit Commands Used

```powershell
Get-Content render.yaml
Get-Content package.json
Get-Content apps/admin/package.json
Get-Content apps/api/src/main.ts
Get-Content apps/api/src/modules/health/health.controller.ts
Get-Content apps/api/src/modules/redis/worker-entrypoint.ts
Get-Content apps/api/src/common/runtime/runtime-env.ts
Get-Content apps/api/src/modules/livekit/services/livekit-token.service.ts
Get-Content apps/api/src/modules/storage/storage.providers.ts
Get-Content apps/api/src/modules/storage/storage.service.ts
Get-Content apps/api/src/modules/payments/providers/paystack.provider.ts
Get-Content apps/api/src/modules/payments/providers/korapay.provider.ts
Get-Content apps/api/src/modules/payments/payments.controller.ts
rg -n "initializePaymentProviderBacked|initializeTransactionLive|PaystackProvider|KorapayProvider" apps/api/src/modules/payments
rg -n "Agora|AGORA_|agora|/agora/token|provider: 'agora'" render.yaml apps/api/src apps/admin packages/contracts/src -g "!*node_modules*"
rg -n "healthCheckPath|/api/ready|/readyz|/healthz|render:start|render:predeploy|apps/admin|lifenest-admin" render.yaml package.json apps/api/src apps/admin -g "!*node_modules*"
```
