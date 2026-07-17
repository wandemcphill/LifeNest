# A Letter on LifeNest

To reviewers, partners, and prospective investors,

LifeNest set out to answer a specific question: in a market where most people pay out of pocket for healthcare, where creators have no reliable way to monetize an audience, and where small institutions — pharmacies, labs, clinics, wellness brands — have no affordable path to a digital storefront, what happens if all three run on the *same* trust and money infrastructure instead of three separate ones?

That is the bet this codebase makes. Not a healthcare app with a social feature bolted on, or a social app with a telehealth add-on, but one wallet ledger, one verification pipeline, and one role system underneath a creator's tip, a patient's consultation, and a pharmacy's sale.

We want this document set to be judged on what it actually shows, not on how it's phrased. So a few things stated plainly, in the spirit the rest of this package tries to hold to throughout:

**What's real.** The financial core — the fail-closed wallet boot check, the advisory-locked and hash-chained ledger, the idempotent money operations, the automatic role elevation on professional verification — was independently re-verified against source for this package, not just restated from prior notes. That is genuine engineering, and it is the part of LifeNest we are most confident standing behind in a technical review.

**What's partial.** *(Updated 2026-07-17 — see below; original 2026-07-16 finding kept for the record right after.)* The "AI assistant" surfaced in the Console and the mobile app now optionally routes symptom-triage and general conversation through a real Anthropic LLM call, forced to pick from a fixed tool set so it can never emit unconstrained clinical text — but only when `ANTHROPIC_API_KEY` is configured; without it, the service falls back to the original deterministic rules router unchanged. One thing is not negotiable either way: donation-eligibility content — which can include HIV/hepatitis status, pregnancy, or recent-surgery disclosures — never reaches the LLM. It's resolved entirely in-process by the same rules engine as before, by design, regardless of configuration. We have not verified whether `ANTHROPIC_API_KEY` is actually set in the live production environment — the capability is built and tested, not confirmed live for real users. *(Original finding: the assistant was, at the time, a keyword-routed rules engine with no LLM wired in at all — its own code comment said one "can slot in behind this same interface later." That gap is what the update above closes.)*

**What's not there yet.** There is no production traction data in this repository — no user counts, no revenue, no GMV. The live Render deployment is currently behind the `main` branch, meaning some of what's described in this package is built but not yet live for real users. There is also no evidenced funding history, cap table, or team roster in the codebase itself; the git history shows a small, fast-moving commit pattern, and anything about team composition beyond that should come from us directly, not be inferred.

We built this package the way we'd want a technical reviewer to build it if the roles were reversed: separate what's implemented from what's planned, cite the file, and say "we don't know" or "not yet" where that's the honest answer. If there's a claim anywhere in these documents you can't trace back to a line of code or a clearly labeled assumption, we want to hear about it.

Thank you for the time you're putting into this.
