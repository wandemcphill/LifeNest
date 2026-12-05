# Pre-Deployment Gate

Thread: AH - PRE_DEPLOYMENT_GATE  
Repository: `C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged`  
Date: 2026-06-05  
Scope: documentation-only consolidation of launch, payment, notification, realtime, Render, LiveKit, storage, and chaos readiness artifacts. No code or infrastructure files were changed.

## Final Verdict

**NOT READY FOR STAGING**

LifeNest is close to a credible first Render staging deployment for API, workers, scheduler, Redis, Postgres, Prisma migrations, payment provider paths, LiveKit token generation, and provider-backed storage. It is not ready to press the first Render deploy button yet because the current gate still has unresolved deployment prerequisites:

- Render is still a staging-shaped blueprint, but not fully deploy-ready for the full requested surface.
- Admin is not deployed in `render.yaml`.
- Required manual secrets are not proven present in Render.
- R2/S3 storage credentials and buckets are missing from `render.yaml`.
- API, worker, and scheduler all declare Prisma predeploy migration execution.
- Worker and scheduler readiness endpoints exist but are not Render-health-gated.
- Live payment, storage, LiveKit, and turbulence smoke tests cannot run until real staging accounts/secrets exist.

This verdict does not mean the codebase is weak. It means the first Render staging deployment still needs specific preflight work before it can be considered controlled, observable, and reversible.

## Inputs Consumed

| Requested Input | Artifact Consumed | Notes |
| --- | --- | --- |
| `FINAL_LAUNCH_READINESS_BOARD` | `docs/FINAL_LAUNCH_READINESS_BOARD.md` | Consolidated launch board; production/pilot remains NO GO. |
| `PAYMENT_CERTIFICATION_REPORT` | `docs/PAYMENT_CERTIFICATION_REPORT.md` | Source-level payment score 82/100; live-money staging smoke tests still required. |
| `IN_APP_NOTIFICATION_CERTIFICATION` | `docs/NOTIFICATION_PROVIDER_READINESS.md` and `docs/BACKGROUND_PROCESS_INVENTORY.md` | No exact filename found. These are the active notification readiness artifacts. |
| `REALTIME_CERTIFICATION` | `docs/realtime/WEBSOCKET_ARCHITECTURE.md`, `docs/LIVEKIT_CERTIFICATION.md`, and `docs/LIVEKIT_MIGRATION_COMPLETION_REPORT.md` | No exact filename found. WebSocket architecture is minimal; LiveKit migration report is the stronger realtime provider artifact. |
| `RENDER_PRODUCTION_CERTIFICATION` | `docs/RENDER_PRODUCTION_CERTIFICATION.md` | Render is staging-credible but production NO-GO. |
| `LIVEKIT_MIGRATION_COMPLETION_REPORT` | `docs/LIVEKIT_MIGRATION_COMPLETION_REPORT.md` | Legacy RTC cleanup score 92/100; real provider operation remains untested. |
| `STORAGE_IMPLEMENTATION_REPORT` | `docs/STORAGE_IMPLEMENTATION_REPORT.md` | Provider-backed storage implementation exists; real R2/S3 config and smoke tests still required. |
| `CHAOS_CERTIFICATION` | `docs/CHAOS_CERTIFICATION.md` | Source controls are partial; live drills are blocked until staging exists. |

## 1. Must Fix Before First Deploy

These items must be complete before the first Render staging deployment is attempted.

