# LifeNest — Staging Deployment Certification

**Thread:** AL — Final Staging Deployment Certification
**Date:** 2026-06-12
**Mode:** READ-ONLY. No business logic, infrastructure, schema, or deployment was modified.
**Authority:** Source code over documentation. Every finding cites a source location read directly.

## Validation Results (actually executed this audit)

| Command | Result | Detail |
|---------|--------|--------|
| `npm --workspace apps/api run typecheck` | ✅ **PASS** | `tsc --noEmit`, exit 0, 0 errors |
| `npm run check:api:direct` | ✅ **PASS** | **255 tests, 255 pass, 0 fail** |
| `prisma validate` | ✅ **PASS** | "The schema at src/database/prisma/schema.prisma is valid" |
| `flutter analyze` | ⚠️ **72 issues** | **13 errors** (1 in production `lib/`, 12 in `test/`), 7 warnings (lib/ unused imports), 52 info (test deprecations). Ran 16–56s. |

The one production-code error: `lib/features/splash/splash_screen.dart:45:11 — Undefined name 'onComplete'` (`undefined_identifier`). The other 12 errors are in `test/` (ambiguous `LifeNestTheme` import, undefined `LifeNestSurfaceCard`). **Mobile is not part of the Render backend deploy**, so this does not block the API/worker/scheduler staging deploy, but it means the mobile client does not currently compile clean.

---

## Executive Summary

The LifeNest **backend** (API + Worker + Scheduler + Redis + Postgres) is **substantially ready** for its first Render staging deploy. The boot path fails closed on missing critical secrets, the API readiness probe is meaningful, migrations are deterministic and data-preserving, and the financial/wallet/notification cores are durable and idempotent (255 server tests pass, typecheck and prisma validate clean).

Two **configuration/operational** gaps prevent an unconditional GO:

1. **Cloudflare R2 credentials are not declared in `render.yaml`** even though `OBJECT_STORAGE_PROVIDER=cloudflare_r2` is set — storage signing will report `missing_credentials` and uploads/downloads will fail in staging. R2 vars are also *not* in the boot-critical set, so this fails **silently at call-time**, not at boot.
2. **The Worker/Scheduler can fail silently.** They run as Render `pserv` with **no `healthCheckPath`**, and on bootstrap failure the entrypoint only **logs** `worker.not_ready` (`worker-entrypoint.ts:334`) without `process.exit(1)`. A worker that cannot initialize stays "running" from Render's view while processing no jobs.

Neither is architectural; both are fixable in config/ops before or during the first deploy. Hence: **CONDITIONAL GO**.

---

## 1. Render Infrastructure Audit

Native Node runtime (no Dockerfiles found). Scripts (`package.json`):
- `render:build:api` = `npm ci … && prisma generate && build`
- `render:predeploy:prisma` = `prisma validate && prisma migrate deploy`
- `render:start:api` / `render:start:worker`

| Component | Status | Evidence | Risk |
|-----------|--------|----------|------|
| API (web ×2) | ✅ GREEN | `render.yaml` `numInstances:2`, `healthCheckPath:/api/ready`, `preDeployCommand` runs migrate, `autoDeployTrigger:checksPass` | Low |
| API readiness probe | ✅ GREEN | `health.controller.ts:23-44` checks Postgres `SELECT 1`, prisma migrations, Redis, BullMQ; returns **503** if degraded | Low — meaningful gate |
| Worker (pserv ×2) | ⚠️ YELLOW | `worker-entrypoint.ts` validates env, tracks `readyError`, exposes internal health port (`:248-290`) | **P1 — no Render health-check; silent not-ready (`:334` logs, no exit)** |
| Scheduler (pserv ×1) | ⚠️ YELLOW | same entrypoint, role `worker,scheduler` | Same silent-failure path |
| Migrations | ✅ GREEN | `prisma migrate deploy` in predeploy; deploy aborts if a migration fails | Low |
| Service dependencies | ✅ GREEN | DB via `fromDatabase`, Redis via `fromService`; both injected to api/worker/scheduler | Low |
| Health-check meaningfulness | ✅ GREEN (API) / ⚠️ (worker) | API probe is real; worker probe exists but **unpolled by Render** | P1 |

---

## 2. Environment Validation Audit — Staging Matrix

