# LifeNest — Launch-Day Runbook

**Date:** 2026-06-12 · **Scope:** Render production (API ×2, Worker ×2, Scheduler ×1, Postgres 16, Redis) + Cloudflare R2 + LiveKit + Paystack + Korapay.
**Precondition:** All P0 blockers in `PRODUCTION_BLOCKERS_REGISTER.md` closed and verified.

Owners: **REL** = release eng · **FIN** = finance/payments · **OPS** = on-call/infra · **MOB** = mobile · **QA** = verification.

---

## T-14 Days
- **REL** Close P0-1 (R2 secrets in render.yaml) and P0-3 (error tracking + alerting + log drain wired).
- **OPS** Confirm and document Postgres backup/PITR (P0-4); execute a test restore to a scratch DB.
- **REL** Fix P0-2: worker exits non-zero on terminal not-ready; add worker liveness alert.
- **MOB** Fix P0-5 (`splash_screen.dart:45`); get `flutter analyze` error-clean; stand up store build pipeline.
- **FIN** Provision live Paystack + Korapay accounts; configure webhook URLs to `/api/payments/webhooks/:provider`.
- **QA** Run P0-6: subscription migration on a production-like snapshot; verify field mapping + row counts.

## T-7 Days
- **REL** Full dress-rehearsal deploy to a prod-clone: `prisma migrate deploy` from empty + from seeded snapshot.
- **OPS** Live 2-instance wallet soak on real Postgres (concurrent topup/debit/payout race) — closes P1-3 early.
- **FIN** End-to-end sandbox: Paystack + Korapay webhook signature round-trip → single settlement (replay → no double).
- **QA** Execute the full smoke-test suite (below) against the prod-clone.
- **OPS** Verify alert routing/on-call schedule; trigger synthetic error + health failure → confirm paging.

## T-3 Days
- **REL** Freeze `main`; only blocker fixes merge.
- **REL** Re-run `typecheck`, `check:api:direct` (expect 255/255), `prisma validate`.
- **FIN** Document manual payout + manual refund runbooks (P1-1, P1-2) with reconciliation steps.
- **OPS** Confirm all Render secrets present: Paystack ×3, Korapay ×3, LiveKit ×3, R2 ×6 (see register).
- **MOB** Submit store builds for review (if mobile is in scope of this launch).

## T-1 Day
- **REL** Final go/no-go review against this runbook; sign-off from REL/FIN/OPS.
- **OPS** Scale check: Redis `noeviction`, DB connection limits vs. `numInstances`.
- **OPS** Confirm `/api/ready` is the Render health path and returns 200 on the prod-clone.
- **REL** Stage the production deploy commit; do not trigger.

## Launch Day
1. **OPS** Snapshot Postgres immediately pre-deploy.
2. **REL** Trigger deploy → `render:predeploy:prisma` runs `prisma validate && prisma migrate deploy`. **Gate:** migrate must succeed or abort.
3. **OPS** Watch `/api/ready` → all checks `healthy` (Postgres, prismaMigrations, Redis, BullMQ).
4. **OPS** Confirm worker + scheduler started ready (post-P0-2: not-ready now exits/alerts).
5. **QA** Run launch smoke tests (below) in order; **halt on any FAIL**.
6. **FIN** Live low-value real-money canary: ₦100 topup via Paystack + via Korapay → settlement recorded once each.
7. **REL** Open traffic gradually; monitor 5xx, webhook acceptance, queue depth.

## First 24 Hours
- **OPS** Watch dashboards: 5xx rate, webhook accept/duplicate ratio, BullMQ queue depth + DLQ, DB CPU/connections, Redis memory.
- **FIN** Reconcile every settlement against provider dashboard; confirm zero duplicate/zero orphaned.
- **OPS** Confirm no `worker.not_ready` events; confirm scheduler enqueues run.
- **REL** Hold a rollback trigger: re-deploy previous build + restore pre-deploy snapshot if ledger anomaly detected.

## First 7 Days
- **FIN** Daily reconciliation: wallet ledger vs. provider settlements vs. manual payouts (P1-1).
- **OPS** Review error-tracker for new signatures; tune alert thresholds.
- **REL** Begin P1 burndown: automate payouts (P1-1), automate refunds (P1-2), add CI test gate (P1-5).
- **QA** Verify notification durability across an API restart in production (inbox + unread count persist).

---

## Launch Smoke Tests (halt-on-fail, in order)
1. `GET /api/ready` → 200, all checks healthy.
2. Register + login (JWT issued; argon2 hashing).
3. Paystack webhook signature round-trip (sandbox) → one settlement; replay → suppressed.
4. Korapay webhook signature round-trip → one settlement; replay → suppressed.
5. Wallet topup → balance reflects.
6. Concurrent debit from 2 instances → exactly one succeeds, no negative balance.
7. Escrow create → release (idempotent on retry).
8. Notification create → inbox + unread count + realtime push; reconnect `realtime:recover` replays.
9. **R2 signed upload + private download** (highest-risk pre-fix path).
10. Payout request → ledger reservation; execute manual disbursement runbook; mark paid with `providerReference`.
11. Refund/chargeback webhook → escrow `refunded` once (replay → `alreadyRefunded`).

## Rollback Criteria (any one → roll back)
- Ledger/settlement duplication or orphaned reservation detected.
- `prisma migrate deploy` failure.
- Sustained 5xx > 2% or `/api/ready` degraded > 5 min.
- `worker.not_ready` or queue DLQ growth without drain.

## Rollback Procedure
1. Re-deploy previous known-good build (Render rollback).
2. If schema changed destructively, restore the pre-deploy Postgres snapshot.
3. Pause payment webhooks at provider if settlement integrity is in doubt.
4. Post-mortem before re-attempt.
