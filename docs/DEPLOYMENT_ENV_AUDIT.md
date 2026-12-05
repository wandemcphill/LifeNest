# LifeNest Deployment Environment Audit

Date: 2026-06-04  
Revision: 2026-12-05. Payment inventory aligned to current `render.yaml` `sync: false` keys. Placeholder rejection notes aligned to strict runtime validation.  
Scope: repository-wide environment-variable and deployment readiness audit for a Render deployment tomorrow.

## Executive Summary

LifeNest has a usable Render topology skeleton: `render.yaml` provisions Postgres, Redis, 2 API instances, 2 worker instances, and 1 scheduler service with separated runtime roles. The deployment is not fully ready to run tomorrow without manual secret completion and a few explicit risk acceptances.

Hard blockers before a strict `staging` or `production` Render deploy:

1. `render.yaml` declares Paystack and Korapay keys with `sync: false`: `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `KORAPAY_SECRET_KEY`, `KORAPAY_PUBLIC_KEY`, and `KORAPAY_WEBHOOK_SECRET`. Blueprint sync does not fill those values. Because `NODE_ENV=staging` is strict, startup still fails until real non-placeholder values are entered in the Render dashboard. Placeholder secrets are rejected for staging, certification, and production, and whenever `LIFENEST_RUNTIME_ENV_VALIDATION=strict`.
2. Rooms media uses LiveKit runtime variables in `apps/api/src/modules/livekit/services/livekit-token.service.ts`: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_WS_URL`. The Render/env examples now expose those values for manual secret injection.
3. Object storage is policy/stub only. `apps/api/src/modules/storage/storage.service.ts` reads storage variables, but the adapter is `UnconfiguredObjectStorageProvider`; signed URL responses remain `provider_not_configured` with `url: undefined`.
4. Email and push notification providers are stubs. No SMTP, Firebase, FCM, SendGrid, SES, or Cloudinary runtime variables are currently consumed by production services.
5. `OPENSEARCH_NODE` appears in examples, Kubernetes, and checks, but no API runtime module currently consumes it as a service dependency. Treat it as stale/dead for the current Render deployment unless search is wired later.
6. Admin still has no Render service. `render.yaml` provisions Redis, the API web service, the worker, the scheduler, and Postgres only.

Render can deploy the topology after the missing payment secrets are added. It should not be represented as fully production-ready for rooms media, uploads, email, push, or search until those provider integrations are actually implemented and verified.

## Search Coverage

Repository-wide searches covered:

- `process.env`
- `process.env.`
- `env[`
- `$env:`
- `ConfigService`
- `configService.get`
- `dotenv`

Additional service searches covered:

- JWT
- LiveKit
- Redis
- Postgres
- SMTP
- Storage
- Kora/Korapay
- Firebase
- Push Notifications
- Cloudinary
- S3
- Scheduler
- Workers

Finding: runtime configuration is almost entirely direct `process.env` access. No NestJS `ConfigService` or meaningful runtime `dotenv` configuration path was found in the inspected runtime code.

## Render Topology Readiness

| Area | Evidence | Deployment Readiness |
| --- | --- | --- |
| Postgres | `render.yaml` provisions `lifenest-staging-postgres`; services receive `DATABASE_URL` from Render database connection string. | Ready, assuming Render database creation succeeds and Prisma migrations pass. |
| Redis | `render.yaml` provisions `lifenest-staging-redis`; services receive `REDIS_URL` from Render keyvalue connection string. | Ready for API/worker queue dependency. |
| API | `render.yaml` sets `numInstances: 2`, `LIFENEST_QUEUE_RUNTIME_ROLE=api`, `/api/ready` health check. | Topology-ready. Paystack and Korapay keys are `sync: false`; startup fails closed until dashboard values are entered. |
| Worker | `render.yaml` sets private service, `numInstances: 2`, `LIFENEST_QUEUE_RUNTIME_ROLE=worker`, `WORKER_HEALTH_PORT=10000`. | Topology-ready. Same `sync: false` payment slots; startup fails closed until dashboard values are entered. |
| Scheduler | `render.yaml` sets private service, `numInstances: 1`, `LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler`, `WORKER_HEALTH_PORT=10000`. | Topology-ready. Same `sync: false` payment slots; startup fails closed until dashboard values are entered. |
| Admin | No admin service in `render.yaml`. | Still no Render service. Do not treat admin console env as provisioned by this blueprint. |
| Prisma | `render:predeploy:prisma` validates schema and runs `prisma migrate deploy`. | Deploy-safe migration gate exists. |
| Runtime validation | `NODE_ENV=staging` makes runtime validation strict, including placeholder rejection. | Fail-closed. Dashboard payment values must be present and must not contain placeholder fragments. |
| Rooms media | Runtime reads `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_WS_URL`. | Blocked until LiveKit values are configured. |
| Storage | Object storage vars are read, but provider is stub-only. | Not production-ready for real uploads or signed URLs. |
| Email | `EmailService` returns local success object only. | Not production-ready for real email delivery. |
| Push | `PushService` and push worker return local success objects only. | Not production-ready for real push delivery. |
| Search | `OPENSEARCH_NODE` appears in infra/examples/checks, but no current runtime consumer was found. | Stale/dead deployment variable for now. |

