# LifeNest — Life Network & Institution OS (Master Plan)

Status: Draft v1 · Owner: Product/Eng · Last updated: 2026-07

This document is the source of truth for two intertwined workstreams that turn
LifeNest from a consumer health app into a **two-sided platform**: a consumer
super-app on one side and an **operating system for healthcare institutions**
(vertical SaaS) on the other, connected by the existing marketplace + escrow +
wallet rails.

Related docs:
- Compliance set: [`docs/compliance/README.md`](../docs/compliance/README.md)
- Offline design: [`architecture/OFFLINE_TOLERANCE.md`](../architecture/OFFLINE_TOLERANCE.md)

---

## 1. Vision

**Life Donation & Transplant Network (LDTN)** — a national coordination layer for
blood (flagship), plus organ/tissue/marrow (pledge + education) and
fertility (verified-clinic-only). Facilitation, education, matching, scheduling —
**never a marketplace for human biological material.**

**Institution OS** — verified hospitals, clinics, labs, pharmacies, blood banks,
NGOs, and government agencies run daily operations on LifeNest (profile,
bookings, staff seats, inventory, sales, analytics, and — highest tier — the
Life Network emergency console).

## 2. Non-negotiable principles

1. **Never monetize the donation itself.** No charge to donate or to request
   emergency blood; no commission on blood/organ/sperm/egg; no marketplace
   pricing; no donor↔recipient DMs; no selling donor contact data. Monetize the
   *ecosystem around it*.
2. **Life Credits are non-cashable and health-behavior-only** (protects WHO
   VNRBD). See §6. Architecturally isolated from the coin/NGN ledger.
3. **One verified Organization, capability-gated.** Do not fork the existing
   hospital/clinic/lab identity. Capabilities are grants on that one entity.
4. **Verification is tiered and gates capabilities.** Self-serve → document-
   verified → partnered. Emergency/clinical capabilities require higher tiers.
5. **Coarse geo only.** Radius buckets, never exact donor pins. No PII until both
   parties confirm.
6. **Verified-closure impact loop.** Only a verified facility marking a donation
   *fulfilled* increments impact stats. No self-reported "lives saved."
7. **AI is grounded and defers.** Educational only; never diagnoses; never
   decides eligibility/clinical fitness (rules engine + verified facility do).
8. **Contracts-first.** Shared types live in `packages/contracts` before any of
   the 3 clients (Flutter app, Next.js console, Nest API) implement them.
9. **NDPA + offline are gates, not overhead.** See the compliance set and the
   offline doc. NDPA/DPA gates enterprise revenue; offline gates real-clinic
   adoption.

## 3. Architecture: reuse over rebuild

Most of this extends modules that already ship.

| Need | Existing module(s) to extend/reuse |
|---|---|
| Blood requests, pledges, campaigns, impact | `awareness` (already implements the spine) |
| Institution identity + verification | `verification`, `professionals`, `healthcare-marketplace`, `hospitals`, `hospital-directory`, `lab-directory`, `pharmacy-verification` |
| Roles / RBAC | auth role enum + `roles` (org membership adds seat roles) |
| Money (bookings, escrow, payouts, commission) | `payments`/protected-transactions, `wallet` (hash-chained ledger), `treasury` |
| Subscriptions / seats / billing | `subscriptions` |
| Scheduling | `appointments`, `consultations` (slot holds) |
| Records / donor card | `health-vault`, consultations clinical-continuity |
| Commerce (pharmacy) | `storefronts` + the Flutter cart/checkout |
| Notifications | `notifications`, `push`/FCM, `sms` |
| Async / durability | `operational-outbox`, idempotency keys throughout |
| Analytics | `analytics` |
| AI | `ai`, `ai-recommendations`, `support-ai`, `ai-moderation` |
| Privacy / audit | `privacy`, `audit`, consultations data-governance |

**New to build:** `organizations` (org+branch+membership+capability grants),
`eligibility` (rules engine, decorator-free core), `life-credits`
(non-cashable ledger), `inventory` (movement ledger), `assistant` (AI
orchestrator + tool registry), and Phase 2's emergency matching engine.

## 4. Packaging & monetization

| Tier | Model | For | Adds |
|---|---|---|---|
| **Free** | commission-only | any verified org | profile, bookings, 1 branch, 1–2 seats |
| **Starter** | subscription | small clinic/pharmacy | staff seats, basic inventory, sales analytics |
| **Professional** | subscription | clinic/lab/hospital | telemedicine, prescriptions, lab, promoted placement, multi-branch |
| **Enterprise** | subscription + contract | hospital/gov/NGO/blood bank | Life Network emergency console, API, unlimited seats |

Revenue = subscriptions (core) + labeled promoted placement + existing platform
commission on commerce/consultations + sponsored campaigns (Phase 3) +
post-donation marketplace referrals. **Donations: always zero-fee.**

The **Free tier** is deliberate: it solves consumer-first cold-start (someone to
book / respond) and is the top of the subscription funnel.

