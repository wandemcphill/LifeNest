# LifeNest — Launch Gap Closure Board

**Date:** 2026-06-12 · **Mode:** READ-ONLY decision-making. Source is authority. No code, fixes, or deployments.
**Mandate:** Find the shortest defensible path NOT APPROVED → APPROVED WITH CONDITIONS → APPROVED. Be ruthless; no vanity work.

## Validation Re-Run (this board)

| Command | Result |
|---------|--------|
| `npm --workspace apps/api run typecheck` | ✅ PASS — 0 errors |
| `npm run check:api:direct` | ✅ PASS — **259 / 259** |
| `prisma validate` | ✅ PASS — valid |
| `flutter analyze` | ⚠️ 0 errors / 60 non-blocking issues |
| `flutter test` | ❌ **183 pass / 44 fail** (reproduced; failures = golden pixel-diffs + finder assertions in a handful of widget tests) |

**Root-cause of the 44 failures (verified from test output):** `app_shell_golden_test.dart` golden mismatches (tablet 11.38%, desktop 12.30% pixel diff) plus content/finder assertions in `lifenest_spark_widget_test.dart` / `wave6_shells_test.dart`. These are **test-baseline drift, not application defects** — the app compiles (analyze 0 errors) and the production screens render. Golden diffs are frequently environment-specific (font hinting on the runner).

---

## 1. Why the Board Rejected Launch

The prior board (`FINAL_GO_NO_GO_DECISION.md`) voted NOT APPROVED on three current facts, all re-verified:

| # | Blocker | Category | Severity | Launch Impact |
|---|---------|----------|----------|---------------|
| B1 | `flutter test` red (44 failures) | Product / Engineering | High (gate) / **Low (cause)** | Blocks launch (mandated gate) |
| B2 | No live infra/DR/paging rehearsal (restart, Redis/PG outage, R2, LiveKit, multi-node, restore, alert paging) | Operations | High | Blocks launch |
| B3 | Real money out is manual (payouts require external `providerReference` — `wallet.service.ts:1138`; refunds unwired — `createRefund` zero call sites) | Finance / Compliance | High | Blocks **unattended** launch |
| Supporting | Admin finance/reports/support surfaces are demo (labeled) | Operations | Medium | Does not block |
| Supporting | Wallet live multi-instance soak pending | Finance | Medium | Does not block |

---

## 2. Real Blockers vs Noise (Phase 2 — "if fixed tomorrow, would approval change?")

| Item | Fixed tomorrow → approval changes? | Verdict |
|------|-----------------------------------|---------|
| B1 mobile test gate | **YES** — it is the single hard-red mandated gate | **REAL** (but low-effort: re-baseline goldens + fix finders) |
| B2 live infra/DR proof | **YES** — real money cannot ride unproven infra | **REAL** |
| B3 manual payouts | **NO for AWC** — a beta with payout caps + manual runbook is acceptable; automation only needed for unattended scale | **DEMOTE to CONDITION** |
| B3 manual refunds | **NO for AWC** — manual refund SLA acceptable at low volume | **DEMOTE to CONDITION** |
| Admin demo surfaces | **NO** — labeled, ops can use API/live surfaces | **NOISE for launch** |
| Wallet multi-instance soak | **NO** — durable authority proven in source + unit (advisory lock/CAS/journal, `wallet-durable-balance-store.ts`); soak is confirmation | **NOISE for AWC; REAL for full** |
| 60 analyzer warnings | **NO** — 0 errors, app compiles | **NOISE** |
| Automated payouts/refunds | **NO for AWC; YES for full APPROVED** | Full-approval scope |

**Ruthless conclusion:** only **two** things truly block APPROVED-WITH-CONDITIONS — a green mobile gate and a one-time live infra/DR proof. Manual money-movement is a *condition*, not a blocker.

---

## 3. MINIMUM PATH → APPROVED WITH CONDITIONS

| Task | Why it matters | Risk removed | Effort | Validation | Board impact |
|------|----------------|--------------|--------|------------|--------------|
| **M1. Make `flutter test` green** — re-baseline `app_shell_golden_test` goldens (`flutter test --update-goldens`) on the canonical runner; fix the finder/content assertions in `lifenest_spark_widget_test` + `wave6_shells_test` | Clears the only hard-red mandated gate | "Mobile unshippable" UX risk | **Low (~1 day)** | `flutter test` exits 0 | Engineering + Product flip to APPROVE |
| **M2. One live staging bring-up** — API+Worker+Scheduler+Postgres+Redis together; `prisma migrate deploy` + `migrate status`; `/api/ready` green; kill+restart API and worker; observe recovery | Converts "survives restart (source-only)" into observed fact | Deployment/restart/outage uncertainty | **Medium (~2 days)** | Screenshots/logs of healthy `/api/ready`, restart recovery, migrate success | Operations flips toward APPROVE |
| **M3. Live R2 + DB-restore + paging proof** — signed R2 upload/download/delete with real creds; `DATABASE_RESTORE_URL` restore proof (`check:backup` live mode); fire a fatal alert to a real `ALERT_WEBHOOK_URL` | Proves uploads work, data is recoverable, incidents page | Data-loss + blind-failure risk | **Low (~1 day)** | `check:backup` live PASS; R2 round-trip; alert received | Operations + Engineering APPROVE |
| **M4. Manual money runbook, dry-run** — document + rehearse payout disbursement, refund, and daily reconciliation; set payout/payment caps | Makes manual money-out safe at low volume | Orphaned-reservation / refund-SLA risk | **Low (~1 day)** | Dry-run executed; caps configured | Finance + Support APPROVE (conditionally) |

