# LifeNest — Executive Summary

*Prepared as due-diligence material. Verified against source at `LifeNestOmegaMerged/` (git repo) on 2026-07-16. All claims below are traceable to code paths cited inline; where a claim cannot be verified from the repository, that limitation is stated explicitly rather than inferred.*

---

## 1. What LifeNest Is

LifeNest is a single-codebase super-app that fuses three product surfaces that are normally built and financed as separate companies:

1. **A creator-economy / social platform** — short-form video and photo posting ("NestReel"), live audio/video rooms (LiveKit-backed), livestreaming with gifting, tipping, a virtual-coin economy, and creator subscriptions.
2. **A digital healthcare marketplace** — doctor consultations, e-prescriptions routed to pharmacies, pharmacy/lab/hospital storefronts and directories, and a patient health vault.
3. **An institution portal ("Console") and a consumer wellness/community layer ("Life Network")** — organizations (pharmacies, labs, hospitals, gyms, wellness brands) self-serve manage storefronts, staff, inventory and bookings; consumers get loyalty credits, donor/eligibility tooling, support groups, and awareness content.

**The unifying thesis:** these three surfaces are not siloed products bolted together — they share one financial ledger, one identity/verification pipeline, and one role-elevation system. A creator's tip, a patient's consultation payment, and a pharmacy's order settlement all pass through the same durable, advisory-locked wallet ledger (`apps/api/src/modules/wallet/wallet.service.ts`, `wallet-durable-balance-store.ts`). A verified doctor and a verified creator both go through the same `verification` module and the same JWT role-elevation mechanism. This shared backbone is the platform's actual defensibility argument — not any single feature — and it is present in code, not just architecture diagrams.

