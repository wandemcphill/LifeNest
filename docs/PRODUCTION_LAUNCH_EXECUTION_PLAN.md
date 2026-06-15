# LifeNest — Production Launch Execution Plan

**Date:** 2026-06-12 · **Mode:** Read-only audit & planning (no code/infra/deploy changes)
**Authority:** Source code. Prior certifications treated as claims and independently re-verified this session.

**Executed validations (this audit):**
| Check | Result |
|---|---|
| `npm --workspace apps/api run typecheck` | ✅ 0 errors |
| `npm run check:api:direct` | ✅ 255/255 pass |
| `prisma validate` | ✅ valid |
| `flutter analyze` | ⚠️ 72 issues; 1 production error (`splash_screen.dart:45`) |

Companion documents: `PRODUCTION_BLOCKERS_REGISTER.md` (full P0/P1/P2 with fixes), `LAUNCH_DAY_RUNBOOK.md` (T-minus sequence).

---

## Executive Summary

The LifeNest **backend architecture is production-grade**: durable DB-authoritative wallet (advisory-lock + version CAS + mutation journal), idempotent payment settlement/reversal, durable escrow, durable in-app notifications, multi-node realtime, and fail-closed boot-time env validation — all confirmed from source with 255/255 server tests passing.

It is **not launch-ready today** because of **six P0 items that are config/ops/integration gaps, not architectural defects**: R2 storage credentials are not wired, the worker can fail silently, there is no monitoring/alerting, no verified DB backup/PITR, the mobile app does not compile, and the subscription data-migration is unproven on real data. Every P0 is closeable within a focused **~2 week** window.

**Verdict: READY FOR PRODUCTION AFTER P0 FIXES.**

---

## 1. P0 Launch Blockers

(Full detail incl. files/complexity/time/verification in `PRODUCTION_BLOCKERS_REGISTER.md`.)

| ID | Blocker | Impact | Key evidence | Complexity | Est. |
|----|---------|--------|--------------|-----------|------|
| P0-1 | R2 creds absent from render.yaml | All uploads/downloads broken | `render.yaml` (no `OBJECT_STORAGE_*`); `storage.service.ts:258` | Low | 0.5–1d |
| P0-2 | Worker fails silently | Money-movement jobs stall unnoticed | `worker-entrypoint.ts:334` (log, no exit); no `healthCheckPath` | Low–Med | 1d |
| P0-3 | No monitoring/alerting/error tracking | Regressions/stalls invisible | `package.json` (no Sentry/OTel); `render.yaml` (no alerts) | Med | 2–3d |
| P0-4 | No verified backup/PITR | No recovery path for ledger-of-record | `render.yaml` db block (no backup keys) | Low–Med | 1d |
| P0-5 | Mobile won't compile | No shippable app | `flutter analyze`: `splash_screen.dart:45` undefined `onComplete` | Low | 0.5d |
| P0-6 | Subscription migration unrun on data | First prod migrate unproven | `20260612091000_subscription_durability/migration.sql` | Low | 0.5d |

**Aggregate P0 effort:** ~6–8 engineer-days; ~2 calendar weeks with verification and a dress rehearsal.

---

## 2. P1 Post-Launch Issues (≤30 days)

| ID | Issue | Risk | Operational | User | Revenue |
|----|-------|------|-------------|------|---------|
| P1-1 | Manual payout disbursement (`wallet.service.ts:1138`) | Med | Manual transfers + reconciliation | Slow payouts | Ops labor; reconciliation risk |
| P1-2 | Refunds not automated (`createRefund` zero call sites) | Med | Manual provider refunds | Slow money-back | Dispute-SLA risk |
| P1-3 | Wallet live multi-instance soak pending | Med | Residual concurrency edge | Rare | Low |
| P1-4 | LiveKit/R2 not boot-critical (silent degrade) | Low–Med | Misconfig surfaces on user action | Feature outage | Low |
| P1-5 | CI lacks server-test/migration gate (`local-baseline.yml` only) | Med | Regressions can merge | Indirect | Indirect |

---

## 3. P2 Technical Debt (no launch impact)

