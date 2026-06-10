# Runtime Hardening Remediation

Date: 2026-06-04  
Thread: M  
Mode: remediation only; no deployment performed.

## Objective

Fix production runtime blockers identified in:

- `docs/PRODUCTION_SECURITY_SWEEP.md`
- `docs/RENDER_BOOT_SEQUENCE_REPORT.md`
- `docs/DEPLOYMENT_ENV_AUDIT.md`

Primary hardening goal: production and staging runtimes must fail fast instead of silently falling back to localhost, missing secrets, stale provider names, or local-only worker defaults.

## Runtime Status

| Runtime | Status |
| --- | --- |
| Mobile | Hardened. Default providers now resolve from build-time environment through `LifeNestProviders.fromEnvironment()`. Production, staging, and release builds require `LIFENEST_API_BASE_URL` and `LIFENEST_REALTIME_URL`; local provider config throws outside development. |
| API | Hardened. Runtime validation still requires strict core secrets and now rejects localhost `DATABASE_URL` and `REDIS_URL` for both `NODE_ENV=production` and `NODE_ENV=staging`. |
| Admin | Hardened. Admin API clients now share a central resolver that requires `NEXT_PUBLIC_LIFENEST_API_BASE_URL`, `NEXT_PUBLIC_ADMIN_API_BASE_URL`, or `NEXT_PUBLIC_API_BASE_URL` outside development and rejects localhost outside development. |
| Worker | Hardened. BullMQ worker helper no longer injects local Redis, prefix, role, or health-port defaults outside development. Redis helper paths require explicit `REDIS_URL` in strict runtime and reject localhost in production/staging. |
| Scheduler | Hardened with worker runtime. Scheduler role still comes from `LIFENEST_QUEUE_RUNTIME_ROLE=worker,scheduler`; helper/default paths fail if strict runtime lacks explicit role/Redis/health-port configuration. |
| Validation | Hardened. Runtime env example checks now reject staging DB/Redis localhost values. Env inventory and hardening guards now expect LiveKit variables. |

## Blockers Removed

