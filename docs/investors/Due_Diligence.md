# LifeNest — Due Diligence Package (Draft)

Purpose: a structured checklist for institutional/strategic reviewers. Each item states what's verifiable from the repo (`C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged`), with citations, versus what is not evidenced and must come from the founders directly. Do not treat silence on an item as a negative signal or a positive one — it means "ask the founders."

---

## A. Legal / Corporate

**Not in repo — flag for founders.** No incorporation documents, cap table, shareholder agreements, IP assignment agreements, employment contracts, or corporate structure information exist in this codebase. Diligence items to request directly from founders:
- Certificate of incorporation / entity type and jurisdiction.
- Cap table and prior funding history (if any).
- IP assignment agreements from all contributors (relevant given the single-author commit history — see §E).
- Any existing SAFEs, notes, or side letters.

## B. Financial

**No revenue data exists yet — flag.** There is no billing/revenue-recognition ledger, no payment-processor statements, and no historical GMV/MRR figures anywhere in the repo. What *does* exist:
- A live, code-enforced take-rate monetization model (see `LIFENEST_OVERVIEW.md` §2) — the mechanism to earn revenue is built, but it has not yet been run against real transaction volume per any evidence in this repo.
- A forward-looking financial model in `docs/investor/LifeNest_Investor_Pitch_Assumptions.md` (Year 5 projections: USD 31.5M revenue, USD 190M GMV, 2.6M MAU) — this is a planning assumption dated June 2026, not an actual or audited result. Treat it as a model output, not traction.

Request directly from founders: actual bank/processor statements (if any pilot transactions have occurred outside this repo), burn rate, runway, and any existing financial audits.

## C. Technical

Repo-verified, with reproducible checks:

- **Architecture**: monorepo — `apps/api` (NestJS, ~90 feature modules), `apps/admin` (Next.js 15, pages router — platform admin + institution Console), `apps/mobile` (Flutter), `packages/contracts` (shared route/DTO contracts). Postgres via Prisma (~40+ migrations at `apps/api/src/database/prisma/schema.prisma`), Redis/BullMQ, LiveKit realtime, Paystack + Korapay payments. (`LIFENEST_OVERVIEW.md` §1)
- **Validation gates** (run these yourself to verify):
  - `npm run typecheck` — API workspace TypeScript typecheck.
  - `npm run check:api:direct` — direct API test runner (`scripts/run-api-direct-tests.mjs`).
  - `npm run check:hardening` — production hardening checks; per `docs/PRODUCTION_SECURITY_SWEEP.md` (2026-06-04), this passed and verified auth public-registration boundary, sensitive-observability guard coverage, payment-observability guard coverage, search hardening, queue-transition hardening, media storage policy, deployment/contract drift documentation.
  - `npm run check:runtime-env` — passed per the same sweep.
  - `prisma validate` — schema validation.
  - Dozens of additional `check:*` gates exist in `package.json` (canon, baseline, smoke, mobile-contract-parity, phase1 acceptance, infra config, backup/restore, subscription migration, dependency health, docker build/compose, wallet Postgres concurrency IT, Flutter analyze, mobile UI goldens, etc.) — see `package.json` scripts block for the full list.
- **Migrations**: ~40+ Prisma migrations tracked under `apps/api/src/database/prisma/`. `render:predeploy:prisma` runs `prisma validate` + `prisma migrate deploy` as a release gate.
- **CI/release gates**: `npm run check` / `npm run check:strict` aggregate the check suite (`scripts/run-checks.mjs`); `render:build:api` / `render:build:console` define the Render build pipeline; `.github` workflows exist in-repo (not independently re-verified in this pass — recommend reviewers inspect `.github/workflows/` directly).
- **Development velocity**: `git log --oneline` on the live repo returns 162 total commits, spanning 2026-06-05 to 2026-07-16 (all 162 fall within the last 90 days — i.e., this is the entire visible history, not a recent burst against a longer quiet base). Commit messages show a mix of feature work, bug fixes, and audit-driven remediation (e.g., "Fix all remaining pre-existing mobile test failures", "Remove all 7 review gates per explicit request", "Wire ... closing out the app-gap audit").
- **Current status: APPROVED FOR CONTROLLED BETA** per the repo's own Production Approval Board (2026-07-17, superseding a 2026-06-12 "not approved" board). All code-level gates pass: API typecheck/build, the direct test suite (612 tests, 0 failed, 12 pre-existing DB-only skips), wallet/escrow/payment durability, commission-policy settlement, paid room-access enforcement, and CORS configuration (`render.yaml` `CORS_ORIGINS`/`ALLOWED_ORIGINS` now whitelist the real admin and mobile-web-preview origins, not placeholders). Mobile `flutter analyze`: 0 issues (was 60). `flutter test`: 278 passed, 0 failed (was 44 failures).
- **Known infrastructure gaps** (not code — live rehearsal/operational proof not yet run):
  - Deploy lag — `main` is ahead of the live Render API; several pending migrations (including `UserDevice`) need `prisma migrate deploy` before new Console/economy endpoints work in production.
  - No production email-sending domain yet — OTP/transactional email won't deliver until DNS-verified.
  - No live boot/restart/outage rehearsal has been run for API+worker+scheduler+Postgres+Redis together.
  - R2 and LiveKit have not been exercised against real production-like credentials.
  - Alert-webhook and backup/restore proof have not been exercised live.
  - Feature flags are enforced on Life Network/Console-adjacent surfaces but not yet on the clinical core (consultations, prescriptions, lab orders, pharmacy verification).
  - Firebase/push notification credentials are deploy-pending (`sync:false` in `render.yaml`); a mobile release hasn't shipped to populate real FCM tokens.

## D. Product