| Priority | Work Required | Why It Blocks First Deploy | Source |
| --- | --- | --- | --- |
| P0 | Enter all strict runtime secrets in Render: payment secrets, JWT/encryption values, DB/Redis bindings, and queue prefix. | API, worker, and scheduler strict runtime validation fails closed in `staging` if critical secrets are absent. | Render certification, launch board |
| P0 | Add missing object storage Render env values: `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY`, `OBJECT_STORAGE_PRIVATE_BUCKET`, and `OBJECT_STORAGE_PUBLIC_BUCKET`. | `OBJECT_STORAGE_PROVIDER=cloudflare_r2` is set, but R2 signing fails closed without endpoint and credentials. Storage smoke tests cannot run honestly. | Render certification, storage implementation report |
| P0 | Create or confirm provider sandbox accounts for Paystack, Korapay, LiveKit, and R2/S3 before deploy. | First staging deploy must be able to run provider smoke tests immediately after boot. | Payment, LiveKit, storage reports |
| P0 | Set an externally routable payment webhook base: `PAYMENT_WEBHOOK_BASE_URL`, `PUBLIC_API_BASE_URL`, or `API_PUBLIC_URL`. | Provider initialization and webhook dashboard configuration need a stable public URL. | Payment reports |
| P0 | Resolve Admin deployment scope. Add an Admin Render service with production start/health behavior, or explicitly remove Admin from the first staging deployment scope. | The requested Render certification includes Admin, but current `render.yaml` still has no admin service. It provisions Redis, API, worker, scheduler, and Postgres only. | Render certification |
| P0 | Assign Prisma migration ownership to one predeploy path or migration job. | API, worker, and scheduler all currently run `render:predeploy:prisma`; `migrate deploy` is idempotent, but concurrent multi-service migration attempts are not the clean first-deploy posture. | Render certification |
| P0 | Wire operational checks for worker `/readyz` and scheduler `/readyz`. | The endpoints exist, but Render private services do not declare health check paths. First staging deploy needs an operator-visible readiness check. | Render and chaos certification |
| P0 | Confirm `CORS_ORIGINS` and `ALLOWED_ORIGINS` include the intended staging Admin/mobile/web origins. | Current Render values only list the API origin. Admin/mobile browser flows can fail immediately after staging boot. | Render certification |
| P0 | Keep Email, SMS, and Push out of first staging acceptance, or explicitly mark them disabled/stub-only in the staging runbook. | Notification providers are not real, notification records are process-local, and push queue delivery is placeholder-only. | Notification readiness |
| P1 | Define the first staging deploy blast radius: API, worker, scheduler, Redis, Postgres, Prisma, payments sandbox, LiveKit, storage. | Prevents the first deploy from being mistaken for clinical/payment launch readiness. | Launch board |
| P1 | Prepare rollback and freeze runbooks for failed boot, failed migration, failed provider secrets, and failed `/api/ready`. | First Render deploy must be reversible without manual side effects. | Chaos certification |
| P1 | Confirm Render Postgres and Redis plans are acceptable for staging-only certification. | Current plans are staging-class and must not be interpreted as production capacity. | Render certification |

Minimum pre-deploy acceptance: all P0 rows above must be done. P1 rows should be ready before any stakeholder demo or provider smoke session.

## 2. Can Fix After Staging Deploy

These items can wait until after the first Render staging deployment because they require a running staging environment or do not block the initial controlled boot.

| Work Item | Required Timing | Notes |
| --- | --- | --- |
| Run Paystack and Korapay staging smoke tests. | Immediately after staging boot | Tests require the public staging URL, real/sandbox credentials, and webhook dashboard configuration. |
| Run LiveKit real-client join/reconnect smoke tests. | Immediately after staging boot | Token signing is source-certified; real transport is not. |
| Run R2/S3 upload/download smoke tests. | Immediately after staging boot | Storage implementation exists; real provider behavior must be verified. |
| Run G5-C/live turbulence certification. | After staging boot and before production/pilot | Chaos certification is source-only/partial until live drills run. |
| Add active worker post-start Redis/BullMQ readiness probing. | After first staging deploy, before production | Current worker readiness is strong at startup but less active after Redis degradation. |
| Add stronger hydration failure surfacing for stale caches. | After staging deploy, before production | Several service hydrations swallow errors; API readiness may not expose all stale-cache conditions. |
| Complete notification durability and provider delivery. | After staging deploy, before production if notifications are in launch scope | In-app notification records are process-local and external providers are stubs. |
| Complete media scanner/transcoding workers and provider `HEAD` verification. | After staging deploy, before production media launch | StorageAsset metadata exists; scanner/transcode/provider object verification is incomplete. |
| Add external telemetry/metrics/log shipping and dashboards. | After staging deploy, before production | Internal observability exists; external APM/metrics backend is not confirmed. |
| Decide OpenSearch launch scope. | After staging deploy, before production discovery claims | OpenSearch remains absent; in-process search is not production-scale. |
| Validate WebSocket gateway parity under horizontal scale. | After staging deploy, before production realtime claims | Realtime architecture doc is minimal; Redis adapter/sticky session behavior is not certified. |