| Blocker | Remediation |
| --- | --- |
| Mobile defaulted to `LifeNestProviders.local()` and `http://localhost:3000/api`. | Default route dispatcher and app shell now use `LifeNestProviders.fromEnvironment()`. `LifeNestServiceConfig.local()` is development-only and throws in production/staging/release builds. |
| Admin clients fell back to `http://localhost:3000/api`. | Added `apps/admin/src/lib/admin-runtime-config.ts`; admin auth, moderation, protected transaction monitor, and default admin API client now use one fail-fast resolver. |
| Staging could boot with local Postgres/Redis defaults. | `validateRuntimeEnvironment()` now rejects localhost DB/Redis for `NODE_ENV=staging` as well as production. `.env.staging.example` now uses Compose service hostnames instead of loopback DB/Redis. |
| Redis helpers retained localhost fallback if strict validation was bypassed. | Security rate-limit Redis client and BullMQ connection helper now require explicit `REDIS_URL` in strict runtime and reject local Redis in production/staging. |
| Worker helper injected local Redis/default role/default port. | `scripts/run-bullmq-worker.mjs` now requires explicit `REDIS_URL`, `BULLMQ_PREFIX`, `LIFENEST_QUEUE_RUNTIME_ROLE`, and `WORKER_HEALTH_PORT` outside development. |
| Render blueprint omitted strict payment secrets. | `render.yaml` now declares Paystack and Korapay secret slots with `sync: false` so Blueprint deploy cannot silently rely on absent values. |
| Render/env examples align with LiveKit runtime secrets. | `.env.example`, `.env.production.example`, `.env.render.example`, `render.yaml`, and env inventory guards now use `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, and `LIVEKIT_WS_URL`. |
| Static guards preserved old local/LiveKit assumptions. | Updated env inventory, runtime env, mobile contract parity, and production hardening checks to enforce the new fail-fast/dev-local contract. |

## Files Changed

- `.env.example`
- `.env.production.example`
- `.env.render.example`
- `.env.staging.example`
- `render.yaml`
- `apps/mobile/lib/core/providers/lifenest_providers.dart`
- `apps/mobile/lib/core/navigation/lifenest_route_dispatcher.dart`
- `apps/mobile/lib/navigation/app_shell.dart`
- `apps/admin/src/lib/admin-runtime-config.ts`
- `apps/admin/src/lib/admin-api.ts`
- `apps/admin/src/modules/auth/admin-auth.tsx`
- `apps/admin/src/modules/moderation/moderation.api.ts`
- `apps/admin/src/modules/trust/protected-transaction-monitor.tsx`
- `apps/api/src/common/runtime/runtime-env.ts`
- `apps/api/src/modules/security/security.service.ts`
- `apps/api/src/modules/redis/queue-contracts.ts`
- `packages/contracts/src/routes.ts`
- `scripts/run-bullmq-worker.mjs`
- `scripts/check-env-inventory.mjs`
- `scripts/check-runtime-env-examples.mjs`
- `scripts/check-mobile-contract-parity.mjs`
- `scripts/check-production-hardening.mjs`
- `docs/RUNTIME_HARDENING_REMEDIATION.md`

## Runtime Env Contract

Production/staging server runtimes now fail fast for:

- missing `DATABASE_URL`
- missing `REDIS_URL`
- local `DATABASE_URL`
- local `REDIS_URL`
- missing `BULLMQ_PREFIX`
- missing `JWT_SECRET`
- missing `ENCRYPTION_KEY`
- missing `PAYSTACK_SECRET_KEY`
- missing `PAYSTACK_WEBHOOK_SECRET`
- missing `KORAPAY_SECRET_KEY`
- missing `KORAPAY_WEBHOOK_SECRET`

Mobile release/staging runtimes now fail fast for:

- missing `LIFENEST_API_BASE_URL`
- missing `LIFENEST_REALTIME_URL`
- local API or realtime URLs outside development

Admin production/staging runtimes now fail fast for:

- missing public API base URL
- localhost API base URL outside development

## Remaining Deployment Blockers

| Blocker | Status |
| --- | --- |
| Real secret values are still manual. | `render.yaml` now has `sync: false` slots, but Render still needs real Paystack, Korapay, and LiveKit values before first strict boot. |
| Object storage needs live certification. | `StorageService` now selects local/R2/S3-compatible providers, issues signed URL intents, and supports server-side SigV4 object execution; live credentials, buckets, CDN, object verification, and upload/delete drills are still required. |
| Email remains stub-only. | No SMTP/SES/SendGrid provider is wired. |
| Push remains stub-only. | No Firebase/FCM/APNs provider is wired. |
| LiveKit is request-time validated, not boot-time validated. | Missing LiveKit values now exist in Render/env templates, but media-token requests still fail at request time if values are not filled. |
| Worker/scheduler readiness on Render private services still needs operational monitoring. | Runtime is hardened, but deployment monitoring must still probe `/readyz` internally. |
| OpenSearch remains stale for current runtime. | `OPENSEARCH_NODE` is still present in legacy infra/checks, but no current API runtime consumer was found in the prior audit. |
| No deployment was performed. | This remediation changed code/config and ran local/static verification only. |

## Verification

| Command | Result |
| --- | --- |
| `npm run check:runtime-env` | Passed. |
| `npm run check:hardening` | Passed. |
| `flutter analyze` from `apps/mobile` | Passed: no issues found. Runtime: 1125.1s. |
| `npm run check:env` | Passed. |
| `npm --workspace apps/api run typecheck` | Passed. |
| `npm --workspace packages/contracts run check` | Passed. |
| `npm --workspace apps/admin run build` with `NEXT_PUBLIC_LIFENEST_API_BASE_URL=https://api.lifenest.example` | Passed. Generated `.next` output was removed after verification. |

## Production Readiness Delta

Improved:

- Production and staging no longer silently accept local mobile/admin API endpoints.
- Staging no longer accepts local Postgres/Redis as a runtime default.
- Backend Redis/BullMQ helpers now fail fast if strict runtime env is incomplete.
- Render Blueprint now exposes manual secret slots for strict payment startup and LiveKit.
- Static guards now protect the LiveKit and dev-local contracts.

Still not enough for full production launch:

- Real secrets and service credentials must be entered in Render.
- Real object storage, email, and push providers remain unimplemented.
- Live worker/scheduler readiness and turbulence certification still require actual deployed infrastructure.
