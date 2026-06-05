# Production Security Sweep

Date: 2026-06-04  
Thread: M  
Repository: `C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged`  
Mode: audit only; no feature work or runtime behavior changes.

## Scope

This sweep reviewed runtime code, configuration, scripts, tests, docs, and generated-adjacent project files for development shortcuts, authentication bypasses, unsafe defaults, temporary implementations, mock services, localhost dependencies, and debug paths.

Primary search terms:

`TODO`, `FIXME`, `HACK`, `TEMP`, `DEBUG`, `MOCK`, `FAKE`, `BYPASS`, `DEV_ONLY`, `TEST_ONLY`, `allowAll`, `skipAuth`, `disableAuth`, `localhost`, `127.0.0.1`, `0.0.0.0`

Search hygiene:

- Excluded vendor/cache/build trees for the actionable pass: `node_modules`, `.git`, `dist`, `build`, `.dart_tool`, `coverage`, `.tmp`.
- Reviewed docs, tests, and artifacts as context, but elevated only runtime/configuration findings.
- Broad search produced 2,409 matching lines across 330 non-vendor files; most noise came from docs, tests, moderation vocabulary, enum values, and local certification scripts.
- Exact `TODO` / `FIXME` / `HACK` pass returned no matches in the reviewed tree.
- Exact `allowAll`, `disableAuth`, `DEV_ONLY`, and `TEST_ONLY` pass returned no actionable runtime matches.

## Executive Result

- `MUST_REMOVE_BEFORE_PRODUCTION`: 2 blocker classes.
- `NEEDS_REVIEW`: 3 review classes.
- `SAFE`: multiple keyword classes verified as intentional, non-bypass, or local-only context.

No direct runtime authentication bypass was found. The production blockers are localhost runtime fallbacks in patient/admin-facing clients, not backend guard removal.

## MUST_REMOVE_BEFORE_PRODUCTION

| ID | Finding | Evidence | Risk | Required action |
| --- | --- | --- | --- | --- |
| M-01 | Mobile app runtime defaults to localhost-backed providers. | `apps/mobile/lib/main.dart:33`, `apps/mobile/lib/core/navigation/lifenest_route_dispatcher.dart:88`, `apps/mobile/lib/navigation/app_shell.dart:32`, `apps/mobile/lib/core/providers/lifenest_providers.dart:31-33`, `apps/mobile/lib/core/providers/lifenest_providers.dart:172-173` | The app's default route dispatcher and shell can resolve API clients through `LifeNestProviders.local()`, which builds `http://localhost:3000/api`. A production mobile build using this default would call the device/emulator localhost rather than the LifeNest API. | Replace the production bootstrap path with explicit environment/build configuration for API and realtime origins, or make local providers available only through test/dev entrypoints. |
| M-02 | Admin runtime clients fall back to localhost API origins. | `apps/admin/src/lib/admin-api.ts:1300-1306`, `packages/contracts/src/routes.ts:2-4`, `apps/admin/src/modules/auth/admin-auth.tsx:142-146`, `apps/admin/src/modules/moderation/moderation.api.ts:216-221`, `apps/admin/src/modules/trust/protected-transaction-monitor.tsx:704-720` | If production admin env vars are missing, browser-side admin calls can target `http://localhost:3000/api`. That can fail closed in some deployments, but it can also mask release misconfiguration and route privileged admin traffic toward a local service on the operator machine. | Production admin builds should require an explicit API origin or fail closed at build/startup. Keep localhost fallbacks behind local-dev-only code paths. |

## NEEDS_REVIEW