## 3. Can Fix After Production Launch

Only non-critical, non-launch-scope improvements can wait until after production launch. None of the payment, clinical continuity, provider credential, storage, realtime, notification reliability, or chaos-certification blockers may wait if those flows are part of production.

| Work Item | Safe To Defer Only If |
| --- | --- |
| Optional OpenSearch rollout | Production launch does not claim horizontally scalable search/discovery. |
| Advanced CDN/egress optimization | Signed provider download URLs are acceptable for the launch envelope. |
| LiveKit recording/Egress integration | Production launch does not include recording/egress commitments. |
| Platform file-picker polish in shell screens | Storage flows are exercised through controlled QA paths or the affected UI surfaces are out of launch scope. |
| Alternative payment provider expansion | Paystack/Korapay launch coverage is sufficient and smoke-tested. |
| Advanced analytics and growth telemetry | Core operational alerting, audit, payments, queues, and clinical incident visibility are already in place. |
| Noncritical Admin UX polish | Admin deployment, auth, health, audit views, and incident workflows already work. |

Hard rule: do not defer chargeback/refund accounting, payment reconciliation, clinical incident response, or notification reliability if real money, real healthcare operations, or safety-critical messaging are enabled.

## 4. Required Render Secrets

### Core Runtime

| Key | Required For First Staging Deploy | Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | Must be `staging` for strict runtime behavior. |
| `DATABASE_URL` | Yes | Render Postgres binding. |
| `REDIS_URL` | Yes | Render Key Value/Redis binding. |
| `BULLMQ_PREFIX` | Yes | Use staging-specific value. |
| `JWT_SECRET` | Yes | Render generated or manually supplied; must remain stable. |
| `JWT_EXPIRES_IN` | Yes | Current Render value exists. |
| `REFRESH_TOKEN_EXPIRES_IN_DAYS` | Yes | Current Render value exists. |
| `ENCRYPTION_KEY` | Yes | Render generated or manually supplied; must remain stable. |
| `ENCRYPTION_KEY_ID` | Yes | Use staging-specific key id. |
| `CORS_ORIGINS` | Yes | Include real staging Admin/mobile/web origins. |
| `ALLOWED_ORIGINS` | Yes | Match CORS staging origins. |
| `LIFENEST_QUEUE_RUNTIME_ROLE` | Yes | `api`, `worker`, or `worker,scheduler` per service. |
| `LIFENEST_INSTANCE_ID` | Yes | Stable service label for logs. |
| `PORT` | Yes for worker/scheduler | Current private services use `10000`. |
| `WORKER_HEALTH_PORT` | Yes for worker/scheduler | Current private services use `10000`. |

### Payments

