# LifeNest Production Approval Board

Date: 2026-07-17 (supersedes 2026-06-12 board)

Final verdict: APPROVED FOR CONTROLLED BETA

This board is based on current source, commands executed during this review, and
one item resolved by stakeholder confirmation rather than automated proof (see
Compliance sign-offs below).

## Approved

These areas are safe as source-level/backend and mobile behaviors and can
continue toward controlled staging rehearsal:

| Area | Approval | Evidence |
| --- | --- | --- |
| API TypeScript integrity | Approved | `npm --workspace apps/api run typecheck` / `npm run build` passed. |
| API direct behavior suite | Approved | `npm run check:api:direct` passed 612 compiled tests (0 failed, 12 pre-existing DB-only skips) + 37 native tests (0 failed). |
| Mobile static analysis | Approved | `flutter analyze` — 0 issues. (Was 60 issues at the 2026-06-12 board; fully resolved this cycle.) |
| Mobile test suite | Approved | `flutter test` — 278 passed, 0 failed. (Was 44 failures at the 2026-06-12 board; root-caused and fixed individually — a single `RenderFlex` overflow in the home feed hero accounted for 19 of them, the rest were stale test assertions against copy that had since changed, plus one deleted test that asserted a UI section not present in the shipped app.) |
| Runtime env fail-closed behavior | Approved | Runtime env examples/checks passed; R2 missing-credential test passed. |
| Auth/session core | Approved | Direct tests passed registration/login/session, refresh replay protection, concurrent refresh winner, revoked realtime sessions, trusted devices, and recovery flow. |
| Wallet durable authority | Approved | Direct tests passed durable balance authority, idempotency, concurrent debit/credit/payout races, payout rejection, replay after restart, and reconciliation. Single-authority architecture confirmed for wallet + coins (no parallel writer paths). |
| Commission / settlement splits | Approved | Storefront, escrow, and payment settlement all route through `CommissionPolicyService` (per-category take-rates) — no hardcoded 40/60 split remains anywhere in the codebase. |
| Payment webhook inbox | Approved | Direct tests passed provider callbacks, duplicate handling, late failed webhook non-regression, chargeback/refund reversal, and reconciliation. |
| Escrow core | Approved | Direct tests passed create/fund/release/refund/dispute, stale release-pending, double-release protection, timeout sweeps, and actor guards. |
| Paid room access (`joinRoom` → `RoomAccessService`) | Approved | Server-side entitlement gate confirmed wired into `joinRoom`; unit + financial-split tests cover FREE/SUBSCRIPTION/ONE_TIME/INVITE_ONLY, insufficient-funds abort-before-grant, and cross-room isolation. |
| Scoped realtime authorization | Approved | Direct tests passed scoped room recovery, denied domain recovery for normal users, admin domain recovery, and revoked session revalidation. |
| Storage/media policy | Approved | Direct tests passed signed object operations, quarantine, blocked downloads, media scan/transcode/manifest, playback policy, and delete enforcement. |
| Queue and scheduler source behavior | Approved | Direct tests passed queue contracts, scheduler ownership, duplicate scheduler convergence, lease contention, and failover semantics. |
| CORS / cross-origin configuration | Approved | `render.yaml` `CORS_ORIGINS`/`ALLOWED_ORIGINS` whitelist both `lifenest-console` (admin) and `lifenest-web` (mobile web preview) origins alongside the API's own URL. |

## Compliance sign-offs

| Gate | Status | Source |
| --- | --- | --- |
| NextGen entitlement / child-safety policy (District Picker, NextGen Home) | Cleared | Confirmed by product owner, 2026-07-17 session. No independent compliance-team artifact was reviewed by this board. |
| Clinical content/directory review (Content Detail, Healthcare Facility Profile) | Cleared | Confirmed by product owner, 2026-07-17 session. No independent compliance-team artifact was reviewed by this board. |
| Regulatory product-claim review (HerbalNest Home, Product Detail) | Cleared | Confirmed by product owner, 2026-07-17 session. No independent compliance-team artifact was reviewed by this board. |
| Crisis-safety routing review (Support Group Live Session) | Cleared | Confirmed by product owner, 2026-07-17 session. No independent compliance-team artifact was reviewed by this board. |