## Required Secrets, URLs, And Credentials

| System | Required Values | Current Evidence | Missing Impact |
| --- | --- | --- | --- |
| JWT | `JWT_SECRET`, optional `JWT_EXPIRES_IN` | Auth module and JWT strategy require `JWT_SECRET`; Render generates it. | API startup fails for authenticated traffic if missing. |
| Encryption | `ENCRYPTION_KEY`, `ENCRYPTION_KEY_ID` | Privacy encryption service requires key material; Render generates `ENCRYPTION_KEY`. | Protected data encryption/decryption fails. |
| Postgres | `DATABASE_URL` | Render injects from Postgres. | Strict startup fails; Prisma and health readiness fail. |
| Redis/BullMQ | `REDIS_URL`, `BULLMQ_PREFIX` | Render injects Redis and shared prefix. | Strict startup fails; queues, rate limits, readiness, leases fail. |
| Paystack | `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`; optional `PAYSTACK_PUBLIC_KEY` | Runtime validation requires secret and webhook secret. `render.yaml` declares secret, public, and webhook keys with `sync: false`. | Strict startup fails until dashboard values are entered; payment webhooks cannot be verified from the blueprint alone. |
| Korapay | `KORAPAY_SECRET_KEY`, `KORAPAY_WEBHOOK_SECRET`; optional `KORAPAY_PUBLIC_KEY` | Runtime validation requires secret and webhook secret. `render.yaml` declares secret, public, and webhook keys with `sync: false`. | Strict startup fails until dashboard values are entered; payment webhooks cannot be verified from the blueprint alone. |
| LiveKit | `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_WS_URL` | Rooms media token service reads these directly. | Room media token requests fail with `Secure room media is not configured.` |
| Object storage | `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY`, buckets | Storage policy reads them, but provider remains stub-only. | Credentials alone do not enable uploads; signed URL remains unavailable. |
| SMTP/email | None consumed. | Email service is a stub. | No real transactional email delivery. |
| Firebase/push | None consumed. | Push service and worker are stubs. | No real push notification delivery. |
| Cloudinary | None consumed. | No runtime Cloudinary provider found. | Cloudinary is not part of current deployment. |
| S3/R2 | Object storage variables exist, but no real SDK adapter is wired. | Storage service declares `cloudflare_r2` and `s3_compatible` policy only. | Media upload/download cannot be production-certified. |
| Scheduler/workers | `LIFENEST_QUEUE_RUNTIME_ROLE`, `WORKER_HEALTH_PORT`, `LIFENEST_INSTANCE_ID` | Render sets role separation and health ports. | Wrong role can run schedulers in API or suppress scheduler execution. |

## Environment Variable Inventory

### Required Or Deployment-Critical

