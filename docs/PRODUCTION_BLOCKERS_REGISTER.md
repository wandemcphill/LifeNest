# LifeNest — Production Blockers Register

**Date:** 2026-06-12 · **Mode:** Read-only audit · **Authority:** source code
**Independent re-verification performed:** typecheck (0 errors), `check:api:direct` (255/255), `prisma validate` (valid), `flutter analyze` (72 issues, 1 production error), render.yaml + worker-entrypoint + storage/livekit + providers re-read this session.

Severity model: **P0** = blocks production launch · **P1** = ship-then-fix ≤30 days · **P2** = debt, no launch impact.

---

## P0 — LAUNCH BLOCKERS

### P0-1 — Cloudflare R2 credentials absent from `render.yaml`
- **Description:** `OBJECT_STORAGE_PROVIDER=cloudflare_r2` is set, but the six `OBJECT_STORAGE_*` credential vars are not declared anywhere in `render.yaml`.
- **Impact:** All media/attachment uploads and signed downloads fail; signing status resolves to `missing_credentials`. NestReel, consultations attachments, clinical documents, KYC docs all broken.
- **Evidence:** `render.yaml` (grep: no `OBJECT_STORAGE_ACCESS_KEY_ID/SECRET/ENDPOINT/REGION/*_BUCKET`); `storage.service.ts:255-261` (`signing.status` = `missing_credentials`); not in `runtime-env.ts:14-23` critical set → **no boot failure to surface it**.
- **Files:** `render.yaml`, `apps/api/src/modules/storage/storage.service.ts`.
- **Fix complexity:** Low (config).
- **Est. time:** 0.5–1 day (provision R2 bucket + token, add 6 secrets, smoke test).
- **Verification:** Signed upload + private download round-trip; assert `signing.status === 'configured'`.

### P0-2 — Worker / Scheduler can fail silently
- **Description:** On bootstrap failure the worker entrypoint only logs `worker.not_ready`; it does not `process.exit(1)`. The worker/scheduler run as Render `pserv` with no `healthCheckPath`, so Render never detects a not-ready worker.
- **Impact:** Wallet settlement, payout, escrow, and notification jobs silently stop processing with no restart and no alert. For a financial system this is a money-movement stall with no signal.
- **Evidence:** `worker-entrypoint.ts:334-342` (catch logs, no exit); `render.yaml` worker/scheduler blocks have no `healthCheckPath`.
- **Files:** `apps/api/src/modules/redis/worker-entrypoint.ts`, `render.yaml`.
- **Fix complexity:** Low–Medium.
- **Est. time:** 1 day (exit non-zero on terminal not-ready + add external liveness/alert).
- **Verification:** Force a bootstrap failure (bad DB creds) → process exits and Render restarts; confirm alert fires.

### P0-3 — No production monitoring / alerting / error tracking
- **Description:** Observability is structured stdout logging only (`logRuntimeEvent`). No Sentry/Datadog/OTel, no alert rules in `render.yaml`.
- **Impact:** P0-2 and any runtime regression are invisible in real time. No paging on webhook failures, payout stalls, 5xx spikes, or DB saturation. Unacceptable for a money-handling production launch.
- **Evidence:** `apps/api/package.json` (no `@sentry`/`datadog`/`opentelemetry`/`pino`/`winston`); `render.yaml` (no monitor/alert keys).
- **Files:** `render.yaml`, API bootstrap, `apps/api/package.json`.
- **Fix complexity:** Medium.
- **Est. time:** 2–3 days (error tracking + uptime/health alerting + log drain + on-call routing).
- **Verification:** Trigger a synthetic error and a health-check failure; confirm both page.

### P0-4 — No verified database backup / point-in-time-recovery strategy
- **Description:** `render.yaml` declares a `basic-256mb` Postgres with no explicit backup retention, PITR, or read-replica configuration. For a ledger-of-record this must be confirmed and documented.
- **Impact:** A data-loss event (operator error, corruption) has no verified recovery path; wallet ledger is the system of record.
- **Evidence:** `render.yaml` databases block (no backup/PITR keys); plan `basic-256mb`.
- **Files:** `render.yaml`.
- **Fix complexity:** Low–Medium (confirm Render plan capabilities + document + test a restore).
- **Est. time:** 1 day.
- **Verification:** Perform and document a test restore to a scratch DB.