- **Backend:** vestigial no-op email/sms/push stubs + push worker (zero call sites); inert OTP path (`auth.service.ts:400`); payment status memory-primary/DB-mirrored (`payment.service.ts:326`).
- **Mobile:** 12 test-file errors + 7 lib warnings + 52 test deprecations (`flutter analyze`); uneven feature/screen depth.
- **Admin:** 6/11 surfaces still demo (revenue, reports, hospitals, rooms, support, verifications) — all labeled with `MockDataBanner`.
- **Infrastructure:** single `basic-256mb` Postgres, no read replica/autoscaling; `User.fcmToken` unused.
- **Security:** no automated dependency/secret scan in CI; R2/LiveKit creds unvalidated at boot.
- **Observability:** logs only, no metrics/traces/dashboards (until P0-3 lands).

---

## 4. Production Risk Matrix

| Risk | Level | Reasoning (source-grounded) |
|------|-------|------------------------------|
| Financial | **Medium** | Settlement/reversal/escrow idempotent and DB-authoritative (wallet authority + businessKey uniqueness); residual risk from **manual payouts/refunds** and **unproven live multi-instance soak**. |
| Security | **Medium** | Global JWT guard, argon2, fail-closed boot secrets, HMAC webhooks — strong. Offset by **no monitoring/alerting** and no CI security scan. |
| Compliance | **Medium–High** | Health data + payments; **no verified backup/PITR**, manual refund handling, and no audit-alerting raise data-governance exposure. |
| Infrastructure | **Medium** | Render config mostly complete with meaningful `/api/ready`; gaps: **R2 unwired, no backups, worker silent-fail, single DB**. |
| Operational | **High** | **Silent worker failure + zero alerting** is the dominant launch risk: money jobs can stall with no signal. |
| Reputational | **Medium** | A money/health app launching with manual payouts and no observability risks visible user-facing failures; architecture quality mitigates if P0s close. |

---

## 5. Launch-Day Runbook

See `LAUNCH_DAY_RUNBOOK.md` for the full T-14 → First-7-Days sequence, smoke tests, rollback criteria, and procedure. Summary cadence:
- **T-14:** close P0-1/2/3/4/5; provision providers; validate migration on snapshot (P0-6).
- **T-7:** dress-rehearsal deploy; live wallet soak; webhook round-trips; alert-routing test.
- **T-3:** freeze main; re-run all gates; document manual payout/refund runbooks.
- **T-1:** go/no-go sign-off; confirm all secrets present.
- **Launch:** pre-deploy snapshot → migrate (gated) → `/api/ready` green → smoke tests → real-money canary → gradual traffic.
- **First 24h / 7d:** reconciliation, dashboards, P1 burndown.

---

## 6. Infrastructure Verification

| Component | Status | Evidence |
|-----------|--------|----------|
| Render services (api/worker/scheduler) | **WARNING** | Defined correctly; worker/scheduler `pserv` lack health polling + silent-fail (`worker-entrypoint.ts:334`). |
| PostgreSQL | **WARNING** | Postgres 16 provisioned, migrate on predeploy; **no backup/PITR config**, single small instance. |
| Redis | **PASS** | `keyvalue`, `noeviction`, injected to all services; boot-critical. |
| BullMQ | **PASS** | Queues/workers/DLQ wired (`worker-entrypoint.ts`, `queue-contracts`). |
| WebSockets | **PASS** | Gateway + Redis pub/sub fanout, dedup, recovery (`realtime.gateway.ts`, `realtime-event.service.ts`). |
| Cloudflare R2 | **FAIL** | Provider set but credentials absent from `render.yaml` (P0-1). |
| LiveKit | **WARNING** | Fails closed at call (`livekit-token.service.ts:45`); creds `sync:false`, not boot-critical. |
| Environment variables | **WARNING** | Criticals fail-closed at boot (`runtime-env.ts:14-23`); R2/LiveKit silently optional. |
| Health checks | **PASS** (API) / **WARNING** (worker) | `/api/ready` checks PG/Redis/BullMQ/migrations → 503 (`health.controller.ts:23-44`); worker probe unpolled. |
| Monitoring | **FAIL** | No metrics/alerting/error tracking (P0-3). |
| Logging | **WARNING** | Structured stdout only; no drain/retention config. |
| Backups | **FAIL** | None verified (P0-4). |

---

## 7. Financial Safety Verification

