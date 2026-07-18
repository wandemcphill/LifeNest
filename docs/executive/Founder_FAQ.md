# LifeNest — Founder FAQ

*Anticipated hard questions from a skeptical investor, partner, or diligence team. Answered using only what is evidenceable from the repository (`LifeNestOmegaMerged/`, reviewed 2026-07-16) and prior verified audit records. Where the honest answer is "this isn't demonstrated in the repo," that is stated directly rather than papered over.*

---

**Q: Why healthcare and social/creator economy in one app? Isn't that an unfocused product bet?**

The technical answer, evidenced in code, is that both surfaces share one wallet ledger (`apps/api/src/modules/wallet/`), one verification/role-elevation pipeline (`apps/api/src/modules/verification/`, `auth/`), and one escrow/protected-transaction mechanism (`protected-transactions/`) — a consultation payment and a creator tip are the same kind of ledger event with different metadata. That is a genuine shared-infrastructure argument, not just a business narrative. What the repo does *not* answer is the go-to-market question — whether a single user base actually wants both a TikTok-style feed and a telehealth booking flow in one app, or whether this is a bundling bet that will need two separate acquisition funnels. That is a market question outside what code can prove.

---

**Q: What's actually defensible here? Anyone can build a marketplace.**

The most concrete piece of defensibility we can point to in code is the financial-integrity layer: a fail-closed wallet boot check (`wallet.service.ts`, throws if `DATABASE_URL` is set without a durable store wired) and advisory-locked, hash-chained ledger writes (`wallet-durable-balance-store.ts`). This is meaningfully more rigorous than a typical early-stage marketplace's payments code, and it took real engineering time (documented in `lifenest-financial-integrity-remediation.md`) to reach. That said, "our ledger is well-engineered" is an execution moat, not a structural one — a well-funded competitor could replicate it. We do not have, and the repo does not contain, evidence of network effects, regulatory licenses, or data moats that would constitute a harder-to-replicate defensibility layer.

---

**Q: What's your regulatory exposure in Nigeria?**

The platform moves money (NGN and coins) via Paystack/Korapay, handles health data (consultations, prescriptions, health vault), and runs a professional-verification pipeline that elevates users into regulated roles (doctor, pharmacist). This touches at minimum: payment services regulation (CBN), health data privacy (NDPR), and potentially telemedicine/pharmacy practice regulation depending on how consultations and prescription dispensing are structured. **The repository contains no evidence of licensing, regulatory sign-off, or legal review** — verification in code (`verification/`, `pharmacy-verification/`) is an internal approval workflow that elevates a user's platform role; it is not evidence of external regulatory compliance, and should not be conflated with it. This is a genuine open risk that a technical audit cannot close — it requires legal/regulatory diligence outside this codebase.

---

**Q: Why now?**

Nothing in the repository speaks to market timing, competitive landscape, or macro conditions in Nigeria's fintech/health-tech environment. This is a question the founder needs to answer from market knowledge, not something the codebase can substantiate.

---

**Q: What does repo activity tell us about team/execution risk?**

Positive signals in code: 82 backend modules, 49 database migrations, a documented multi-phase remediation of financial-integrity issues (implying the team caught and fixed real bugs rather than ignoring them), and an operational-hardening script suite (`check:hardening`, `check:resilience`, `certify:turbulence`, `check:wallet-pg-it` in `package.json`) that goes beyond what most early-stage teams bother building. Risk signals, also from the repo: a documented gap between `main` and the live production deployment (pending migrations not yet applied to Render), no production email-sending domain configured, feature flags defined but not enforced, and — per the mobile-wiring audit — orphaned real screens and 38 placeholder routes in the Flutter app, with a stale route registry. Taken together, this reads as a team that ships fast and iterates in the open (including on its own audit trail) but currently has more built than is deployed and wired end-to-end. That gap is normal for a pre-launch platform of this scope, but it is real and should be priced into any near-term revenue expectation.

---

**Q: What is the single biggest technical risk right now?**

Based on this review, it is the **production deployment lag** — not code defects. The three E2E issues found during an earlier journey run (posting-fee sub-account routing, a prescription foreign-key race, tip-earnings withdrawal blocked by the payout hold) were fixed and re-validated end-to-end in commit `6e17c9a` (2026-07-03), confirmed directly against git history. What remains is that `main` is ahead of the live Render deployment (pending Prisma migrations, including `UserDevice`), and no live boot/restart/outage rehearsal has been run against real infrastructure yet. Shipping Console/economy features that exist on `main` but aren't yet deployed is a real sequencing risk — but it's an operations/deployment risk, not an unresolved code defect.

---

**Q: What is the single biggest financial/business risk?**

The commission model (40% marketplace/tipping default, 10% org-commerce default) is admin-configurable, which is good operational flexibility, but the repository contains **no evidence of actual transaction volume, revenue collected to date, or unit economics** — no production analytics data, no cohort data, nothing that would let us sanity-check whether a 40% take rate is sustainable against creator/professional retention in the Nigerian market. Every rate in this document is a configured default, not a validated price point.

---

**Q: What's the path to revenue?**

Structurally, revenue accrues automatically as a byproduct of usage (take-rate on every escrowed transaction, tip, and org booking), which is mechanically simple and doesn't require a separate monetization build once usage exists. The unresolved question — which the repo cannot answer — is demand-side: whether the healthcare and creator-economy user bases will transact at volume sufficient to make a 40%/10% take rate meaningful, and whether the "no auto-renewal" subscription design (an intentional choice per `LIFENEST_OVERVIEW.md` §2) will suppress recurring revenue relative to competitors that do auto-renew.

---

**Q: Is this "production ready"?**

Yes, at the code level — the platform's own Production Approval Board (2026-07-17) verdict is **APPROVED FOR CONTROLLED BETA**: API typecheck/build, the full direct test suite (612 tests, 0 failed), wallet/escrow/payment durability, commission settlement, and paid room-access enforcement are all approved; mobile `flutter analyze` returned 0 issues (was 60) and `flutter test` returned 278 passed/0 failed (was 44 failures). No open code-level defect remains as of this review. What's *not* yet proven is live-infrastructure survival: `main` is ahead of the deployed Render service, no live boot/restart/outage rehearsal has been run, R2/LiveKit haven't been exercised against real credentials, and no production email domain exists. The defensible statement is: "the code is approved for controlled beta; General Availability requires proving it survives real infrastructure, which by definition can't be verified by reading code."

---

**Q: What would change our assessment if we could re-run diligence in 30 days?**

Concretely verifiable, non-fabricated signals to check for: (1) whether `main` has been deployed to Render with migrations applied and a live boot/restart/outage rehearsal has been run; (2) whether R2 and LiveKit have been exercised against real production-like credentials; (3) whether a mobile release has shipped and FCM push tokens have begun populating; (4) whether a DNS-verified email domain is configured; (5) whether any real usage/transaction data exists yet. None of these require trusting a narrative — they are all checkable against the repo and its deploy state.