### P0-5 — Mobile production build does not compile
- **Description:** `flutter analyze` reports a production-code error: undefined name `onComplete` in the splash screen.
- **Impact:** Android/iOS app cannot be built/shipped. Blocks any mobile-facing launch.
- **Evidence (executed):** `flutter analyze` → `lib/features/splash/splash_screen.dart:45:11 - undefined_identifier`.
- **Files:** `apps/mobile/lib/features/splash/splash_screen.dart`.
- **Fix complexity:** Low.
- **Est. time:** 0.5 day (fix symbol) + store-build pipeline setup separately.
- **Verification:** `flutter analyze` clean of errors; `flutter build apk`/`ipa` succeeds.

### P0-6 — Subscription reshape migration unrun against populated data
- **Description:** `20260612091000_subscription_durability` drops `targetId/targetType/active/startsAt` after a data-migrating UPDATE. Deterministic and safe on an empty DB, but never executed against real rows.
- **Impact:** First production migrate against existing data is unproven; a failure aborts deploy.
- **Evidence:** migration SQL (DROPs preceded by UPDATE); no execution record against populated DB.
- **Files:** `apps/api/src/database/prisma/migrations/20260612091000_subscription_durability/migration.sql`.
- **Fix complexity:** Low (validation, not code).
- **Est. time:** 0.5 day (run on a production-like snapshot).
- **Verification:** `prisma migrate deploy` on a seeded snapshot; row counts and field mapping verified.

---

## P1 — POST-LAUNCH (≤30 days)

### P1-1 — Provider payout disbursement is manual
- **Risk:** Medium. **Operational impact:** every creator/professional payout requires manual transfer + recording a `providerReference` (`wallet.service.ts:1138-1139`). **User impact:** slow payouts. **Revenue impact:** payout-ops labor; reconciliation risk if a reservation lacks a matching transfer.

### P1-2 — Provider refunds not automated
- **Risk:** Medium. `createRefund` exists in both providers but has zero call sites. Refunds today are internal ledger reversals only. **User impact:** customer money-back requires manual provider action. **Revenue/compliance:** dispute-handling SLA risk.

### P1-3 — Wallet multi-instance not soaked on live Postgres
- **Risk:** Medium. Advisory-lock + CAS proven vs. fake client + in-memory model (`wallet-durable-balance-prisma-binding.spec.ts`), not a live 2-instance soak. **Operational impact:** small residual risk of an untested edge under real concurrency.

### P1-4 — LiveKit/R2 not boot-critical (silent degrade)
- **Risk:** Low–Medium. Missing LiveKit → room media 503 at call (`livekit-token.service.ts:45`); missing R2 → broken uploads. Neither blocks boot, so misconfig surfaces only on user action.

### P1-5 — CI does not run server tests or migration checks
- **Risk:** Medium. Only `local-baseline.yml` (static canon + optional typecheck). **Operational impact:** regressions can merge; `autoDeployTrigger: checksPass` gates on limited checks.

---

## P2 — TECHNICAL DEBT (no launch impact)

**Backend**
- Vestigial no-op `email.service.ts` / `sms.service.ts` / `push.service.ts` + `push-notification.worker.ts` with zero call sites.
- Inert OTP path (`auth.service.ts:400-465`) — functional + durable but no delivery channel; `optional:true`.
- Payment status memory-primary/DB-mirrored (`payment.service.ts:326`), rehydrated on boot.

**Mobile**
- 12 `test/` errors (`ambiguous_import` LifeNestTheme, undefined `LifeNestSurfaceCard`), 7 lib unused-import/field warnings, 52 test deprecations (`flutter analyze`).
- Feature-folder breadth exceeds finished screens (uneven depth).

**Admin**
- 6 of 11 surfaces remain demo/static (revenue, reports, hospitals, rooms, support, verifications) — labeled with `MockDataBanner`; wire to API post-launch.

**Infrastructure**
- No read replica; single `basic-256mb` Postgres; no autoscaling policy.
- `User.fcmToken` column unused.

**Security**
- R2/LiveKit creds not validated at boot (degrade silently).
- No automated dependency/security scan in CI.

**Observability**
- Structured logs only; no metrics/traces/dashboards (overlaps P0-3 until addressed).