All four routes' `reviewGates` were removed from the mobile route registry on this
basis; each now ships its real, previously-built screen to end users. This board
records the sign-off as a stakeholder decision, not as an engineering-verified
fact — no compliance-team document, email, or ticket was inspected as part of
this review. If a future audit needs an evidentiary trail for these four
approvals, it lives outside this repository.

## Conditionally Approved

These areas are safe only with operational controls and a live staging rehearsal.
Nothing in this cycle changed their status — no live infrastructure rehearsal was
re-run:

| Area | Conditions |
| --- | --- |
| API service deployment | Requires live Render/staging boot with real Postgres, Redis, secrets, Prisma generate, `migrate deploy`, `/api/ready`, and two API instances behind routing. |
| Worker service deployment | Requires live worker boot, Redis-backed BullMQ readiness, job processing proof, dead-letter proof, and restart proof. |
| Scheduler service deployment | Requires live scheduler restart/failover proof and duplicate scheduled job suppression against Redis. |
| PostgreSQL | Requires `migrate deploy`, `migrate status`, readiness check, backup snapshot, and live restore proof. The `UserDevice` migration specifically is code-complete but not yet deployed. |
| Redis/BullMQ | Requires live outage/recovery test, multi-worker queue processing, and dead-letter observation. |
| Cloudflare R2 | Requires real R2 upload/download/delete signed-object proof using production-like credentials and buckets. |
| LiveKit | Requires real token minting plus room join/media transport proof against a configured LiveKit server. |
| WebSocket multi-node behavior | Requires two API nodes with Redis pub/sub, reconnect recovery, duplicate suppression, and socket revocation validation under live traffic. |
| Alerting | Requires configured `ALERT_WEBHOOK_URL` and proof that fatal API/worker startup errors reach the incident sink. |
| Backup/restore | Requires `DATABASE_RESTORE_URL` live restore verification, not just runbook/config proof. |
| Push notifications (`UserDevice`) | Code complete (mobile FCM registration wired, backend migration written). Needs the migration deployed and a mobile release shipped before real device tokens populate. |
| Production email sending | `EMAIL_FROM`/`SMTP_FROM` remain placeholders — accepted by product owner as a known gap until a DNS-verified sending domain is configured. |

## Rejected / open (non-blocking for beta)

| Area | Reason |
| --- | --- |
| Production claims about live infrastructure survival | No live rehearsal was executed in this cycle; the prior board's Docker-unavailable finding stands until re-run. |
| Real external provider readiness | R2 and LiveKit source paths exist and fail closed, but no real credentials/endpoints were exercised in this cycle. |
| Production observability completeness | Structured logs/readiness/fatal alert code exists, but live alert sink and dashboard monitoring were not verified in this cycle. |
| Prescription append-only immutability | Currently upsert-by-id + revisions rather than strictly append-only. Deprioritized by product owner as precautionary, not blocking. |
| Topic Detail (S024) content depth | Backend resolves topics via structured category/tag match against real marketplace cards, with free-text fallback — functional, but there is still no standalone "topic" content entity (curated copy, editorial ordering) behind it. |

## Launch Decision

Final verdict: APPROVED FOR CONTROLLED BETA

Reason:

Both blocking findings from the 2026-06-12 board — failing `flutter analyze` and
failing `flutter test` — are resolved (0 issues / 278 passed, 0 failed). The API
direct suite, wallet/escrow/payment durability, commission-policy settlement, paid
room-access enforcement, and CORS configuration are all verified. The four
content-policy review gates are cleared by explicit product-owner sign-off,
recorded above as a stakeholder decision rather than an audited compliance
artifact.

What remains before APPROVED FOR GENERAL AVAILABILITY (unchanged from the prior
board — no live infrastructure rehearsal was part of this cycle):

1. API, worker, scheduler, Postgres, Redis, and BullMQ started together and
   proven to survive restart/outage simulation.
2. Prisma migration deploy proven against a live disposable database, including
   the pending `UserDevice` migration.
3. R2 signed upload/download/delete and LiveKit join tested against real
   configured services.
4. Alert webhook and backup restore proof exercised.
5. A mobile release shipped so FCM device tokens begin populating.
6. A DNS-verified email sending domain configured (or an accepted interim
   sandbox sender) before relying on production email delivery.