`validateRuntimeEnvironment()` runs at boot for both `main.ts:14` (api) and `worker-entrypoint.ts:34`. Strict in `certification | production | staging` (`runtime-env.ts:139-144`). Critical set (`runtime-env.ts:14-23`): `DATABASE_URL, REDIS_URL, BULLMQ_PREFIX, JWT_SECRET, ENCRYPTION_KEY, PAYSTACK_SECRET_KEY, PAYSTACK_WEBHOOK_SECRET, KORAPAY_SECRET_KEY, KORAPAY_WEBHOOK_SECRET`. Missing any → **boot fails closed**.

| Variable | Mandatory at boot? | In render.yaml? | Behavior if missing |
|----------|-------------------|-----------------|---------------------|
| DATABASE_URL | ✅ Yes (critical) | ✅ fromDatabase | **Boot fails** |
| REDIS_URL | ✅ Yes (critical) | ✅ fromService | **Boot fails** |
| BULLMQ_PREFIX | ✅ Yes (critical) | ✅ shared group | **Boot fails** |
| JWT_SECRET | ✅ Yes (critical) | ✅ generateValue | **Boot fails** |
| ENCRYPTION_KEY | ✅ Yes (critical) | ✅ generateValue | **Boot fails** |
| PAYSTACK_SECRET_KEY | ✅ Yes | ✅ sync:false | **Boot fails** until operator sets |
| PAYSTACK_WEBHOOK_SECRET | ✅ Yes | ✅ sync:false | **Boot fails** (closes unsigned-webhook risk) |
| KORAPAY_SECRET_KEY | ✅ Yes | ✅ sync:false | **Boot fails** |
| KORAPAY_WEBHOOK_SECRET | ✅ Yes | ✅ sync:false | **Boot fails** |
| LIVEKIT_API_KEY/SECRET/WS_URL | ❌ No | ✅ sync:false | **Silently optional**; room media throws 503 at call (`livekit-token.service.ts:43-47`) |
| OBJECT_STORAGE_ACCESS_KEY_ID | ❌ No | ❌ **ABSENT** | **Silently ignored**; signing = `missing_credentials` (`storage.service.ts:258`) |
| OBJECT_STORAGE_SECRET_ACCESS_KEY | ❌ No | ❌ **ABSENT** | Same |
| OBJECT_STORAGE_ENDPOINT / REGION / BUCKETS | ❌ No | ❌ **ABSENT** | Defaults applied; uploads/downloads non-functional |

**Finding:** R2 and LiveKit credentials are **not boot-critical**; R2 creds are **entirely absent from render.yaml**. This is the storage P1.

---

## 3. Prisma Migration Safety Audit

- 25 migrations, timestamp-ordered; newest: `20260612090000_wallet_balance_authority`, `20260612091000_subscription_durability`.
- **Determinism:** SQL only; no `now()`-dependent data branching beyond defaults; subscription backfill uses deterministic `CASE`/`ROUND`. ✅
- **Destructive ops:** the *only* destructive statements in the entire chain are in `20260612091000` — `DROP COLUMN targetId/targetType/active/startsAt` and `DROP TYPE SubscriptionTargetType`, each **preceded by a data-migration `UPDATE`** that preserves values into the new columns. `SubscriptionTargetType` is used by no other table (grep). ✅
- **From empty DB:** phase1 creates `Subscription`; later migration reshapes it (no data to lose). ✅
- **From latest baseline:** data-preserving UPDATE runs before drops. ✅ (legacy `district` targets remap to `creatorId` — semantic, non-fatal.)
- **Wallet migration:** additive (`ADD COLUMN balanceVersion`, `CREATE TABLE WalletBalanceMutation`). ✅ Non-destructive.
- `prisma validate` → **valid**.

**Migration Safety Score: 9/10.** −1: the subscription reshape has **not been executed against a populated database** yet; verify on a staging snapshot before any data-bearing environment.

---

## 4. Wallet Multi-Instance Validation

Authority routes every balance move through `appendDurable()` (`wallet.service.ts:326-383`) → `WalletDurableBalanceStore.applyMutation`. Production binding (`wallet.module.ts`) = `PrismaWalletDurableBalanceStore`.

