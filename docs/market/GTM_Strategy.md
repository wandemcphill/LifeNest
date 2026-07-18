# LifeNest — Go-to-Market Strategy

*This document is explicitly a strategic recommendation, not a repo-derived fact — nothing in the codebase specifies a go-to-market plan, launch sequencing, or marketing budget. It is offered as analysis in the spirit of [Market_Analysis.md](Market_Analysis.md) and [Competitor_Analysis.md](Competitor_Analysis.md), grounded in what the platform can actually do today per those documents. Treat every recommendation below as a suggestion for the founders to accept, adapt, or reject — not as an existing plan.*

## Sequencing Logic

The repo's own build status (see [Product_Roadmap.md](Product_Roadmap.md)) shows the code as approved for controlled beta across the board (Production Approval Board, 2026-07-17) — the remaining gaps are a health-vault persistence detail and feature-flag coverage on the clinical core, plus live-infrastructure rehearsal, not open code defects. A GTM sequence should still follow build maturity and deployment readiness, not market ambition:

1. **Wedge 1 — Creator economy first.** The tipping/coins/subscriptions/rooms stack is the most production-hardened part of the platform (fail-closed wallet, advisory-locked ledger, all 16 monetization phases marked complete). Launching here first tests the monetization engine under real transaction volume before it's asked to carry higher-stakes healthcare money flows.
2. **Wedge 2 — Institution Console, narrow vertical first.** Rather than opening the Console to pharmacies, labs, hospitals, and gyms simultaneously, pick the single vertical with the cleanest existing code path (pharmacy storefronts + prescription dispensing appear most built-out per the healthcare impact report) and prove the org-commerce commission model with a small number of design-partner institutions before broadening.
3. **Wedge 3 — Healthcare marketplace at consumer scale.** Only after the deploy-lag gap is closed (main branch live in production, with a live boot/restart/outage rehearsal completed) should consumer-facing healthcare booking be marketed broadly — this is the highest-trust, highest-scrutiny surface (real prescriptions, real clinical data) and should not launch ahead of proven live-infrastructure resilience, even though the code itself is already approved.

## Positioning

Lead with the platform's actual differentiator — one wallet, one verification pipeline, three markets — rather than positioning as "a telehealth app" or "a creator app" competing head-on with single-purpose incumbents in either category. The Mobihealth-style partnership motion (see `docs/partnership/Mobihealth_Strategic_Partnership_Proposal.md`) is a plausible channel for the healthcare wedge specifically: partnering with an established healthcare operator to lend clinical credibility while LifeNest supplies the commerce/verification substrate.

## What Must Be True Before Broad Marketing Spend

- Production parity with `main` (no deploy lag) — marketing traffic should not hit a build that's behind the codebase being described in investor materials.
- A DNS-verified transactional email domain — OTP/reset flows are currently undeliverable in production without one; this blocks any real user-acquisition funnel that depends on account verification.
- A live boot/restart/outage rehearsal proven against real infrastructure (API, worker, scheduler, Postgres, Redis together) — the code is approved, but survival under real infrastructure conditions has not yet been demonstrated.

## What This Document Does Not Contain

Customer acquisition cost assumptions, marketing budget, channel-specific conversion estimates, or a launch date — none of these can be derived from the codebase, and inventing them here would misrepresent this as a costed plan rather than a sequencing recommendation.
