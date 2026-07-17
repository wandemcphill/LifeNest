# LifeNest — One-Page Summary

**What it is:** A single-codebase super-app fusing three normally-separate products — a creator economy (short-form video, live rooms, tipping, coins, subscriptions), a digital healthcare marketplace (consultations, e-prescriptions, pharmacy/lab/hospital storefronts, health vault), and an institution portal ("Console") for organizations — on one shared financial ledger and one identity/verification pipeline.

**The thesis:** A creator's tip, a patient's consultation payment, and a pharmacy's order settlement all move through the same durable, advisory-locked wallet ledger. A verified doctor and a verified creator go through the same verification and role-elevation system. The shared backbone — not any single feature — is the defensibility argument, and it exists in code today.

**Verified build (as of 2026-07-16):**
- NestJS backend — 82 feature modules (`apps/api/src/modules/`)
- Next.js 15 admin + institution Console — 12 console pages live
- Flutter mobile app — 51 feature directories
- PostgreSQL/Prisma — 49 migrations
- Fail-closed wallet architecture with advisory-locked, hash-chained ledger — independently re-verified against source
- Payments: Paystack + Korapay with automatic failover
- Realtime: LiveKit for rooms/livestreams

**Monetization (transaction-fee model, all admin-configurable, no deploy needed):**
Marketplace/escrow commission (40% default), universal tipping commission (40%), coin economy conversion fee, institution/org-commerce commission (10%), plus posting fees, subscriptions, and paid room access (built, several off by default).

**Current status, plainly stated:**
- Financial-integrity hardening: real, spot-checked against source — genuine fail-closed guard and advisory-lock concurrency control.
- Production readiness: ~68/100 per internal audit; the platform's own `main` branch is ahead of what's deployed live on Render, and several migrations are pending in production.
- The "AI assistant" is now optionally LLM-backed for symptom-triage/general chat when `ANTHROPIC_API_KEY` is configured (updated 2026-07-17), with graceful fallback to the original rules router — donation-eligibility content always stays fully in-process regardless; production key configuration not verified.
- No user, revenue, or funding data exists anywhere in the repository. This is a build-stage, not a traction-stage, snapshot.

**Bottom line:** More real financial and structural engineering exists here than a typical early-stage super-app pitch would suggest. The gap between "built" and "shippable at institutional scale" is concentrated in production deployment lag, a short list of open end-to-end defects, and mobile navigation completeness — not in the core financial architecture.

*Full detail: see Executive_Summary.html and the complete due-diligence package.*