| Operation | 2-instance safe? | Evidence |
|-----------|------------------|----------|
| Topups (credit) | ✅ | `recordCredit` → `appendDurable` (`:608`); businessKey idempotent |
| Settlements | ✅ | `settlePayment` → two `appendDurable` legs (`:440,451`) |
| Refunds/reversals | ✅ | `reverseSettlement` triple-guard (`:709-721`) + durable businessKey |
| Payouts | ✅ | atomic durable check-and-debit reservation (`:1015-1020`); race test = exactly one funds |
| Escrow releases | ✅ | per-escrow `releaseLocks` + durable attempt idempotency (`protected-transactions.service.ts:782-864`) |

Mechanism (`wallet-durable-balance-store.ts`): `pg_advisory_xact_lock(hashtext(walletKey))` (`:276`) → read → non-negativity check (`:294`) → version CAS (`:304-322`) → `WalletBalanceMutation` marker (`:323-332`), all in one `$transaction`; **fails closed without a transactional client** (`:215-219`). Verified by `wallet-multi-instance.spec.ts` and `wallet-durable-balance-prisma-binding.spec.ts` (in suite of 255 passing).

**Verdict: no balance divergence between 2 instances** — with the standing condition that this is proven against a faithful fake client + in-memory reference model, **not yet a live multi-instance Postgres soak** (P1).

---

## 5. Payment Provider Readiness

- **Webhook verification:** real HMAC (Paystack sha512 / Korapay sha256), `required = Boolean(secret)`; secrets are boot-critical so staging cannot run unsigned. ✅
- **Settlement:** real, idempotent (DB-leased webhook inbox + wallet businessKey). ✅
- **Reversal:** real, idempotent. ✅
- **Provider integrations** make live HTTP (`initialize`, `verify`, `createRefund`) — real, not stubbed.

| Question | Answer |
|----------|--------|
| Are provider payouts automated? | **NO.** No transfer/disbursement API exists; payout records a durable ledger reservation, and marking `paid` requires an externally-supplied `providerReference` (`wallet.service.ts:1138-1139`). Disbursement is manual/out-of-band. |
| Are provider refunds automated? | **NO.** `createRefund` exists in both providers but has **zero call sites** (grep). "Refunds" today = internal ledger reversals only. |
| Are chargebacks fully handled? | **Accounting: yes** (webhook `refunded`/`reversed` → escrow `alreadyRefunded` guard + idempotent reversal). **Provider-side money return: no** (manual). |
| Can money become orphaned? | **Settlement: no** (idempotent, non-negative authority, shortfall-capped). **Payout: operational risk only** — a ledger debit is reserved but disbursement is manual, so a reservation without a matching bank transfer must be caught by reconciliation. |

---

## 6. Realtime Staging Readiness

Transport = Redis pub/sub channel `lifenest:realtime:events` (`realtime-event.service.ts:61,80-102`). Dedup via self-`nodeId` + `eventsById.has(id)` (`:295-303`). Recovery via `realtime:recover` replaying by `sinceSequence`/`lastEventId` (`realtime.gateway.ts:90-114`).