| Key | Required For First Staging Deploy | Notes |
| --- | --- | --- |
| `PAYSTACK_SECRET_KEY` | Yes | Declared in `render.yaml` as `sync: false`. Strict runtime requires a non-placeholder dashboard value. |
| `PAYSTACK_WEBHOOK_SECRET` | Yes | Declared in `render.yaml` as `sync: false`. Strict runtime requires a non-placeholder dashboard value. |
| `PAYSTACK_PUBLIC_KEY` | Yes if client-side Paystack is exercised | Declared in `render.yaml` as `sync: false`. Blueprint sync does not fill it. |
| `PAYSTACK_BASE_URL` | Optional | Only if overriding default Paystack API URL. |
| `KORAPAY_SECRET_KEY` | Yes | Declared in `render.yaml` as `sync: false`. Strict runtime requires a non-placeholder dashboard value. |
| `KORAPAY_WEBHOOK_SECRET` | Yes | Declared in `render.yaml` as `sync: false`. Strict runtime requires a non-placeholder dashboard value. |
| `KORAPAY_PUBLIC_KEY` | Yes if client-side Korapay is exercised | Declared in `render.yaml` as `sync: false`. Blueprint sync does not fill it. |
| `KORAPAY_BASE_URL` | Optional | Only if overriding default Korapay API URL. |
| `KORA_SECRET_KEY` | Optional legacy fallback | Use only if Korapay staging requires legacy naming. |
| `PAYMENT_WEBHOOK_BASE_URL` | Yes | Preferred explicit public API base for provider webhooks. |
| `PUBLIC_API_BASE_URL` / `API_PUBLIC_URL` | Alternative | Acceptable fallback for generated webhook URLs. |

### LiveKit

| Key | Required For First Staging Deploy | Notes |
| --- | --- | --- |
| `LIVEKIT_API_KEY` | Yes if room media is in staging smoke | Missing value fails media-token requests closed. |
| `LIVEKIT_API_SECRET` | Yes if room media is in staging smoke | Missing value fails media-token requests closed. |
| `LIVEKIT_WS_URL` | Yes if room media is in staging smoke | Must point at real LiveKit staging server. |
| `LIFENEST_RTC_TOKEN_TTL_SECONDS` | Optional | Override default short TTL only if required. |

### Storage

| Key | Required For First Staging Deploy | Notes |
| --- | --- | --- |
| `STORAGE_PROVIDER` | Recommended | Use `r2` or `s3`; `OBJECT_STORAGE_PROVIDER` is also supported. |
| `OBJECT_STORAGE_PROVIDER` | Yes | Current Render value is `cloudflare_r2`. |
| `OBJECT_STORAGE_ENDPOINT` | Yes | Missing in current `render.yaml`; required for R2. |
| `OBJECT_STORAGE_REGION` | Yes | R2 can use `auto`; S3 needs real region. |
| `OBJECT_STORAGE_ACCESS_KEY_ID` | Yes | Missing in current `render.yaml`. |
| `OBJECT_STORAGE_SECRET_ACCESS_KEY` | Yes | Missing in current `render.yaml`. |
| `OBJECT_STORAGE_PRIVATE_BUCKET` | Yes | Do not rely on implicit production/staging bucket defaults. |
| `OBJECT_STORAGE_PUBLIC_BUCKET` | Yes | Do not rely on implicit production/staging bucket defaults. |
| `OBJECT_STORAGE_PRIVATE_PREFIX` | Yes | Current Render value exists. |
| `OBJECT_STORAGE_SIGNED_URL_TTL_SECONDS` | Yes | Current Render value exists. |
| `OBJECT_STORAGE_MAX_SIGNED_URL_TTL_SECONDS` | Yes | Current Render value exists. |
| `MEDIA_MAX_UPLOAD_BYTES` | Yes | Current Render value exists. |
| `MEDIA_MAX_DURATION_SECONDS` | Yes | Current Render value exists. |
| `MEDIA_ALLOWED_MIME_TYPES` | Yes | Current Render value exists. |

### Auth, Rate Limit, Queue, Scheduler

| Key | Required For First Staging Deploy | Notes |
| --- | --- | --- |
| `AUTH_RATE_LIMIT_BACKEND` | Yes | Current Render value is `redis`. |
| `LIFENEST_RATE_LIMIT_PREFIX` | Yes | Staging-specific prefix. |
| `AUTH_ARGON2_MEMORY_COST` | Yes | Current Render value exists. |
| `AUTH_ARGON2_TIME_COST` | Yes | Current Render value exists. |
| `AUTH_ARGON2_PARALLELISM` | Yes | Current Render value exists. |
| `AUTH_BCRYPT_FALLBACK_COST` | Yes | Current Render value exists. |
| `PIN_FRESHNESS_MS` | Yes | Current Render value exists. |
| `BULLMQ_ATTEMPTS` | Recommended | Defaults exist, but explicit staging values are better. |
| `BULLMQ_BACKOFF_DELAY_MS` | Recommended | Defaults exist. |
| `BULLMQ_DEAD_LETTER_RETENTION_DAYS` | Recommended | Defaults exist. |
| Queue concurrency values | Optional for first deploy | Tune after smoke tests. |