| Variable | Required | Default | Used In | Failure Mode If Missing | Category |
| --- | --- | --- | --- | --- | --- |
| `NODE_ENV` | Yes | `development` | Runtime validation, error logging, rooms durable storage gate | Missing value disables strict validation unless explicitly forced; Render sets `staging`. | REQUIRED |
| `DATABASE_URL` | Yes | Local examples only | Prisma, runtime validation, health readiness, turbulence scripts | Strict startup fails; API/worker cannot use Postgres. | REQUIRED |
| `REDIS_URL` | Yes | `redis://localhost:6379` in some non-strict helpers | Redis module, BullMQ, rate limiting, readiness, turbulence scripts | Strict startup fails; queues, readiness, leases, and rate limiting fail. | REQUIRED |
| `BULLMQ_PREFIX` | Yes | `lifenest` in worker/queue helpers | Queue registry, worker entrypoint, BullMQ topology | Strict startup fails; queue namespace collision risk if omitted outside strict path. | REQUIRED |
| `JWT_SECRET` | Yes | None | Auth module, JWT strategy, runtime validation | API startup/authenticated traffic fails. | REQUIRED |
| `JWT_EXPIRES_IN` | No | `15m` | Auth module | Access token lifetime falls back to 15 minutes. | OPTIONAL |
| `REFRESH_TOKEN_EXPIRES_IN_DAYS` | No | `90` | Auth service | Refresh token duration falls back to 90 days. | OPTIONAL |
| `ENCRYPTION_KEY` | Yes | None | Privacy encryption service, runtime validation | Strict startup fails; encrypted data paths fail. | REQUIRED |
| `ENCRYPTION_KEY_ID` | Yes for production governance | `local-v1` | Privacy encryption service | Encryption still works if key exists, but key lineage/rotation metadata is unsafe. | REQUIRED |
| `PAYSTACK_SECRET_KEY` | Yes | None | Runtime validation, Paystack webhook secret fallback | Strict startup fails; Paystack webhook verification cannot fall back. | REQUIRED |
| `PAYSTACK_WEBHOOK_SECRET` | Yes | Falls back to `PAYSTACK_SECRET_KEY` inside payment service only | Runtime validation, Paystack webhook verification | Strict startup fails; webhook verification unsafe/unavailable. | REQUIRED |
| `KORAPAY_SECRET_KEY` | Yes | None | Runtime validation, Korapay webhook secret fallback | Strict startup fails; Korapay webhook verification cannot fall back. | REQUIRED |
| `KORAPAY_WEBHOOK_SECRET` | Yes | Falls back to `KORAPAY_SECRET_KEY` or `KORA_SECRET_KEY` inside payment service only | Runtime validation, Korapay webhook verification | Strict startup fails; webhook verification unsafe/unavailable. | REQUIRED |
| `CORS_ORIGINS` | Yes for browser clients | Empty string | API bootstrap CORS allowlist | Browser clients may be blocked or CORS policy may be too loose/incorrect. | REQUIRED |
| `PORT` | Yes on Render web/private services | `3000` for API, `10000` in Render workers | API bootstrap, Render service binding | Render service may not bind to expected port. | REQUIRED |
| `WORKER_HEALTH_PORT` | Yes for workers/scheduler | `3001` | Worker `/healthz` and `/readyz` server | Render/private readiness probing and certification cannot reach workers. | REQUIRED |
| `LIFENEST_QUEUE_RUNTIME_ROLE` | Yes | API sets `api`; worker sets `worker,scheduler` if omitted | Queue role separation, worker entrypoint, scheduler ownership | Wrong service may run or skip schedulers/workers. | REQUIRED |
| `LIFENEST_INSTANCE_ID` | Yes for production observability | Falls back to `HOSTNAME` | Runtime logs, lease/debug lineage | Logs and lease ownership become harder to attribute. | REQUIRED |
| `LIVEKIT_API_KEY` | Yes if rooms media is enabled | None | Room RTC token service | Room media token request fails closed. | REQUIRED |
| `LIVEKIT_API_SECRET` | Yes if rooms media is enabled | None | Room RTC token service | Room media token request fails closed. | REQUIRED |
| `LIVEKIT_WS_URL` | Yes if rooms media is enabled | None | Room RTC token service | Room media token response cannot provide server URL. | REQUIRED |

### Optional Runtime Tunables

