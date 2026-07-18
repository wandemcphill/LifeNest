# LifeNest — Investment Deck (Draft)

*Prepared for institutional / strategic reviewers. Repo-verified claims cite file paths or commands you can re-run yourself. Everything else is explicitly labeled.*

Source of truth for repo claims: `C:\Users\ayomc\Desktop\LifeNest\LifeNestOmegaMerged` (git repo), and `C:\Users\ayomc\Desktop\LifeNest\LIFENEST_OVERVIEW.md` (last updated 2026-07-04).

---

## 1. Problem

*(General knowledge / market framing — not repo-verified)*

- Nigeria has ~232.7M people, but only 0.38 physicians per 1,000 (World Bank, 2023) — a severe care-access gap, with WHO Africa projecting a 6.1M health-worker shortage by 2030.
- 71.9% of Nigerian health spend is out-of-pocket (World Bank/WHO, 2023) — no reliable financing/trust layer between patients, providers, and payers.
- Nigeria's creator economy is large and mobile-first (165M mobile connections, ~95.9M internet users — DataReportal/World Bank), but monetization (tipping, subscriptions, coins) and healthcare commerce run on separate, disconnected rails.
- Institutions (pharmacies, labs, hospitals, wellness brands) largely lack affordable, self-serve digital storefronts and booking infrastructure suited to the Nigerian market.

## 2. Solution

LifeNest is a single super-app that unifies three normally-separate products on one financial and identity backbone: creator economy, healthcare marketplace, and an institution portal, so a verified creator, a verified doctor, and a verified pharmacy share the same wallet/ledger and role-verification pipeline.
*(Repo-verified: `LIFENEST_OVERVIEW.md` §1, `apps/api/src/modules/` domain modules, ~90 feature modules per overview §Tech shape.)*

## 3. Product (repo-verified, current build)

| Domain | What's built |
|---|---|
| Creator economy | Short-form video/reels (NestReel), LiveKit audio/video rooms, livestreaming + gifting, universal tipping, coin economy, creator subscriptions, feeds/follows/discovery. (`LIFENEST_OVERVIEW.md` §3A) |
| Healthcare marketplace | Consultations (escrow-backed), prescriptions (issue → pharmacy → dispense), pharmacy storefronts, labs/hospitals directories & appointments, health vault, professional verification with automatic role elevation. (`LIFENEST_OVERVIEW.md` §3B, §5) |
| Institution portal ("Console") | Org-scoped self-serve portal for pharmacies/labs/hospitals/gyms: overview, staff & seats, inventory, billing, verification, service listings, AI setup copilot. All 8 institution surfaces live per `LIFENEST_OVERVIEW.md` §6. |
| Platform admin | Monetization panel (all revenue levers, no-deploy config), payments-ops, audit log, security signals, analytics. (`LIFENEST_OVERVIEW.md` §3D) |

Stack: NestJS backend (~90 modules), Next.js 15 admin/console, Flutter mobile, PostgreSQL + Prisma (~40+ migrations), Redis/BullMQ, LiveKit realtime, Paystack + Korapay payment rails with automatic failover. (`LIFENEST_OVERVIEW.md` §1)

## 4. Market Opportunity

*(General knowledge — external sources, not repo-verified. Cited per `docs/investor/LifeNest_Investor_Pitch_Assumptions.md`, generated June 2026.)*

- Africa digital health market: USD 3.8B (2023) → USD 16.6B by 2030 at 23.4% CAGR (Grand View Research).
- Nigeria digital health/telemedicine market: directionally USD 1.5B (Ken Research).
- Nigeria current health expenditure per capita: USD 66.82 (World Bank/WHO, 2023).

These are third-party market-sizing figures, not LifeNest's actuals. LifeNest has not yet generated revenue, GMV, or user-base data that would validate a specific capture rate of this market (see §5 and the FAQ document).

## 5. Traction / Build Status (repo-verified only)