### Admin/Mobile

| Key | Required For First Staging Deploy | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_LIFENEST_API_BASE_URL` or equivalent | Yes if Admin is deployed | Admin still has no Render service in current `render.yaml`. |
| `LIFENEST_API_BASE_URL` | Yes for mobile staging build | Must point to Render API `/api` base. Release builds reject a missing or loopback value. |
| `LIFENEST_REALTIME_URL` | Yes for mobile realtime staging | Must point to Render API Socket.IO endpoint if realtime is tested. Release builds reject a missing or loopback value. |
| `LIFENEST_ENV` | Yes for mobile web release | Required by `scripts/build-mobile-web-release.mjs`. |
| `LIFENEST_ADMIN_CONSOLE_URL` | When the release build should deep-link to Admin | Passed as a dart-define only when set. A release value must be non-loopback. Omitting it leaves the in-app default and does not deploy Admin. |

`scripts/build-mobile-web-release.mjs` refuses a release build when `LIFENEST_API_BASE_URL`, `LIFENEST_REALTIME_URL`, or `LIFENEST_ENV` is missing, and it rejects loopback hosts. CI runs that env check even when Flutter is absent. `scripts/run-mobile-web-release-dry-run-if-available.mjs` probes `flutter build web --release --dry-run` only when the Flutter CLI exists. A skip, or a probe that Flutter does not support, is not a green wasm or socket result. Wasm remains blocked by `dart:html` in `apps/mobile/lib/core/network/api_transport_web.dart` and by `socket_io_client`.

Placeholder payment values in `.env.staging.example` and `.env.certification.example` now fail strict startup the same way production does. Render `sync: false` slots still need real dashboard values before the first staging boot.

## 5. Required Provider Accounts

| Provider | Required Before First Staging Deploy | Purpose |
| --- | --- | --- |
| Render | Yes | Managed Postgres, Redis/Key Value, API, worker, scheduler, optional Admin. |
| Paystack sandbox or approved test merchant | Yes | Payment intent, verify, webhook, refund/reversal smoke tests. |
| Korapay sandbox or approved test merchant | Yes | Payment intent, verify, webhook, refund/reversal smoke tests. |
| LiveKit Cloud or self-hosted staging | Yes if room media is tested | Consultation room media-token and real client join/reconnect smoke tests. |
| Cloudflare R2 or S3-compatible storage | Yes | Signed upload/download and StorageAsset completion smoke tests. |
| DNS/TLS/public URL ownership | Yes | Provider callback/webhook URLs and mobile/admin API base. |
| Email provider | No for first deploy if email flows are disabled | Required before production email claims. |
| SMS provider | No for first deploy if SMS/OTP/safety escalation is disabled | Required before SMS-dependent launch. |
| Push provider, such as FCM/APNs/Expo | No for first deploy if push is disabled | Required before production mobile push claims. |
| Telemetry/logging/metrics backend | Recommended before staging; required before production | Needed for incident response, alerts, and audit operations. |
| OpenSearch or equivalent | No for first staging boot | Required before production-scale search/discovery claims. |

## 6. Required Smoke Tests

These are the smoke tests that must run after the first staging deployment and before production or pilot approval.

| Area | Required Smoke Test | Pass Criteria |
| --- | --- | --- |
| Render boot | Deploy API, worker, scheduler, Redis, Postgres. | API `/api/ready` is 200; worker `/readyz` is 200; scheduler `/readyz` is 200. |
| Prisma | Run `prisma migrate deploy`; inspect `/api/ready` migration check. | No failed migrations; readiness stays healthy. |
| Runtime env | Run `npm run check:runtime-env` against staging examples/config before deploy. | No missing strict secrets or localhost dependency values. |
| API source | Run `npm --workspace apps/api run typecheck` and `npm run check:api:direct`. | Pass with no skipped critical failures. |
| Admin build | Run `npm --workspace apps/admin run build` with staging public API env. | Pass before Admin service deploy. |
| Payments | Paystack and Korapay initialize, verify, signed webhook replay, duplicate webhook replay, refund/reversal mapping. | Provider-backed execution uses live/sandbox provider URLs; duplicate events do not double-credit/debit. |
| Wallet/escrow | Wallet top-up, protected checkout funding, escrow release, dispute block, reconciliation report. | No double charge, double wallet debit, double escrow release, or reconciliation mismatch. |
| Storage | Request signed upload URL, direct PUT, complete upload, request signed download URL, deny unauthorized private access. | R2/S3 object is actually present; metadata is durable. |
| Storage outage | Temporarily use invalid storage credential or endpoint in disposable staging. | Upload paths fail closed; no fake success. |
| LiveKit | Generate room token, join with real clients, reconnect, expire token, provider unavailable scenario. | No fake token; unauthorized users denied; real media join works. |
| WebSocket | Authenticated Socket.IO connection, join room, leave room, presence event, support event. | Events route correctly under staged API; unauthorized socket is rejected. |
| Notifications | In-app notification create/list/read under restart; external email/SMS/push either disabled or visibly marked stub-only. | No stakeholder assumes production delivery reliability. |
| Worker queues | Enqueue representative jobs, restart worker, inspect retry/DLQ behavior. | Jobs retry or DLQ; duplicate execution is idempotent. |
| Scheduler | Restart scheduler and run lease contention drill. | One scheduler owner per run slot; no duplicate scheduled side effects. |
| Outbox | Interrupt outbox dispatch and verify stale recovery/replay. | Rows recover and no duplicate audit sink side effect occurs. |
| Chaos | Run G5-C/live turbulence suite against staging once safe controls exist. | Pass with zero blocked checks before production/pilot. |
| Rollback | Trigger a controlled failed deploy or blocked readiness state in a disposable service. | Rollback/redeploy process is understood and documented. |

## 7. Required Manual QA

| Area | Manual QA Required |
| --- | --- |
| Render dashboard | Confirm service names, env group, generated secrets, database binding, Redis binding, deploy history, logs, and restart controls. |
| API readiness | Manually open `/api/health`, `/api/ready`, and `/api/readiness`; confirm dependency checks are visible. |
| Worker/scheduler readiness | Probe private `/readyz` endpoints through Render shell/internal network or operational monitoring. |
| Admin | Confirm whether Admin is deployed or deliberately excluded; if deployed, verify login, API base, audit/security views, and no localhost fallback. |
| Mobile staging config | Confirm API base URL, realtime URL, storage endpoints, and no localhost fallback in release/staging build. |
| Payments | Verify provider dashboards have correct callback/webhook URLs and inspect one complete payment lifecycle per provider. |
| Webhooks | Replay a provider webhook with same event id and verify duplicate suppression in logs and receipts. |
| Storage | Upload and download a private consultation attachment and credential document; verify unauthorized access denial. |
| LiveKit | Run a patient/provider consultation media join, reconnect, token expiry, and room end. |
| Notifications | Confirm external push/email/SMS are not presented as reliable unless provider adapters are wired. |
| Clinical continuity | Restart API during a controlled consultation/attachment/timeline scenario and verify durable recovery. |
| Queue operations | Inspect queue depth, failed jobs, DLQ, and scheduler lease state after smoke tests. |
| Observability | Confirm correlation IDs, structured startup logs, payment/outbox/queue logs, and alert routing. |
| Rollback | Confirm who can pause deploys, roll back, freeze payments, freeze onboarding, and disable provider-dependent flows. |

## 8. First Deployment Checklist

Use this checklist as the deployment gate. Do not proceed to the next phase until the current phase is complete.

### Phase 0 - Scope Lock

- [ ] Confirm first Render deployment is staging only.
- [ ] Confirm no real patients, providers, pharmacies, payments, or clinical operations are allowed during first boot.
- [ ] Confirm whether Admin is in first deploy scope.
- [ ] Confirm external email/SMS/push are excluded or clearly stub-only.
- [ ] Confirm OpenSearch is excluded from first deploy unless explicitly provisioned.

### Phase 1 - Provider Accounts

- [ ] Render project/environment is ready.
- [ ] Paystack sandbox/test account is ready.
- [ ] Korapay sandbox/test account is ready.
- [ ] LiveKit staging project is ready if realtime media is tested.
- [ ] R2/S3-compatible object storage account and buckets are ready.
- [ ] Public staging API URL/DNS/TLS plan is ready.

### Phase 2 - Render Configuration

- [ ] All strict runtime secrets are entered in the Render dashboard. Paystack and Korapay keys already exist in `render.yaml` as `sync: false` and still need real non-placeholder values.
- [ ] Payment webhook public base URL is entered.
- [ ] LiveKit secrets are entered if media tests are in scope.
- [ ] Object storage endpoint, credentials, region, and buckets are entered.
- [ ] CORS/allowed origins include staging Admin/mobile/web origins.
- [ ] Worker and scheduler readiness probe method is documented.
- [ ] Prisma migration ownership is single-path or explicitly serialized.
- [ ] Admin service is added or Admin is formally excluded from first deploy.

### Phase 3 - Local/CI Preflight

- [ ] `npm run check:runtime-env`
- [ ] `npm --workspace apps/api run typecheck`
- [ ] `npm run check:api:direct`
- [ ] `npm run prisma:generate`
- [ ] `npm --workspace apps/admin run build` if Admin is in scope
- [ ] Flutter analyze/tests if mobile staging build is in scope
- [ ] `node scripts/build-mobile-web-release.mjs --check-env` if a mobile web release build is in scope. A skipped Flutter binary is not a wasm pass.
- [ ] Render config validation if available

### Phase 4 - First Render Deploy

- [ ] Deploy Postgres and Redis/Key Value.
- [ ] Run Prisma migrate deploy once.
- [ ] Deploy API.
- [ ] Deploy worker.
- [ ] Deploy scheduler.
- [ ] Deploy Admin only if in scope.
- [ ] Confirm API `/api/ready`.
- [ ] Confirm worker `/readyz`.
- [ ] Confirm scheduler `/readyz`.
- [ ] Confirm startup logs show correct roles and dependency hosts.

### Phase 5 - Staging Smoke

- [ ] Payment provider smoke tests pass for Paystack.
- [ ] Payment provider smoke tests pass for Korapay.
- [ ] Payment webhook replay suppression passes.
- [ ] Storage signed upload/download passes against real provider.
- [ ] LiveKit real-client join/reconnect passes if media is in scope.
- [ ] WebSocket authenticated gateway smoke passes.
- [ ] Queue worker restart smoke passes.
- [ ] Scheduler lease smoke passes.
- [ ] Operational outbox replay smoke passes.
- [ ] Rollback path is tested.

### Phase 6 - Staging Certification

- [ ] Run G5-C/live turbulence certification against staging.
- [ ] Resolve all blocked drills.
- [ ] Confirm zero blocked checks before production/pilot.
- [ ] Update launch board with staging evidence.
- [ ] Only then reassess production or controlled pilot readiness.

## Gate Summary

Current state: **NOT READY FOR STAGING**.

Ready-for-staging threshold: complete every P0 item in `Must Fix Before First Deploy`, then perform the Phase 0 through Phase 4 checklist. The first Render deployment should be treated as a controlled staging boot only. Production launch, clinical pilot, and live-money operations remain blocked until staging smoke tests and live turbulence certification pass.