| Mode | Behavior |
|------|----------|
| Redis available (staging default) | ✅ Cross-node fanout, dedup, sequence recovery. |
| Redis unavailable | Publisher/subscriber not created; `publishRedis` early-returns (`:288-292`). **No crash** — degrades to single-node fanout. (But Redis is also boot-critical, so the API won't boot without `REDIS_URL` at all; partial Redis outage mid-run = single-node degrade.) |

**Failure mode:** graceful single-node degradation; persistent notification inbox (Section 7) covers durability when realtime drops.

---

## 7. Notification Readiness

Durable, Postgres-backed (`inAppNotification` table; `notification.repository.ts`): `create`, `findMany`, `count` (unread), `updateState`, `updateMany` (mark-all-read).

| Property | Verdict | Evidence |
|----------|---------|----------|
| Persistence | ✅ | All writes hit Prisma `inAppNotification` |
| Unread count | ✅ durable | DB `count` (`notification.repository.ts:102`) |
| Restart recovery | ✅ | State is in Postgres; realtime is delivery-only |
| Multi-device | ✅ | Keyed by `userId` → every device reads identical inbox |
| Multi-instance | ✅ | Shared DB; any instance serves the same rows |

**Staging-ready: YES.** (Note: `email/sms/push` service files and `User.fcmToken` exist but are no-op stubs / unused with zero call sites — vestigial, not active dependencies.)

---

## 8. Storage Readiness

`R2StorageProvider extends S3CompatibleStorageProvider` (`storage.providers.ts:386`); provider selected by `OBJECT_STORAGE_PROVIDER` (render.yaml = `cloudflare_r2`). Signed-URL policy exposes `signing.status` = `configured | missing_credentials | local` (`storage.service.ts:255-261`); upload requires SHA-256 checksum + content-type; download enforces owner-auth (private) / ready-moderation (public).

**Staging blocker:** `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY`, `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_REGION`, `OBJECT_STORAGE_PRIVATE_BUCKET`, `OBJECT_STORAGE_PUBLIC_BUCKET` are **absent from render.yaml**. With provider = R2 but no credentials, signing reports `missing_credentials` and uploads/downloads cannot be signed. Fails at call-time, not boot. **P1.**

---

## 9. Operational Readiness — Failure Modes

| Failure | Recovery | Data-loss risk | User impact |
|---------|----------|----------------|-------------|
| API crashes | Render restarts; `/api/ready` gates traffic; balances rehydrate from Postgres | None (DB authoritative) | Brief 5xx |
| **Worker crashes** | Render restarts the process — **but a *non-crash* bootstrap failure does NOT exit** (`:334`), so it lingers not-ready | None lost (jobs persist in Redis/BullMQ) | **Jobs silently unprocessed — P1** |
| Scheduler crashes | Same entrypoint/risk | None | Scheduled jobs not enqueued silently |
| Redis crashes | API/worker boot-critical on `REDIS_URL`; mid-run outage → realtime single-node degrade, queue ops fail until restored | None (durable stores in PG) | Realtime/queues degraded |
| Postgres restarts | Prisma reconnects; `/api/ready` returns 503 during outage | None (authoritative store) | Temporary unavailability |
| LiveKit unavailable | Token service throws 503 (`livekit-token.service.ts:45`) | None | Room media unavailable; rest of app fine |

---

## 10. First-Deployment Simulation — Failure Points

1. **Empty env** → ✅ provisioned by render.yaml.
2. **Provision secrets** → ⚠️ must set Paystack/Korapay (×4) + LiveKit (×3); **must also add R2 (×6) which render.yaml omits** → else storage broken.
3. **Run migrations** (`prisma migrate deploy`) → ✅ deterministic; deploy aborts on failure.
4. **Start services** → ✅ API boots if criticals present; ⚠️ worker/scheduler may start not-ready silently.
5. **Create account** → ✅ auth durable (`User`, argon2).
6. **Fund wallet** → ✅ durable credit via authority (requires Paystack/Korapay webhook to settle topup).
7. **Create escrow** → ✅ `protected-transactions` durable.
8. **Release escrow** → ✅ idempotent release (QR/PIN/admin) with durable attempts.
9. **Generate notification** → ✅ durable inbox + realtime emit.
10. **Use realtime** → ✅ requires Redis (present); recovery on reconnect.
11. **Upload file** → ❌ **fails** until R2 credentials are added (P1).
12. **Request payout** → ✅ ledger reservation durable; ⚠️ **disbursement is manual** (no provider transfer).

---

## Readiness Scores

| Domain | Score /10 |
|--------|-----------|
| Deployment Readiness | 7.0 |
| Infrastructure Readiness | 7.5 |
| Financial Readiness | 7.0 |
| Wallet Readiness | 8.5 |
| Realtime Readiness | 8.5 |
| Notification Readiness | 9.0 |
| Storage Readiness | 5.0 |
| Operational Readiness | 7.0 |

---

## P0 Blockers (must fix before deploy)

*None for backend boot.* The API will start and serve core flows. (Backend deploy is not blocked; the items below are P1.)

## P1 Blockers (fix before relying on staging)

1. **R2 credentials missing from `render.yaml`** while provider = `cloudflare_r2` → all uploads/downloads broken (`storage.service.ts:258`). Add the 6 `OBJECT_STORAGE_*` secrets.
2. **Worker/Scheduler silent not-ready** — `worker-entrypoint.ts:334` logs without `process.exit(1)`, and the pserv has no `healthCheckPath`. Jobs (wallet settlement, payouts, notifications) can stall invisibly.
3. **Subscription data migration unrun on a populated DB** — verify `20260612091000` on a snapshot before any data-bearing environment.
4. **Wallet multi-instance not yet soaked against live Postgres** — advisory-lock/CAS proven vs. fake client + in-memory model only.
5. **Mobile production build error** — `lib/features/splash/splash_screen.dart:45` undefined `onComplete` (mobile won't compile clean; not a backend-deploy blocker).

## P2 Issues

1. Provider **payouts and refunds are manual** (no automated transfer; `createRefund` has zero call sites) — needs reconciliation + ops runbook.
2. **LiveKit/R2 not boot-critical** — degrade silently at call-time; consider adding to readiness reporting.
3. Mobile `flutter analyze`: 12 test-file errors + 7 lib warnings + 52 test deprecations — test rot.
4. Vestigial no-op `email/sms/push` services and unused `User.fcmToken` contradict the in-app-only notification decision.

---

## Required Render Secrets (operator must provision)

- `PAYSTACK_SECRET_KEY`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_WEBHOOK_SECRET`
- `KORAPAY_SECRET_KEY`, `KORAPAY_PUBLIC_KEY`, `KORAPAY_WEBHOOK_SECRET`
- `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_WS_URL`
- **MISSING from render.yaml — must be added:** `OBJECT_STORAGE_ACCESS_KEY_ID`, `OBJECT_STORAGE_SECRET_ACCESS_KEY`, `OBJECT_STORAGE_ENDPOINT`, `OBJECT_STORAGE_REGION`, `OBJECT_STORAGE_PRIVATE_BUCKET`, `OBJECT_STORAGE_PUBLIC_BUCKET`
- Auto-generated: `JWT_SECRET`, `ENCRYPTION_KEY`; auto-injected: `DATABASE_URL`, `REDIS_URL`

## Required Provider Accounts

Paystack (NGN), Korapay (NGN), Cloudflare R2 (buckets + API token), LiveKit Cloud (or self-hosted), Render (Postgres 16 + keyvalue Redis).

## Required Smoke Tests (post-deploy, in order)

1. `GET /api/ready` → 200 with all checks healthy.
2. Register + login (JWT issued).
3. Paystack **and** Korapay webhook signature round-trip (sandbox event) → settlement recorded once (replay → no double).
4. Wallet topup → balance reflects; concurrent debit race (2 instances) → no overspend.
5. Escrow create → release (idempotent on retry).
6. Notification create → appears in inbox + unread count + realtime push; reconnect `realtime:recover`.
7. **R2 signed upload + download** (this is the one most likely to fail today).
8. Payout request → ledger reservation; confirm manual disbursement runbook.
9. Worker liveness: kill worker mid-job → restart → job resumes; confirm a deliberately-failed bootstrap is *noticed* (currently it is not).

## Deployment Risk Matrix

| Area | Likelihood of failure | Impact | Mitigation |
|------|----------------------|--------|-----------|
| API boot | Low | High | Fail-closed env validation; provide all criticals |
| Migrations | Low | High | Deterministic; predeploy aborts on error |
| Wallet integrity | Low | High | Durable authority; live soak before traffic |
| Webhooks | Low | High | HMAC + boot-required secrets |
| Storage | **High** | Medium | **Add R2 secrets to render.yaml** |
| Worker reliability | Medium | High | Add exit-on-not-ready + health polling |
| Payout disbursement | Medium | Medium | Manual runbook + reconciliation |
| Realtime | Low | Medium | Redis provided; degrades gracefully |
| Notifications | Low | Low | Durable DB inbox |
| Mobile build | High | Low (separate artifact) | Fix `splash_screen.dart:45` |

---

## Final Verdict

### **CONDITIONAL GO FOR STAGING**

**Confidence: 86%.**

The backend will boot, migrate safely, and serve durable, idempotent wallet/payment/notification/realtime flows — confirmed by executed checks (typecheck clean, 255/255 server tests, prisma valid). It is a **CONDITIONAL** rather than unconditional GO because of two fixable, non-architectural gaps that must be closed as part of the first deploy:

1. **Add the six `OBJECT_STORAGE_*` (R2) secrets to `render.yaml`** — otherwise file upload/download is broken in staging.
2. **Make the worker fail loud** (`process.exit(1)` on not-ready) and/or add a Render health probe — otherwise worker bootstrap failures are invisible and jobs stall silently.

Recommended additional pre-traffic conditions: run the subscription data migration on a snapshot, complete a live 2-instance Postgres wallet soak, and document the manual payout/refund reconciliation procedure. Mobile (separate artifact) needs the `splash_screen.dart` fix before its own build.

With R2 wired and worker failure made loud, this is a **GO** for a controlled first staging deploy.

---

*End of staging deployment certification. Read-only — no code, tests, schema, infrastructure, or deployment was modified.*