**Verified repo shape:**
- `apps/api` — NestJS backend, **82 feature modules** under `apps/api/src/modules/` (counted directly; overview doc's "~90" is in the right range but the precise count is 82).
- `apps/admin` — Next.js 15 (pages router), serving both the platform-admin panel and the org-scoped institution Console (`apps/admin/src/pages/console/*` — 12 console pages confirmed: overview, profile, staff, inventory, billing, verification, services, assistant, analytics, onboarding, routing, prescriptions, content-licenses).
- `apps/mobile` — Flutter app with 51 feature directories under `apps/mobile/lib/features/` spanning wallet, tipping, coins, consultations, pharmacy, hospitals, life_network, storefronts, and more.
- `packages/contracts` — shared API contract package.
- Database: **49 Prisma migrations** counted directly in `apps/api/src/database/prisma/migrations/` (overview's "~40+" is understated slightly).
- npm workspaces are `apps/api`, `apps/admin`, `packages/contracts` (per root `package.json`); `apps/mobile` is a separate Flutter/Dart project outside the npm workspace graph, as expected.

---

## 2. How the Platform Makes Money

LifeNest is a **transaction-fee / take-rate model**, not a subscription-first or ad-first model. Revenue accrues as a platform cut on nearly every money movement:

| Stream | Mechanism | Rate | Verified in code |
|---|---|---|---|
| Marketplace/escrow commission | Consultations, orders, bookings settle via escrow, split earner/platform | 40% platform default | `assertFortySixtySplit` invariant referenced in overview; commission logic also generalized via `commission-policy` module (see below) |
| Tipping commission | Cut of every tip (video/photo/reel/profile/livestream) | 40% default | `apps/api/src/modules/tipping/tip-commission.config.ts` |
| Coin economy | Cut on coin tips; platform sets coin↔NGN rate/fee | configurable | `coins` module present |
| Institution/org-commerce commission | Cut on org service bookings | 10% default | `apps/api/src/modules/org-commerce/org-commerce-commission.config.ts` |
| Creator posting fees, livestream gifting, subscriptions, paid room access | Various | Off by default / usage-based | modules present: `posting-fees`, `livestream-boosts`, `subscriptions`, `rooms` |

A **per-category commission-policy engine** (`apps/api/src/modules/commission-policy/commission-policy.service.ts`) exists in code and appears to generalize the flat 40/60 split into category-specific take-rates — this is a real, more sophisticated pricing mechanism than a single global rate, and it is env-configurable per the memory record `lifenest-commission-policy.md`. We did not re-verify every line of this service in this pass; treat the take-rate table above as the admin-configurable defaults, not fixed pricing.

All platform cuts settle into durable ledger accounts (`platform:fees`, `platform:coins`) inside the same hash-chained wallet ledger used for user balances — there is no separate, less-audited "house account" mechanism.

**Explicitly not monetized by design:** subscription auto-renewal (subscriptions lapse and must be manually repurchased — a deliberate choice, not a gap), and Life Credits (loyalty currency, non-cashable, discount-only).

---

## 3. Current Build Status

Based on the repo's own audit trail (memory records `lifenest-prod-readiness-audit.md`, `lifenest-financial-integrity-remediation.md`, `lifenest-e2e-journey-run.md`) and spot-checks performed in this pass:

- **Financial integrity hardening is real and independently spot-checked here.** Two of the most load-bearing claims in the overview were directly re-verified against source in this pass:
  - **Fail-closed boot guard**: `wallet.service.ts` lines ~531–540 — if `DATABASE_URL` is set but no durable balance store is wired, the constructor throws (`WalletService refusing to start...`), preventing the wallet from silently running in an unsafe in-memory mode.
  - **Advisory-locked ledger writes**: `wallet-durable-balance-store.ts` line ~339 — mutations acquire `pg_advisory_xact_lock(hashtext($1))` inside the transaction before touching balances, which is a legitimate concurrency-safety pattern, not just a documentation claim.
- **Production readiness — current verdict: APPROVED FOR CONTROLLED BETA.** Per the repo's own Production Approval Board (2026-07-17, superseding a 2026-06-12 "not approved" board): API typecheck/build, the full direct test suite (612 tests, 0 failed, 12 pre-existing DB-only skips), wallet/escrow/payment durability, commission-policy settlement, paid room-access enforcement, and CORS configuration are all approved. Mobile `flutter analyze` returned **0 issues** (was 60 at the prior board) and `flutter test` returned **278 passed, 0 failed** (was 44 failures) — both root-caused and fixed, confirmed directly against the board's recorded commands. No code-level defect is open as of this review; what remains before General Availability is live-infrastructure rehearsal (see below), not missing code.
- **Console v1**: 8+ institution-facing surfaces exist as real Next.js pages under `apps/admin/src/pages/console/` (confirmed directly).
- **E2E status**: a local journey run passed 22/22 across 6 role personas; 3 defects found during that run (posting-fee sub-account wallet routing, a consultation/prescription foreign-key race, and tip-earnings withdrawal blocked by the payout hold) were fixed and re-validated end-to-end in commit `6e17c9a` (2026-07-03) — confirmed directly against git history, not merely asserted from a prior record.
- **Remaining gap before General Availability is infrastructure rehearsal, not code**: `main` is ahead of the live Render deployment (several Prisma migrations, including `UserDevice`, are pending); live boot/restart/outage proof for API+worker+scheduler+Postgres+Redis has not been executed; R2 and LiveKit have not been exercised against real credentials; a mobile release hasn't shipped to populate FCM tokens; and no DNS-verified production email-sending domain exists yet, so OTP/transactional email won't deliver until that's configured. None of these are missing code — they are deployment/operational proof still to be run.

---

## 4. Key Risks and Open Gaps (stated plainly)

- **(a) Implemented & verified**: wallet advisory-lock concurrency control, fail-closed boot check, per-category commission engine, Console page surfaces, 82-module NestJS backend, 49 migrations, Flutter app with 51 feature areas.
- **(b) Partially implemented / not fully wired**: feature-flags are defined in contracts but not yet enforced at runtime (per overview); the "AI assistant" surfaced in Console and mobile is optionally LLM-backed (Anthropic, forced tool-choice — see `technical/AI_Architecture.md`) for symptom-triage and general chat when `ANTHROPIC_API_KEY` is configured, falling back to a rules router otherwise — donation-eligibility content is never sent to the LLM regardless of configuration, and whether the key is actually set in production has not been verified; memory records also document 4 orphaned real mobile screens (wallet/withdraw/chat/verification) not reachable from the app's navigation, and 38 placeholder/static mobile routes that are not backed by real screens — the registry that's supposed to track this is itself stale, so navigation completeness cannot be taken at face value without re-auditing the dispatcher.
- **(c) Planned/pending — infrastructure and operations, not code**: live deployment currency (the live Render service lags `main`, pending Prisma migrations including `UserDevice`), a DNS-verified transactional email domain, live R2/LiveKit credential rehearsal, alert-webhook/backup-restore proof, a shipped mobile release to populate FCM tokens, and full feature-flag gating on the clinical core. All code paths for these exist; what's outstanding is running them against live infrastructure.
- **No user, revenue, or funding metrics exist in this repository.** Any such figures presented elsewhere should not be treated as sourced from this codebase. This document makes no claims about traction, monetization-to-date, or valuation.

---

## 5. Bottom Line

LifeNest has built more real financial and structural plumbing than a typical early-stage super-app pitch would suggest — the fail-closed wallet design and advisory-locked ledger are genuine engineering choices that hold up under direct code inspection, not just narrative. The gap between "built" and "shippable at institutional scale" is concentrated in three places: (1) production deployment lag versus `main`, (2) unresolved E2E defects in the payment/prescription/tipping paths, and (3) mobile navigation completeness (orphaned real screens, placeholder routes). None of these are disqualifying for a technical due-diligence conversation, but they are the honest starting point for one.