- **Creator-economy build**: all 16 monetization phases marked complete in `LIFENEST_OVERVIEW.md` §6 (provider failover → payouts → wallet → coins → tipping → posting fees → room access → subscriptions → moderation → LiveKit advanced → livestream gifting → admin economy → analytics → tests → deploy).
- **Financial integrity remediation**: verdict recorded as "APPROVE FOR CREATOR PAYOUT LAUNCH" (`LIFENEST_OVERVIEW.md` §4, §6; see also memory note `lifenest-financial-integrity-remediation`).
- **Production readiness — current verdict: APPROVED FOR CONTROLLED BETA** (Production Approval Board, 2026-07-17, superseding a 2026-06-12 "not approved" board). API typecheck/build, the full direct test suite (612 tests, 0 failed), wallet/escrow/payment durability, commission settlement, paid room-access enforcement, and CORS configuration are all approved. Mobile `flutter analyze`: 0 issues (was 60). `flutter test`: 278 passed, 0 failed (was 44 failures). No open code-level defect.
- **End-to-end journey testing**: local E2E passes 22/22 across all 6 role personas; 3 defects found during that run (posting-fee sub-account routing, a prescription foreign-key race, tip-earnings withdrawal blocked by the payout hold) were fixed and re-validated end-to-end in commit `6e17c9a` (2026-07-03), confirmed directly against git history.
- **Development velocity**: `git log` on the live repo shows 162+ commits, spanning 2026-06-05 onward — essentially the entire commit history is recent. This is a fast-moving, actively developed codebase, evidenced directly by `git log --oneline` output.
- **What is explicitly NOT yet true**: no production deployment is live and current (`main` is ahead of the deployed Render API, with pending migrations including `UserDevice`); no live boot/restart/outage rehearsal has been run; R2 and LiveKit haven't been exercised against real credentials; no DNS-verified email domain exists; no revenue, GMV, or user-count data exists anywhere in the repo. All of these are infrastructure/deployment items, not missing code. See the FAQ document for the direct honest answer to "what are your numbers."

## 6. Monetization (repo-verified: admin-configurable, live in code)

Transaction-fee / take-rate model across nearly every money movement, all rates admin-configurable without a code deploy (`LIFENEST_OVERVIEW.md` §2):

| Revenue stream | Default rate | Config knob |
|---|---|---|
| Marketplace/escrow commission (consultations, orders, bookings) | 40% platform / 60% earner | `assertFortySixtySplit` |
| Universal tipping commission | 40% | `TIP_COMMISSION_PERCENT` |
| Coin economy (buy/convert/spend) | configurable rate + fee | `COIN_CONVERSION_RATE`, `COIN_CONVERSION_FEE` |
| Creator posting fees | 0 (off by default) | `PHOTO_POST_FEE`, `VIDEO_POST_FEE`, `FEATURED_POST_FEE` |
| Livestream gifting | uses tip commission % | `TIP_COMMISSION_PERCENT` |
| Creator subscriptions | escrow split | subscription enforcement |
| Paid room access | per-room price | `Room.accessPriceNgn` |
| Institution/org-commerce commission | 10% | `ORG_COMMERCE_COMMISSION_PERCENT` |

Note the platform's own architecture doc calls out deliberate non-monetization: subscription auto-renewal is not built by design, and Life Credits are non-cashable loyalty currency only (`LIFENEST_OVERVIEW.md` §2).

Independent of the code, a June 2026 internal planning model (`docs/investor/LifeNest_Investor_Pitch_Assumptions.md`) projects Year 5 revenue of USD 31.5M on USD 190M GMV and 2.6M MAU. **This is a forward-looking planning assumption, not an actual or audited figure — flagged explicitly as a projection, not traction.**

## 7. Technology Moat (repo-verified)

- Single-authority, fail-closed financial architecture: durable Postgres balance stores with advisory locks + hash-chained ledger entries; wallet/coin services refuse to boot in a degraded state (`LIFENEST_OVERVIEW.md` §4).
- Idempotency on every money operation (deterministic business keys), reconciliation sagas (orphaned-debit sweeper, CAS-guarded earnings release) proven under concurrent multi-process Postgres tests (`LIFENEST_OVERVIEW.md` §4).
- Shared identity/verification backbone: role elevation (professional→doctor, pharmacy→pharmacist, etc.) is automatic on verification approval, re-read from the DB per request with downgrade protection (`LIFENEST_OVERVIEW.md` §5).
- Automated payouts with dual-provider (Paystack/Korapay) failover and webhook dedup.

## 8. Team

**Not evidenced in repo — founders to supply.**

What the repo *does* show: `git log --format='%an'` on the live history returns 162 commits from a single author ("Omotunde Oni") and 1 commit from a second account ("Mastermcphill", likely the GitHub org/repo owner identity). This indicates the current, verifiable build history is effectively solo-authored over the observed six-week window. It says nothing about the actual founding team, advisors, employees, or contractors who may exist outside the git history — that information must come directly from the founders and should not be assumed or inferred beyond what's stated here.

## 9. Ask / Use of Funds

**Not in repo — placeholder, founders to supply.** No funding amount, round structure, valuation, cap table, or use-of-funds breakdown exists anywhere in the codebase or its documentation. Any figures presented on this slide must come from the founders before this deck is shared externally.
