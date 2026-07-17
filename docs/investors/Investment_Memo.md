# LifeNest — Investment Memo

*Condensed internal-style memo synthesizing [Investment_Deck.html](Investment_Deck.html), [Business_Model.md](Business_Model.md), and [Due_Diligence.md](Due_Diligence.md). Repo claims verified against `LifeNestOmegaMerged/`; everything else labeled.*

## Recommendation Framing

This memo does not issue a fund/no-fund recommendation — no financial terms, valuation, or round structure exist in the repository for this memo to evaluate. It exists to summarize, in one place, what a reviewer needs to weigh a decision once those terms are supplied by the founders.

## Thesis

LifeNest bets that a creator economy, a healthcare marketplace, and an institution commerce portal can share one financial ledger and one identity-verification pipeline more effectively than they could as separate products. That architectural claim is **repo-verified**: the wallet ledger (`apps/api/src/modules/wallet/`) and the role-elevation pipeline (`apps/api/src/modules/verification/`) are both real, shared across domains, not domain-specific reimplementations.

## What De-Risks This Deal

- **Financial engineering is genuinely hardened**, not just described: fail-closed wallet boot guard, advisory-locked + hash-chained ledger, idempotent money operations — independently spot-checked against source, not taken on faith from prior documentation.
- **Build breadth is real**: 82 backend modules, 49 migrations, a working institution Console, a 51-feature-area mobile app — this is not a thin prototype.
- **Monetization is multi-lever and already wired**, not theoretical: escrow commission, tipping commission, coin conversion fee, org-commerce commission all exist as admin-configurable, code-level mechanisms.

## What Should Give a Reviewer Pause

- **No production traction data exists.** Zero users, revenue, or GMV figures are in this repository. Every market-sizing number in the deck is third-party, not LifeNest-specific.
- **Deploy lag.** The live Render deployment is behind `main`; some of what's described as "built" is not yet reachable by real users.
- **Effectively solo commit history.** `git log` shows 162 commits, ~all from one author, over a six-week observed window — a key-person concentration risk until the founders clarify team composition beyond the repository.
- **The AI framing needs a precise caveat, not a blanket "not an LLM" claim.** *(Updated 2026-07-17.)* The "Ask LifeNest" / "Setup copilot" assistant now optionally routes symptom-triage and general chat through a real Anthropic LLM call when `ANTHROPIC_API_KEY` is configured (forced tool-choice, no unconstrained clinical text possible), falling back to the original rules router if unset or on failure. Donation-eligibility content never reaches the LLM either way — resolved fully in-process by design. Whether the key is actually set in the live production environment has not been verified; pitch language should reflect "LLM-capable, deployment-status unconfirmed," not "no AI at all."
- **Open E2E defects** in posting-fee sub-accounts, prescription foreign-key handling, and a tipping-gate inconsistency were documented as unresolved at last check.

## What This Memo Cannot Assess

Team composition, prior funding, cap table, valuation, use of funds, regulatory registrations (e.g. NDPR), and any clinical/compliance certifications — none of these are evidenced in the codebase. These must come directly from the founders before a term sheet is drafted.

## Bottom Line

The technical and financial-architecture diligence holds up well; the business/traction diligence is, by the repository's own evidence, not yet started. Treat this as a **build-stage technical reference**, not a traction-stage investment case.