| ID | Finding | Evidence | Risk | Review action |
| --- | --- | --- | --- | --- |
| R-01 | Redis localhost fallback remains in API/worker helper paths. | `apps/api/src/modules/security/security.service.ts:176-181`, `apps/api/src/modules/redis/queue-contracts.ts:477`, `scripts/run-bullmq-worker.mjs:29` | API and worker compiled entrypoints call `validateRuntimeEnvironment`, which rejects localhost Redis in production. The fallback is still present in reusable runtime helpers and in the root `worker:bullmq` script, so production launch paths must not bypass strict validation. `AUTH_RATE_LIMIT_BACKEND=memory` also needs production posture review for multi-instance deployments. | Confirm every deployed API/worker/scheduler process runs strict runtime validation before constructing Redis clients. Treat `scripts/run-bullmq-worker.mjs` and memory rate limiting as local/dev-only unless explicitly approved. |
| R-02 | Public readiness endpoints expose operational details and the worker binds readiness on all interfaces. | `apps/api/src/modules/health/health.controller.ts:6`, `apps/api/src/modules/health/health.controller.ts:35`, `apps/api/src/modules/redis/worker-entrypoint.ts:258-280`, `apps/api/src/modules/redis/worker-entrypoint.ts:290` | Health/readiness endpoints are expected for load balancers, but these responses include runtime roles, queue lists, readiness errors, and dependency status. The worker server listens on `0.0.0.0`. This is acceptable only if ingress/network policy keeps these endpoints internal. | Verify production ingress restricts `/api/ready`, `/api/readiness`, `/healthz`, and `/readyz` to internal health checks, or reduce response detail on public surfaces. |
| R-03 | Local/staging/certification examples contain localhost and loopback defaults by design. | `.env.example:1-10`, `.env.staging.example:16`, `.env.staging.example:31-35`, `.env.certification.example:16`, `.env.certification.example:31-37`, `docker-compose.yml:88-151`, `docker-compose.staging.yml:8-215`, `docker-compose.certification.yml:8-216` | These files are appropriate for local/certification compose flows, but they must not become production environment sources. | Keep `npm run check:runtime-env` in release gates and ensure deployed secrets/config are sourced from production environment stores, not example files. |

## SAFE

- Global auth is enforced by `APP_GUARD` providers in `apps/api/src/app.module.ts:94-110`; `GlobalAuthGuard` only skips auth for `@Public()` handlers/classes and `OPTIONS` requests.
- `@Public()` routes found in runtime are expected bootstrap or infrastructure surfaces: health/readiness, payment webhooks, and auth register/login/refresh/logout/OTP/recovery endpoints.
- Payment webhooks are public by necessity, but `apps/api/src/modules/payments/payments.controller.ts:94-119` forwards raw payload and headers to `PaymentService`; invalid signatures return `ForbiddenException`.
- Admin client `skipAuthRefresh` is not an auth bypass. It prevents recursive refresh attempts, while `auth: 'none'` is scoped to login, refresh, logout, and OTP request/verify flows in `apps/admin/src/lib/admin-api.ts`.
- `FAKE` matches in runtime are moderation safety terms such as `fake license`, not fake services: `apps/api/src/modules/professionals/healthcare-marketplace.types.ts:349` and `apps/api/src/modules/moderation/moderation.service.ts:547`.
- Current LiveKit/LiveKit token service signs grants with configured secrets and reports `fakeToken: false`; no active fake token minting path was found in `apps/api/src/modules/livekit/services/livekit-token.service.ts`.
- `DEBUG` matches are structured runtime log levels or test logger stubs. No production `console.debug` path was found. Runtime console writes are JSON operational logs.
- `TEMP` matches in production code are domain values such as temporary healthcare engagement/work-preference states, not temporary implementations.
- Localhost occurrences in scripts such as turbulence certification, mobile preview, compose checks, and local Redis restart are local/certification tooling, not direct production runtime paths.

## Verification

Commands run:

```powershell
rg -n "TODO|FIXME|HACK" . -g '!node_modules/**' -g '!.git/**' -g '!dist/**' -g '!build/**' -g '!.dart_tool/**' -g '!coverage/**' -g '!.tmp/**'
rg -n "(?i)\b(MOCK|FAKE|BYPASS|DEV_ONLY|TEST_ONLY|allowAll|skipAuth|disableAuth)\b" apps packages scripts .github .env.example .env.staging.example .env.certification.example docker-compose.yml docker-compose.staging.yml docker-compose.certification.yml -g '!node_modules/**' -g '!dist/**' -g '!build/**' -g '!.dart_tool/**' -g '!coverage/**' -g '!.tmp/**' -g '!artifacts/**' -g '!docs/**' -g '!platform-docs/**'
rg -n "localhost|127\.0\.0\.1|0\.0\.0\.0" apps packages scripts .github .env.example .env.staging.example .env.certification.example docker-compose.yml docker-compose.staging.yml docker-compose.certification.yml -g '!node_modules/**' -g '!dist/**' -g '!build/**' -g '!.dart_tool/**' -g '!coverage/**' -g '!.tmp/**'
npm run check:runtime-env
npm run check:hardening
```

Results:

- `npm run check:runtime-env`: passed.
- `npm run check:hardening`: passed; verified auth public registration boundary, sensitive observability guard coverage, payment observability guard coverage, search hardening, queue transition hardening, media storage policy, and deployment/contract drift documentation.

## Routing

- Mobile runtime localhost blocker: mobile/release thread.
- Admin runtime localhost blocker: admin/security or platform release thread.
- Redis/runtime validation review: API/platform security thread.
- Readiness exposure review: API/infra thread.
- Example env and compose hygiene: release engineering thread.