| Area | Status | Evidence |
|------|--------|----------|
| Wallet balances | **PASS** | Durable authority: advisory lock + version CAS + non-negativity (`wallet-durable-balance-store.ts:276,294,304`). |
| Ledger integrity | **PASS** | businessKey-deterministic, `@unique` enforced; `assertLedgerIntegrity` on every mutation. |
| Escrow | **PASS** | Terminal-status guards + per-escrow locks + durable attempts (`protected-transactions.service.ts:513,782-864`). |
| Payment settlement | **PASS** | DB-leased webhook inbox prevents duplicate settlement (`payment.service.ts:943-1099`). |
| Refunds | **WARNING** | Internal ledger reversal idempotent; **provider `createRefund` never called** (manual). |
| Chargebacks | **WARNING** | Accounting idempotent (`alreadyRefunded` guard); provider-side money return manual. |
| Payouts | **WARNING** | Reservation durable + idempotent; **disbursement manual**, `paid` requires `providerReference` (`wallet.service.ts:1138`). |
| Reconciliation | **WARNING** | Reconciliation reports exist (`payment.service.ts`); manual payout/refund flows require disciplined daily reconciliation. |

No path found that creates money from settlement; the financial risks are **operational (manual flows)**, not arithmetic.

---

## 8. Mobile Launch Readiness

| Item | Status | Note |
|------|--------|------|
| Android build | **FAIL** | Blocked by `splash_screen.dart:45` compile error (P0-5). |
| iOS build | **FAIL** | Same compile error; store pipeline not evidenced. |
| Deep links | **UNVERIFIED** | Not inspected this audit. |
| Notifications | **PASS (client wired)** | Real `ApiClient`; backend inbox durable. |
| Authentication | **PASS (wired)** | `auth_repository.dart` against real endpoints. |
| Wallet flows | **PASS (wired)** | `wallet_repository.dart` hits live endpoints. |
| Consultation flows | **PARTIAL** | Repositories present; screen completeness uneven. |
| Escrow flows | **PARTIAL** | `protected_transactions` feature present; depth unverified. |

**Remaining issues:** 1 production compile error (P0-5); 12 test errors + 7 warnings + 52 deprecations; uneven screen completeness; deep-link/store pipeline unverified.

---

## 9. Admin Readiness

| Surface | Status | Evidence |
|---------|--------|----------|
| Moderation | **PASS (live)** | `fetchModerationCases` API. |
| Reports | **WARNING (demo, labeled)** | `ReportsService` sample + `MockDataBanner`. |
| Revenue | **WARNING (demo, labeled)** | Static `platformRevenue` + `MockDataBanner`. |
| Trust & Safety / Protected Transactions | **PASS (live)** | `fetchProtectedTransactions`/`fetchEscrow*`. |
| Support | **WARNING (demo, labeled)** | `EscalationSystem` sample + banner. |
| Verifications | **WARNING (demo, labeled)** | `pendingProfessionals` sample + banner. |

**Operational blind spots:** revenue/finance, reports, support, and hospital/verification queues are not yet backed by live data — operators cannot run these workflows from the admin until wired (P2). All are honestly labeled, so no risk of fabricated metrics being mistaken for real.

---

## 10. Investor Readiness

| Stage | Ready? | Rationale |
|-------|--------|-----------|
| Angel | **YES** | Demonstrable, architecturally serious platform; durable financial core with passing tests is a strong technical signal. |
| Friends & Family | **YES** | Same; pre-revenue technical-proof stage fits current maturity. |
| Seed | **CONDITIONAL** | Defensible after P0 closure + a staged controlled launch showing real settlements/payouts; manual payout/refund and missing observability are addressable narrative items, not dealbreakers. |
| Venture (Series A) | **NOT YET** | Requires automated payouts/refunds, live multi-instance soak, monitoring, backups, admin wired to live data, and demonstrated transaction volume/retention — none of which are proven today. |

---

## Final Verdict

### **2 — READY FOR PRODUCTION AFTER P0 FIXES**

**Justification (source-grounded):** The load-bearing systems are genuinely production-quality and independently re-verified this session — DB-authoritative wallet (`wallet-durable-balance-store.ts`), idempotent settlement/reversal (`payment.service.ts`, `protected-transactions.service.ts`), durable notifications, fail-closed boot validation (`runtime-env.ts`), 255/255 server tests, clean typecheck, valid Prisma schema. The blockers preventing launch (R2 unwired, silent worker failure, no monitoring, no verified backups, mobile compile error, unproven data-migration) are **bounded config/ops/integration tasks (~2 weeks)**, not architectural rework. It is therefore not "staging-only" (the path to production is clear and short) and not "ready now" (the P0s are real and money-/data-impacting). After the six P0s are closed and verified via the runbook, LifeNest can proceed to a controlled production launch.

---

*Read-only audit and planning. No code, tests, schema, infrastructure, or deployment was modified.*