| Variable | Required | Default | Used In | Failure Mode If Missing | Category |
| --- | --- | --- | --- | --- | --- |
| `AUTH_RATE_LIMIT_BACKEND` | No | Redis backend unless set to `memory` | Security service | Redis-backed rate limiting remains default. | OPTIONAL |
| `AUTH_ARGON2_MEMORY_COST` | No | `19456` | Secret hashing | Default Argon2id memory cost used. | OPTIONAL |
| `AUTH_ARGON2_TIME_COST` | No | `2` | Secret hashing | Default Argon2id time cost used. | OPTIONAL |
| `AUTH_ARGON2_PARALLELISM` | No | `1` | Secret hashing | Default Argon2id parallelism used. | OPTIONAL |
| `AUTH_BCRYPT_FALLBACK_COST` | No | `12` | Secret hashing fallback | Default bcrypt fallback cost used. | OPTIONAL |
| `AUTH_RECOVERY_WINDOW_MS` | No | `600000` | Auth recovery flow | Default recovery window used. | OPTIONAL |
| `PIN_FRESHNESS_MS` | No | `300000` | Auth service, protected action guard | Default PIN freshness window used. | OPTIONAL |
| `LIFENEST_RATE_LIMIT_PREFIX` | No | `lifenest:rate` | Security rate limiter | Shared Redis prefix fallback used. | OPTIONAL |
| `LIFENEST_RUNTIME_ENV_VALIDATION` | No | Strict when `NODE_ENV` is `staging`, `production`, or `certification` | Runtime validation, rooms storage gate | If `NODE_ENV` is mis-set and this flag is not `strict`, placeholder rejection may not run. When strict is active, placeholder secrets are rejected for staging, certification, production, and any environment that sets the flag. | OPTIONAL |
| `LIFENEST_PRISMA_READINESS_CHECK` | No | Enabled | API `/api/ready` | Setting `false` skips Prisma readiness check; missing value keeps check enabled. | OPTIONAL |
| `LIFENEST_LOG_FORMAT` | No | JSON runtime logger remains used by runtime event helper | Deployment examples/docs | Missing value has no observed runtime failure. | OPTIONAL |
| `LIFENEST_LEASE_OWNER_ID` | No | `HOSTNAME` or generated owner | Distributed lease service | Lease owner identity falls back to host/generated id. | OPTIONAL |
| `HOSTNAME` | No | Generated fallback | Distributed lease and runtime logging | Ownership/log attribution falls back. | OPTIONAL |
| `LIFENEST_ROOMS_REQUIRE_DURABLE_STORAGE` | No | True automatically in staging/production/certification | Rooms durable storage gate | Missing value is safe in strict env; in development fallback storage remains allowed. | OPTIONAL |
| `LIFENEST_RTC_TOKEN_TTL_SECONDS` | No | `600`, capped at `900` | Room RTC token service | Default token TTL used. | OPTIONAL |
| `PAYSTACK_PUBLIC_KEY` | No | None | Env examples/provider configuration | Client-side Paystack initialization may need it, but API strict startup does not. | OPTIONAL |
| `KORAPAY_PUBLIC_KEY` | No | None | Env examples/provider configuration | Client-side Korapay initialization may need it, but API strict startup does not. | OPTIONAL |
| `PAYMENT_WEBHOOK_INBOX_LEASE_MS` | No | `300000` | Payment webhook inbox lease | Default webhook lease duration used. | OPTIONAL |
| `ESCROW_RELEASE_ATTEMPT_HYDRATE_LIMIT` | No | `1000` | Protected transactions hydration | Default hydration limit used. | OPTIONAL |
| `ESCROW_STALE_RELEASE_PENDING_MINUTES` | No | `30` | Protected transaction timeout handling | Default stale pending release window used. | OPTIONAL |
| `ESCROW_FEE_TIERS_JSON` | No | Built-in fee behavior | Protected transactions fee tiers | Default escrow fee tier behavior used. Invalid JSON can break fee parsing. | OPTIONAL |
| `OPERATIONAL_OUTBOX_AUTORUN` | No | Service default | Operational outbox service | Outbox autorun follows service default. | OPTIONAL |
| `BULLMQ_ATTEMPTS` | No | `3` | Queue contracts | Default retry attempts used. | OPTIONAL |
| `BULLMQ_BACKOFF_DELAY_MS` | No | `5000` | Queue contracts | Default retry backoff used. | OPTIONAL |
| `BULLMQ_DEAD_LETTER_RETENTION_DAYS` | No | `7` | Queue contracts | Default DLQ retention used. | OPTIONAL |
| `BULLMQ_REMOVE_COMPLETE_AGE_SECONDS` | No | `86400` | Queue contracts | Default completed job retention age used. | OPTIONAL |
| `BULLMQ_REMOVE_COMPLETE_COUNT` | No | `1000` | Queue contracts | Default completed job retention count used. | OPTIONAL |
| `BULLMQ_REMOVE_FAIL_AGE_SECONDS` | No | `604800` | Queue contracts | Default failed job retention age used. | OPTIONAL |
| `BULLMQ_REMOVE_FAIL_COUNT` | No | `5000` | Queue contracts | Default failed job retention count used. | OPTIONAL |
| `REPLAY_PROCESSING_CONCURRENCY` | No | `2` | Queue contracts | Default replay worker concurrency used. | OPTIONAL |
| `MEDIA_TRANSCODING_CONCURRENCY` | No | `2` | Queue contracts | Default media transcoding worker concurrency used. | OPTIONAL |
| `PUSH_NOTIFICATIONS_CONCURRENCY` | No | `5` | Queue contracts | Default push queue concurrency used; provider is still stubbed. | OPTIONAL |
| `MODERATION_EVENTS_CONCURRENCY` | No | `3` | Queue contracts | Default moderation event concurrency used. | OPTIONAL |
| `PROTECTED_TRANSACTION_TIMEOUTS_CONCURRENCY` | No | `1` | Queue contracts | Default protected transaction timeout concurrency used. | OPTIONAL |
| `PROTECTED_TRANSACTION_TIMEOUTS_QUEUE_INTERVAL_MS` | No | `60000` | Queue contracts | Default protected transaction scheduler interval used. | OPTIONAL |
| `VISIT_SAFETY_NO_CHECKOUT_CONCURRENCY` | No | `1` | Queue contracts | Default visit safety concurrency used. | OPTIONAL |
| `VISIT_SAFETY_NO_CHECKOUT_QUEUE_INTERVAL_MS` | No | `300000` | Queue contracts | Default visit safety interval used. | OPTIONAL |
| `HEALTHCARE_MARKETPLACE_OPS_CONCURRENCY` | No | `1` | Queue contracts | Default marketplace ops concurrency used. | OPTIONAL |
| `HEALTHCARE_MARKETPLACE_OPS_QUEUE_INTERVAL_MS` | No | `3600000` | Queue contracts | Default marketplace ops interval used. | OPTIONAL |
| `VISIT_SAFETY_MIN_DURATION_SECONDS` | No | `180` | Visit safety service | Default minimum visit duration used. | OPTIONAL |
| `VISIT_SAFETY_MAX_DURATION_SECONDS` | No | `21600` | Visit safety service | Default maximum visit duration used. | OPTIONAL |
| `VISIT_SAFETY_NO_CHECKOUT_GRACE_SECONDS` | No | `7200` | Visit safety service | Default no-checkout grace period used. | OPTIONAL |
| `VISIT_SAFETY_ABSOLUTE_NO_CHECKOUT_SECONDS` | No | `28800` | Visit safety service | Default absolute no-checkout window used. | OPTIONAL |
| `VISIT_SAFETY_HYDRATE_SESSION_LIMIT` | No | `1000` | Visit safety service | Default hydration session limit used. | OPTIONAL |
| `VISIT_SAFETY_HYDRATE_LOG_LIMIT` | No | `5000` | Visit safety service | Default hydration log limit used. | OPTIONAL |
| `MEDIA_ALLOWED_MIME_TYPES` | No | Hard-coded media MIME list in storage policy; Render sets same list | Render/env examples and storage policy documentation | Current storage service does not read this variable directly. | OPTIONAL |
| `MEDIA_MAX_UPLOAD_BYTES` | No | `2147483648` | Storage service | Default maximum upload size used. | OPTIONAL |
| `MEDIA_MAX_DURATION_SECONDS` | No | `7200` | Storage service | Default maximum duration used. | OPTIONAL |
| `OBJECT_STORAGE_PROVIDER` | No | `cloudflare_r2` | Storage service | Default provider label used; storage remains stubbed. | OPTIONAL |
| `OBJECT_STORAGE_ENDPOINT` | No | Undefined | Storage signed URL policy | Policy endpoint absent; storage still stubbed either way. | OPTIONAL |
| `OBJECT_STORAGE_REGION` | No | `auto` | Storage signed URL policy | Default region label used. | OPTIONAL |
| `OBJECT_STORAGE_ACCESS_KEY_ID` | No until real adapter exists | None | Storage signed URL policy | Signing status reports `missing_credentials`; storage still stubbed. | OPTIONAL |
| `OBJECT_STORAGE_SECRET_ACCESS_KEY` | No until real adapter exists | None | Storage signed URL policy | Signing status reports `missing_credentials`; storage still stubbed. | OPTIONAL |
| `OBJECT_STORAGE_PRIVATE_BUCKET` | No | `lifenest-private` | Storage service | Default private bucket label used. | OPTIONAL |
| `OBJECT_STORAGE_PUBLIC_BUCKET` | No | `lifenest-public` | Storage service | Default public bucket label used. | OPTIONAL |
| `OBJECT_STORAGE_PRIVATE_PREFIX` | No | `media/private` | Storage service | Default private object prefix used. | OPTIONAL |
| `OBJECT_STORAGE_SIGNED_URL_TTL_SECONDS` | No | `900` | Storage service | Default signed URL TTL used. | OPTIONAL |
| `OBJECT_STORAGE_MAX_SIGNED_URL_TTL_SECONDS` | No | `3600` | Storage service | Default max signed URL TTL used. | OPTIONAL |