Repo-verified feature completeness (see `10-investment-deck.md` §3 for the full table):
- Creator economy: NestReel (video/photo/reel), LiveKit rooms, livestreaming + gifting, tipping, coins, subscriptions, feeds/discovery — all 16 monetization build phases marked complete (`LIFENEST_OVERVIEW.md` §6).
- Healthcare marketplace: consultations, prescriptions, pharmacy storefronts, labs/hospitals/appointments, health vault, professional verification with automatic role elevation.
- Institution Console: all 8 org-scoped surfaces live (overview, profile/branches, staff/seats, inventory+alerts, billing/plan, verification, service listings/analytics, AI setup copilot); consumer booking flow shipped.
- Platform admin: monetization panel, payments-ops, audit log, security signals, analytics.
- E2E: local journey passes 22/22 across all 6 role personas; 3 defects found during that run (posting-fee sub-account routing, a prescription foreign-key race, tip-earnings withdrawal blocked by the payout hold) were fixed and re-validated end-to-end in commit `6e17c9a` (2026-07-03) — confirmed against git history, not merely asserted.

Not verified in this pass: live production-infrastructure behavior (see infrastructure gaps above), load/scale testing beyond what's documented in `docs/THREAD_G4B_LIVE_TURBULENCE_CERTIFICATION.md`, `docs/CHAOS_CERTIFICATION.md`, and related thread reports (reviewers should read those directly rather than rely on this summary).

## E. Team

**Not evidenced in repo — flag.** `git log --format='%an'` on the live repository shows 162 commits attributed to one author identity ("Omotunde Oni") and 1 commit attributed to a second identity ("Mastermcphill"). This is evidence about *commit authorship in this repo over roughly a six-week window*, not a statement about the company's actual employee count, contractor arrangements, or advisory bench — the founders may have team members who don't commit code, or code history elsewhere. Request headcount, roles, and relevant background directly.

## F. Regulatory

*(General knowledge — external, not repo-verified. LifeNest operates in health data and fintech-adjacent categories in Nigeria, which typically implicate:)*
- **NDPR (Nigeria Data Protection Regulation)** and the Nigeria Data Protection Act 2023 — governs handling of personal and health data.
- **CBN (Central Bank of Nigeria) licensing regimes** for payment processing/aggregation — LifeNest integrates with licensed PSPs (Paystack, Korapay) rather than appearing to hold its own CBN license based on repo evidence, but this must be confirmed with founders.
- **Nigerian health regulatory bodies** (e.g., MDCN for practitioners, PCN for pharmacies) — the platform's "professional verification" pipeline (`LIFENEST_OVERVIEW.md` §5) elevates roles on "verification approval," but the repo does not evidence *what* underlying credential-verification process or third-party registry check backs that approval (manual review vs. API integration vs. document upload only). This should be confirmed directly.

**The repo does not contain any evidence of NDPR registration, data protection impact assessments, CBN correspondence, or health-regulator certifications.** Absence of evidence is not evidence of absence, but it also cannot be presented as compliance — this must be confirmed with the founders and, ideally, with supporting documentation before closing.

## G. Security

Reference: `docs/PRODUCTION_SECURITY_SWEEP.md` (dated 2026-06-04, audit-only pass, no runtime changes made during the sweep). Key findings from that document:
- **No direct runtime authentication bypass found.** Global auth enforced via `APP_GUARD` in `apps/api/src/app.module.ts:94-110`; `GlobalAuthGuard` only skips auth for `@Public()` handlers and `OPTIONS` requests.
- **Two `MUST_REMOVE_BEFORE_PRODUCTION` findings** (both localhost-fallback issues, not auth bypasses):
  - Mobile app runtime can default to localhost-backed API providers if production build config is missing (`apps/mobile/lib/main.dart:33` and related files).
  - Admin runtime clients can fall back to `http://localhost:3000/api` if production admin env vars are missing (`apps/admin/src/lib/admin-api.ts:1300-1306` and related files).
- **Three `NEEDS_REVIEW` findings**: Redis localhost fallback in reusable helper paths (needs confirmation that strict runtime validation runs on every deployed process); public readiness endpoints expose operational detail and the worker binds on `0.0.0.0` (needs ingress-level restriction); local/staging/certification `.env.example` files contain intentional loopback defaults (must not leak into production config sources).
- `npm run check:runtime-env` and `npm run check:hardening` both passed as of the sweep date.

This sweep is dated 2026-06-04 and is roughly six weeks old relative to the latest commit (2026-07-16) at the time of writing. **Recommend re-running the sweep's verification commands (listed in the doc) before closing, to confirm the two MUST_REMOVE findings have been addressed and no new ones introduced.** This document does not constitute a third-party security audit or penetration test — none is evidenced in the repo.

## H. Open Risks (compiled from documented gaps)

1. Production deployment is behind `main` — the live Render API has pending migrations and does not yet reflect the current Console/economy feature set (`LIFENEST_OVERVIEW.md` §6).
2. No production email-sending domain — OTP/transactional email delivery is blocked in production until DNS verification is done.
3. CORS configuration in `render.yaml` is a placeholder, not the real production admin origin.
4. Feature flags exist in contracts but are not yet enforced at runtime.
5. Firebase/push notification credentials are pending, deploy-blocked.
6. Two unresolved localhost-fallback security findings (mobile + admin) per the security sweep, as of that sweep's date.
7. No revenue, GMV, or user-count history exists — the business model is built and code-enforced, but unvalidated against real transaction volume per repo evidence.
8. Team/corporate/legal/regulatory-compliance information is entirely absent from the repo and must be supplied and independently verified.
9. Development history shows a single committing author over a six-week window — key-person concentration risk on the technical side is worth direct discussion with founders.