## 5. Roadmap (phased)

- **Phase 0 — Promote & rebrand (now):** surface the existing awareness/blood
  shell out of the Safety menu into a first-class **Life Network** entry.
  Nav/copy/imagery only, no schema.
- **Phase 1 — Consumer donor foundation + Organization/capabilities + Console v1
  (Free/Starter/Pro) + AI v1.** See §7. Revenue turns on (Starter subs +
  commission). Emergency Radius deferred.
- **Phase 2 — Emergency Radius + full Institution Console + Enterprise billing.**
  Coarse-geo matching (AI top-N), double-blind confirmation, verified-facility
  fulfillment (impact loop), SMS fallback.
- **Phase 3 — Scale the ecosystem.** Campaign engine + labeled sponsors/CSR +
  registries (rare-type/O−, responder pool) + marketplace referrals + Donor/
  Health Premium.
- **Phase 4+ — Organ / fertility / tissue.** Education + registry-of-intent +
  verified-clinic "opportunity → apply → clinic-screens-offline" only. **Legal-
  gated (per-pillar DPIA + counsel sign-off). No matching/pricing/DMs ever.**

## 6. Life Credits (guardrail summary)

Earn on **health behaviors** (screenings, education, campaign volunteering,
referrals, kept appointments). **Blood donation earns recognition/impact/badges,
not credits** — a per-donation reward is remuneration and breaches VNRBD.
Redeemable only for **discounts on health services** (lab/pharmacy/consultation/
fitness), never cash. Implemented as a **separate, non-convertible ledger** so
"never pay for blood" cannot be re-enabled by config.

## 7. Phase 1 — surgical spec (architecture level)

**Contracts (`packages/contracts`), first:** `Organization`,
`OrganizationBranch`, `OrgMembership` (seat + role), `OrgCapabilityGrant`,
`VerificationTier`, `OrgSubscriptionTier`, `ServiceListing`, `Booking`,
`InventoryItem`, `DonorProfile`, `LifeCredit*`.

**Backend modules:**
- `organizations` (new) — Organization + Branch + membership/seats + capability grants; links existing hospital/lab identity (no fork).
- `verification` (extend) — tiered cases + review queue.
- `subscriptions` (extend) — org tiers, seat limits, proration/downgrade/dunning, capability→tier map.
- `awareness` (extend) — `DonorProfile`, education, blood-drive listings; keep campaigns/impact/pledges.
- `eligibility` (new, decorator-free core) — deferral rules engine, shared by UI + AI.
- `life-credits` (new) — non-cashable ledger (own migration).
- `inventory` (new) — item + **movement ledger** (append-only; offline-mergeable), low-stock/expiry alerts, per branch.
- `assistant` (new) — AI orchestrator + tool registry (tools: eligibility, triage) + safety rails.
- Reuse: appointments/consultations, payments/escrow, wallet, analytics. No new money rails.

**Console v1 (evolve `apps/admin`, desktop-first, PWA):** onboarding/verification
wizard · profile & branches · services & bookings · staff & seats · inventory
(+ alerts) · sales analytics · billing/subscription. Capability-gated by tier.

**Mobile (Flutter):** Life Network home · donor profile + eligibility + donor
card (Health Vault) · education · find-a-drive · join campaigns · Life Credits
balance/redeem (wires into cart) · "Ask LifeNest" entry.

**AI v1:** grounded assistant, context-injected; tools = eligibility + triage;
rails = educational-only, defers to verified facility. Consumer + staff
onboarding copilot in the console.

**Feature flags:** `life_network`, `institution_console`, `life_credits`,
`ai_assistant` — ship dark, enable per cohort.

**Build order (each a shippable slice, with proof):**
1. Contracts + Organization/Branch/membership + capability grants + tiered
   verification. *Proof: verified org with 2 staff seats logs into the console.*
2. Console v1: profile + services + bookings + billing (Free/Starter). *Proof:
   clinic lists a service, consumer books & pays via escrow, org sees the sale.*
3. Donor foundation + eligibility + donor card + Life Credits. *Proof: user
   checks eligibility, earns credits from a screening, redeems on a lab discount.*
4. Inventory (movement ledger) + sales analytics. *Proof: low-stock alert fires;
   revenue dashboard populates.*
5. AI v1 across the above. *Proof: "Can I donate after malaria?" answered from
   the rules engine; "set up my clinic" copilot in console.*

## 8. Open decisions / dependencies

- **Data residency:** confirm Render + Supabase regions (NDPA cross-border). See
  [`docs/compliance/DATA_RESIDENCY_AND_CROSS_BORDER.md`](../docs/compliance/DATA_RESIDENCY_AND_CROSS_BORDER.md).
- **Per-pillar DPIA + legal sign-off** before organ/fertility (Phase 4+).
- **Native desktop** (Tauri/Electron wrap or Flutter Desktop) only if an
  institution requires an installable client — web PWA covers "desktop access."