### Admin Or Frontend Environment Variables

| Variable | Required | Default | Used In | Failure Mode If Missing | Category |
| --- | --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_LIFENEST_API_BASE_URL` | Required if admin frontend is deployed | Falls back to other public API vars or localhost in modules | Admin auth, moderation API, protected transaction monitor | Admin frontend points to fallback/local API and cannot operate against Render reliably. | OPTIONAL |
| `NEXT_PUBLIC_API_BASE_URL` | Required if admin frontend is deployed and primary var is absent | Fallback chain | Admin auth, moderation API, protected transaction monitor | Admin frontend may fall back to localhost. | OPTIONAL |
| `NEXT_PUBLIC_ADMIN_API_BASE_URL` | Required if moderation/admin API uses separate origin | Fallback chain | Admin moderation API | Moderation admin UI may call wrong API base. | OPTIONAL |

### Duplicate, Legacy, Or Stale Variables

| Variable | Required | Default | Used In | Failure Mode If Missing | Category |
| --- | --- | --- | --- | --- | --- |
| `ALLOWED_ORIGINS` | No if `CORS_ORIGINS` is set | Fallback only | API bootstrap CORS fallback | Missing value is safe when `CORS_ORIGINS` is set. | DUPLICATE |
| `QUEUE_RUNTIME_ROLE` | No | Fallback only | Queue contracts role parser | Missing value is safe when `LIFENEST_QUEUE_RUNTIME_ROLE` is set. | DUPLICATE |
| `QUEUE_ROLE` | No | Fallback only | Queue contracts role parser | Missing value is safe when `LIFENEST_QUEUE_RUNTIME_ROLE` is set. | DUPLICATE |
| `KORA_SECRET_KEY` | No | Fallback only | Korapay webhook secret fallback | Missing value is safe when `KORAPAY_WEBHOOK_SECRET` or `KORAPAY_SECRET_KEY` is set. | DUPLICATE |
| `OPENSEARCH_NODE` | No for current Render runtime | None | Env examples, Kubernetes, infra checks | No current API runtime effect found; search will not be wired merely by setting it. | DEAD |

### Development, Local Staging, And Certification Only

| Variable | Required | Default | Used In | Failure Mode If Missing | Category |
| --- | --- | --- | --- | --- | --- |
| `API_PORT` | No | Script defaults | Local scripts/Compose conventions | Local helper uses fallback or fails to target custom port. | DEVELOPMENT_ONLY |
| `POSTGRES_USER` | No | Compose examples | Local Docker Compose Postgres | Local container may use default/missing credentials. | DEVELOPMENT_ONLY |
| `POSTGRES_PASSWORD` | No | Compose examples | Local Docker Compose Postgres | Local container may fail or use default credentials. | DEVELOPMENT_ONLY |
| `POSTGRES_DB` | No | Compose examples | Local Docker Compose Postgres | Local database name may differ. | DEVELOPMENT_ONLY |
| `POSTGRES_PORT` | No | Compose examples | Local Docker Compose port mapping | Local mapped port differs. | DEVELOPMENT_ONLY |
| `REDIS_PORT` | No | Compose examples | Local Docker Compose Redis | Local mapped port differs. | DEVELOPMENT_ONLY |
| `NGINX_PORT` | No | Compose examples | Local staging/certification Nginx | Local gateway port differs. | DEVELOPMENT_ONLY |
| `OPENSEARCH_PORT` | No | Compose/perf helpers | Local OpenSearch helper | Local search helper port differs. | DEVELOPMENT_ONLY |
| `OPENSEARCH_PERF_PORT` | No | Compose/perf helpers | Local OpenSearch helper | Local performance helper port differs. | DEVELOPMENT_ONLY |
| `CERT_POSTGRES_PORT` | No | `55432` in certification example | Certification Compose | Certification Postgres mapped port differs. | DEVELOPMENT_ONLY |
| `CERT_REDIS_PORT` | No | `56379` in certification example | Certification Compose | Certification Redis mapped port differs. | DEVELOPMENT_ONLY |
| `CERT_NGINX_PORT` | No | Certification example | Certification Compose | Certification gateway port differs. | DEVELOPMENT_ONLY |
| `CERT_API_A_PORT` | No | Certification example | Certification Compose | Certification API A port differs. | DEVELOPMENT_ONLY |
| `CERT_API_B_PORT` | No | Certification example | Certification Compose | Certification API B port differs. | DEVELOPMENT_ONLY |
| `CERT_WORKER_A_PORT` | No | Certification example | Certification Compose | Certification worker A readiness port differs. | DEVELOPMENT_ONLY |
| `CERT_WORKER_B_PORT` | No | Certification example | Certification Compose | Certification worker B readiness port differs. | DEVELOPMENT_ONLY |
| `CERT_SCHEDULER_PORT` | No | Certification example | Certification Compose | Certification scheduler readiness port differs. | DEVELOPMENT_ONLY |
| `STAGING_POSTGRES_PORT` | No | Staging example | Local staging Compose | Local staging Postgres mapped port differs. | DEVELOPMENT_ONLY |
| `STAGING_REDIS_PORT` | No | Staging example | Local staging Compose | Local staging Redis mapped port differs. | DEVELOPMENT_ONLY |
| `STAGING_NGINX_PORT` | No | Staging example | Local staging Compose | Local staging gateway port differs. | DEVELOPMENT_ONLY |
| `STAGING_API_A_PORT` | No | Staging example | Local staging Compose | Local staging API A port differs. | DEVELOPMENT_ONLY |
| `STAGING_API_B_PORT` | No | Staging example | Local staging Compose | Local staging API B port differs. | DEVELOPMENT_ONLY |
| `STAGING_WORKER_A_PORT` | No | Staging example | Local staging Compose | Local staging worker A readiness port differs. | DEVELOPMENT_ONLY |
| `STAGING_WORKER_B_PORT` | No | Staging example | Local staging Compose | Local staging worker B readiness port differs. | DEVELOPMENT_ONLY |
| `STAGING_SCHEDULER_PORT` | No | Staging example | Local staging Compose | Local staging scheduler readiness port differs. | DEVELOPMENT_ONLY |
| `FLUTTER_BIN` | No | `flutter` | Mobile/check scripts | Scripts use `flutter` from PATH. | DEVELOPMENT_ONLY |
| `LIFENEST_DEPS_SKIP_FLUTTER_PROBE` | No | Probe enabled | Dependency health script | Flutter probe runs unless skipped. | DEVELOPMENT_ONLY |
| `LIFENEST_FLUTTER_TEST_REPORTER` | No | `expanded` | Mobile UI checks | Default Flutter test reporter used. | DEVELOPMENT_ONLY |
| `LIFENEST_MOBILE_PREVIEW_HOST` | No | `127.0.0.1` | Mobile web preview scripts | Local preview host defaults. | DEVELOPMENT_ONLY |
| `LIFENEST_MOBILE_PREVIEW_PORT` | No | `8094` | Mobile web preview scripts | Local preview port defaults. | DEVELOPMENT_ONLY |
| `LIFENEST_MOBILE_PREVIEW_URL` | No | `http://127.0.0.1:8094/` | Mobile web preview checker | Local preview URL defaults. | DEVELOPMENT_ONLY |
| `LIFENEST_MOBILE_PREVIEW_WIDTH` | No | Script default | Mobile web preview checker dynamic env lookup | Local screenshot width default used. | DEVELOPMENT_ONLY |
| `LIFENEST_MOBILE_PREVIEW_HEIGHT` | No | Script default | Mobile web preview checker dynamic env lookup | Local screenshot height default used. | DEVELOPMENT_ONLY |
| `LIFENEST_SCREENSHOT_SOURCE_DIR` | No | Script default | Claude screenshot sync script | Local screenshot source default used. | DEVELOPMENT_ONLY |
| `LIFENEST_CLAUDE_SCREENSHOT_DIR` | No | Script default | Claude screenshot sync script | Local screenshot destination default used. | DEVELOPMENT_ONLY |
| `NODE_PATH` | No | Node default resolution | API direct test and turbulence scripts | Local script module resolution may fail in unusual workspace layouts. | DEVELOPMENT_ONLY |
| `npm_execpath` | No | npm internal | Check scripts | Scripts fall back to `npm` command. | DEVELOPMENT_ONLY |
| `LIFENEST_ALLOW_LOCAL_LEASES` | No | False except tests | Distributed lease service | Local non-Redis lease fallback remains disabled. | DEVELOPMENT_ONLY |
| `LIFENEST_STAGING_PLATFORM` | No | `compose` | Staging certification script | Script assumes Compose. | DEVELOPMENT_ONLY |
| `LIFENEST_STAGING_COMPOSE_FILE` | No | `docker-compose.staging.yml` | Staging certification script | Script uses default staging Compose file. | DEVELOPMENT_ONLY |
| `LIFENEST_STAGING_API_URLS` | No | Local staging API URLs | Staging certification script | Script probes default local API URLs. | DEVELOPMENT_ONLY |
| `LIFENEST_STAGING_WORKER_READY_URLS` | No | Local staging worker URLs | Staging certification script | Script probes default local worker URLs. | DEVELOPMENT_ONLY |
| `LIFENEST_STAGING_SCHEDULER_READY_URLS` | No | Local staging scheduler URLs | Staging certification script | Script probes default local scheduler URLs. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_API_URL` | No | `http://127.0.0.1:3000` | Turbulence runner | Runner targets default local API. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_API_URLS` | No | Empty/list from flags | Turbulence runner | Multi-API drills may be blocked. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_WORKER_READY_URL` | No | `http://127.0.0.1:3001/readyz` | Turbulence runner | Runner probes default local worker. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_WORKER_READY_URLS` | No | Empty/list from flags | Turbulence runner | Multi-worker drills may be blocked. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_SCHEDULER_READY_URLS` | No | Empty/list from flags | Turbulence runner | Scheduler drills may be blocked. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_ARTIFACTS_DIR` | No | `artifacts/turbulence` | Turbulence runner | Artifacts write to default location. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_ORCHESTRATE_TOPOLOGY` | No | `false` | Turbulence runner | Runner assumes external topology unless flag is set. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_KEEP_TOPOLOGY` | No | `false` | Turbulence runner | Runner tears down disposable topology. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_MUTATE_INFRA` | No | `false` | Turbulence runner | Destructive turbulence drills are skipped/blocked. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_COMPOSE_FILE` | No | `docker-compose.certification.yml` | Turbulence runner | Default certification Compose file used. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_COMPOSE_ENV_FILE` | No | `.env.certification.example` | Turbulence runner | Default certification env file used. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_COMPOSE_PROJECT` | No | `lifenest-certification` | Turbulence runner | Default Compose project name used. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_COMPOSE_BUILD` | No | Build enabled | Turbulence runner | Compose build runs unless set to `false`. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_REDIS_RESTART_COMMAND` | No | None | Turbulence runner | Redis restart drills are blocked without Docker/control plane. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_REDIS_INTERRUPT_COMMAND` | No | None | Turbulence runner | Redis interruption drills are blocked without Docker/control plane. | DEVELOPMENT_ONLY |
| `LIFENEST_TURBULENCE_POSTGRES_RESTART_COMMAND` | No | None | Turbulence runner | Postgres restart drills are blocked without Docker/control plane. | DEVELOPMENT_ONLY |
| `G2_REDIS_URL` | No | None | G2 turbulence helper path | G2 helper cannot target custom Redis. | DEVELOPMENT_ONLY |
| `G2_QUEUE_NAME` | No | None | G2 turbulence helper path | G2 helper cannot target custom queue. | DEVELOPMENT_ONLY |
| `G2_PREFIX` | No | None | G2 turbulence helper path | G2 helper cannot target custom queue prefix. | DEVELOPMENT_ONLY |
| `G2_STARTED_KEY` | No | None | G2 turbulence helper path | G2 helper cannot detect custom started key. | DEVELOPMENT_ONLY |
| `G3_REDIS_SERVER` | No | None | `scripts/restart-g3-local-redis.ps1` | Local Redis restart helper requires a Redis server path. | DEVELOPMENT_ONLY |
| `G3_REDIS_PORT` | No | `6380` | `scripts/restart-g3-local-redis.ps1` | Local G3 Redis helper uses default port. | DEVELOPMENT_ONLY |
| `G3_REDIS_DATA_DIR` | No | `.tmp/g3-redis-data` | `scripts/restart-g3-local-redis.ps1` | Local G3 Redis helper uses default data dir. | DEVELOPMENT_ONLY |
| `G3_REDIS_PID_FILE` | No | Redis data dir pid file | `scripts/restart-g3-local-redis.ps1` | Local G3 Redis helper uses default pid file. | DEVELOPMENT_ONLY |

