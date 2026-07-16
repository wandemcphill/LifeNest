# LifeNest — Investor FAQ (Draft)

Honest, repo-grounded answers to the questions a sharp diligence process will ask. Where the honest answer is "no data exists" or "not evidenced in the repo," this document says so directly rather than approximating or implying otherwise.

---

**Q: What's your actual MRR/GMV?**
There is no revenue, MRR, or GMV data anywhere in the repository — no billing ledger, no processor statements, no historical transaction records. The monetization mechanism (take-rates on escrowed transactions, tips, coins, subscriptions, room access, org-commerce — see `LIFENEST_OVERVIEW.md` §2) is built and code-enforced, but nothing in the repo evidences it has processed real transaction volume. A separate planning document (`docs/investor/LifeNest_Investor_Pitch_Assumptions.md`) contains a Year-5 *projection* of USD 31.5M revenue / USD 190M GMV — that is a forward-looking model assumption dated June 2026, not an actual or audited figure. Ask the founders for real numbers if any pilot activity has occurred outside this codebase.

**Q: How many active users do you have?**
Not evidenced in the repo. There is no user-count table, analytics export, or growth metric checked into this codebase. The repo shows E2E test coverage across 6 role personas (22/22 passing locally, per `LIFENEST_OVERVIEW.md` §6) — that is functional test coverage, not a user count. Ask the founders directly.

**Q: Is this audited?**
Two things exist that are adjacent to "audited," and neither is a formal third-party audit:
1. A "financial integrity remediation" pass with a documented verdict of "APPROVE FOR CREATOR PAYOUT LAUNCH" (`LIFENEST_OVERVIEW.md` §4, §6) — this is an internal engineering review of the money-movement architecture (idempotency, ledger integrity, reconciliation), not an external financial or security audit.
2. A `docs/PRODUCTION_SECURITY_SWEEP.md` dated 2026-06-04 — an internal, audit-style code review for common security shortcuts (auth bypasses, debug paths, localhost fallbacks). It found no direct auth bypass, two must-fix localhost-fallback issues, and three items needing review.
Neither is a certified external security audit, penetration test, or financial audit by an independent firm. No such document exists in the repo. If you need one for closing, it will need to be commissioned.

**Q: Who's on the cap table?**
Not evidenced in the repo — there is no cap table, incorporation document, or equity record in this codebase. This must come directly from the founders.

**Q: What happens if a payment provider drops you?**
The architecture is built for this: LifeNest integrates two independent Nigerian payment rails, Paystack and Korapay, with "automatic provider failover" called out explicitly in `LIFENEST_OVERVIEW.md` §1 and §4 ("Automated payouts... disburse via Paystack/Korapay with provider failover, webhook dedup (leased inbox), and reverse-on-failure"). So a single-provider outage is designed to fail over rather than halt payouts. That said, this describes the failover *mechanism* as built in code — the repo does not evidence this has been tested against an actual live provider outage in production (only the mechanism and its concurrency/idempotency tests are documented, e.g. `check:wallet-pg-it`). Ask founders whether a live failover event has ever occurred.

**Q: How do you handle NDPR/health-data compliance?**
This is largely outside what the repo can answer. NDPR (Nigeria Data Protection Regulation) and Nigeria's broader data protection framework are general regulatory context, not something evidenced in this codebase. The repo does show a "professional verification" pipeline that elevates user roles on approval (`LIFENEST_OVERVIEW.md` §5) and a "health vault / medical records / visit safety" surface (`LIFENEST_OVERVIEW.md` §3B), plus clinical-governance-related commits (e.g. "wire the clinical-governance endpoints — patient data rights, revision requests, break-glass audit"). But **no NDPR registration, data protection impact assessment, or formal compliance certification exists in the repo.** Treat this as an open item — ask founders for their actual compliance posture and any registrations/filings.

**Q: What's stopping a bigger player from copying this?**
This is a judgment call, not a repo fact, but here's what the repo does substantiate as differentiated engineering: a single shared wallet/ledger and role-verification backbone across creator, healthcare, and institution domains (rather than three bolted-together products), with a fail-closed financial architecture (durable Postgres balance stores, advisory locks, hash-chained ledger, idempotent money ops, reconciliation sagas proven under concurrent-process tests — `LIFENEST_OVERVIEW.md` §4). That's real engineering depth in the money layer specifically. Whether that constitutes a durable moat against well-capitalized competitors is a business judgment the founders and investors should debate directly — this document won't assert a moat that isn't demonstrable from code alone. Network effects, regulatory relationships, and distribution advantages (if any) are not things this repo can speak to.

**Q: Why hasn't this deployed to production yet?**
It's partially deployed but currently lagging: per `LIFENEST_OVERVIEW.md` §6 "Known open items," `main` is ahead of the live Render API — several pending Prisma migrations need to run (`prisma migrate deploy`) before the new Console and economy endpoints work in production. Additional blockers noted in the same section: no DNS-verified production email-sending domain yet (so OTP/transactional email won't deliver), placeholder CORS origins in `render.yaml` pending the real admin origin, feature flags defined but not yet enforced, and Firebase/push credentials marked deploy-pending (`sync:false`). None of these are architectural blockers — they read as sequencing/ops items on top of a build that's otherwise reported feature-complete for its current phase — but they are real, and production is not caught up with `main` as of this writing.

**Q: What's the team size and background?**
Not evidenced in the repo beyond commit authorship. Running `git log --format='%an'` on the live repository returns 162 commits from one author identity ("Omotunde Oni") and 1 commit from a second identity ("Mastermcphill"), across a visible history spanning 2026-06-05 to 2026-07-16 (roughly six weeks, and the entirety of the tracked git history — not a recent burst against a longer base). This says only who committed code in that window, not the company's actual founding team, employees, contractors, or advisors. Ask the founders directly for team composition and backgrounds.

**Q: What's your actual production-readiness score and what does it mean?**
An internal audit put production readiness at ~68/100 as of `LIFENEST_OVERVIEW.md`'s last update (2026-07-04), explicitly refuting an earlier, harsher "38/100, in-memory" claim by verifying that consultations, rooms, and storefronts are durable and authenticated rather than running on non-persistent in-memory state. This is a self-reported internal score, not a third-party benchmark — treat the number as directional, and read the "Known open items" list (also §6) for the specific gaps behind the missing 32 points.

**Q: Has anyone independently verified the E2E test claims (22/22)?**
Not by a third party. The 22/22 figure is from a local E2E journey run across 6 role personas, documented internally (`LIFENEST_OVERVIEW.md` §6; see also the memory note on the E2E journey run, which records 3 defects found and fixed in that process — posting-fee sub-account handling, a prescription foreign-key issue, and a tipping-gate issue). This demonstrates the team runs and fixes its own end-to-end tests, which is a good sign of engineering discipline, but it is not an independent QA or investor-commissioned verification.