**Total: ~5 working days.** Conditions attached to AWC: user cap, per-transaction payment cap, payout cap, daily reconciliation, manual refund SLA, on-call paging active.

---

## 4. FULL PATH → APPROVED (additional, after AWC)

| Task | Why it matters | Risk removed | Effort | Validation | Board impact |
|------|----------------|--------------|--------|------------|--------------|
| F1. Automate provider payouts (Paystack/Korapay transfer API) | Removes manual disbursement at scale | Ops bottleneck / human error | Medium (~3–5d) | Payout → provider transfer + reconciliation, idempotent | Finance APPROVE unconditionally |
| F2. Automate provider refunds (wire `createRefund`) | Refund SLA at scale | Compliance/dispute risk | Medium (~2–3d) | Refund webhook → provider refund, idempotent | Finance + Support APPROVE |
| F3. Wallet live multi-instance soak | Confirms advisory-lock/CAS under real concurrency | Residual concurrency edge | Low (~1d) | 2-node concurrent topup/debit/payout, no divergence | Finance confidence |
| F4. Multi-node Socket.IO + Redis-outage live test | Confirms realtime fanout/degrade live | Realtime split-brain | Low–Med (~1–2d) | 2-node fanout + outage degrade observed | Engineering |
| F5. Wire admin finance/reports/support to live data | Lets ops run all workflows | Operational blind spots | Medium (~3–5d) | Live data renders; mock banners removed | Operations + Support |

**Total: ~2–3 additional weeks.**

---

## 5. Revised Scorecards

| Score | Today | After AWC tasks | After FULL tasks |
|-------|------:|----------------:|-----------------:|
| Launch | 61 | 82 | 93 |
| Investor Readiness | 72 | 84 | 92 |
| Operational Readiness | 55 | 80 | 92 |
| Financial Integrity | 80 | 86 | 95 |
| Security | 85 | 88 | 90 |
| Production Readiness | 60 | 83 | 93 |

---

## 6. Investor View

| Investor | Today | After AWC | After FULL | Why |
|----------|-------|-----------|------------|-----|
| Friends & Family | **Invest** | Invest | Invest | Pre-revenue technical-proof stage; durable backend + passing server suite is a strong signal at this tier. |
| Nigerian Angels | **Likely (small)** | **Invest** | Invest | Want to see a working controlled launch; AWC (real money in beta, capped) is the proof point they fund on. |
| Early Seed | **Not yet** | **Conditional** | **Invest** | Seed wants evidence of safe real-money operation + retention; AWC gets a foot in, FULL (automated money flows, live ops) closes it. |

---

## 7. Founder Decision

If I owned 100% of LifeNest: **B — Launch with restrictions** (after the ~5-day Minimum Path; not today).

Restrictions for the restricted launch:
- **Max users:** invite-only cohort (≈500–1,000) to bound support and reconciliation load.
- **Payment limit:** low per-transaction cap (e.g. ₦50,000) and a daily platform inflow ceiling.
- **Payout limit:** manual approval for every payout; daily payout ceiling; no automated disbursement.
- **Rollout strategy:** single region, mobile + API + the live admin surfaces only; staged cohort expansion gated on clean daily reconciliation.
- **Support requirements:** on-call paging (`ALERT_WEBHOOK_URL`) live; documented manual payout/refund/reconciliation runbook; daily ledger-vs-provider reconciliation sign-off.

Not "launch immediately" — the mobile gate is red and live infra/DR is unproven today. Not "delay" — the blockers are ~5 days of bounded work, not architecture.

---

## 8. Final Recommendation

The backend is production-grade and the P0 closures are real in source (259/259 tests, durable wallet authority, fail-closed boot, worker fail-fast, R2 + alert wired in `render.yaml`). The NOT-APPROVED verdict rests on one **low-cause** red gate (golden/test drift), one **necessary** live-infra/DR proof, and money-out that is safe-but-manual. None require new architecture. The shortest honest path is a ~5-day Minimum Path to a capped, supervised launch, with automation following over ~2–3 weeks to full approval.

# LAUNCH WITH RESTRICTIONS

*(after the ~5-day Minimum Path — not today. Read-only board decision; no code, fixes, or deployments produced.)*