## Deployment Readiness Gaps

| Gap | Severity | Required Action |
| --- | --- | --- |
| Paystack and Korapay keys are declared with `sync: false` but have no committed values | Critical | Enter secret, public, and webhook values in the Render dashboard before first deploy. A blueprint slot is not a populated secret, and placeholder fragments fail strict startup. |
| Admin has no Render service | High | Keep Admin out of the first staging deploy, or add a service in a separate change. Current `render.yaml` still does not define one. |
| LiveKit variables require real secret values | High | Add real `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_WS_URL` values if rooms media is in tomorrow's scope. |
| Object storage provider is stub-only | High | Do not promise production uploads/signed URLs until a real R2/S3 adapter exists and is tested. |
| Email provider is stub-only | Medium | Add a real SMTP/transactional email provider before relying on signup/recovery email delivery. |
| Push provider is stub-only | Medium | Add Firebase/FCM/APNs provider before relying on real push notifications. |
| `OPENSEARCH_NODE` is stale/dead for current runtime | Medium | Either wire real search runtime or remove it from required deployment docs/checks. |
| Render private worker/scheduler health checks are not external web checks | Medium | Use internal probing/certification scripts for worker/scheduler readiness; API has public `/api/ready`. |

## Tomorrow Deployment Decision

Deployable to Render as a staging topology: yes, after the `sync: false` Paystack and Korapay dashboard values are entered and do not contain placeholder fragments. Admin remains outside this blueprint.

Ready for production healthcare/payment launch: no.

Safe staging boundary:

- API, worker, scheduler topology validation.
- Prisma migration validation.
- Redis/BullMQ readiness validation.
- Auth/session flows with generated JWT/encryption secrets.
- Payment/webhook code paths only after real Paystack/Korapay secrets are configured.

Unsafe launch boundary:

- Real clinical video rooms without LiveKit variables and end-to-end media readiness.
- Real media uploads or protected attachment workflows relying on signed URLs.
- Real email recovery or notification commitments.
- Real push notification commitments.
- Search/OpenSearch-backed discovery claims.
