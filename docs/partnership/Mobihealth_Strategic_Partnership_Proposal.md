# LifeNest Nigeria × Mobihealth International
## Strategic Partnership Proposal

**Prepared for:** Dr. Funmi Adewara and the Mobihealth International leadership team
**Prepared by:** LifeNest Nigeria
**Document type:** Collaboration exploration memo — not an investment ask, not a signed integration
**Status:** Discussion draft, for scoping purposes only

---

## How to read this document

This is a proposal to **explore** joint work, not a description of work already done together. LifeNest and Mobihealth International have no existing technical, commercial, or data-sharing relationship as of this writing. Nothing in this document should be read as:

- A committed roadmap item on either side;
- A description of a system integration that exists today;
- A claim about what Mobihealth International, RUNNR, or any Mobihealth-affiliated entity does, has built, or is capable of.

Every claim about **LifeNest** in this document is grounded in the LifeNest codebase (`LifeNestOmegaMerged/`) and cited to a specific file path so it can be independently checked. Every claim that would require knowledge of **Mobihealth's or RUNNR's internal systems** is explicitly marked **"unknown — to be defined jointly"**, because the authors of this document have no access to Mobihealth's or RUNNR's systems, data models, contracts, or operations. Where this document uses language like "Mobihealth's telehealth network" or "RUNNR's workforce," that is a placeholder for a capability LifeNest understands only from public reputation, not from any verified internal detail — and is flagged as such throughout.

The tone throughout is deliberately conditional: "could," "would need to," "an open question is." That reflects the actual state of readiness — a well-evidenced platform on one side, and a set of hypotheses about fit on the other.

---

## Executive Summary

LifeNest is a Nigeria-first, NGN-denominated digital platform (`LifeNestOmegaMerged/LIFENEST_OVERVIEW.md`) that combines a creator-economy social product with a digital healthcare marketplace and an institution ("Console") portal for organizations such as pharmacies, laboratories, and hospitals. Its healthcare surface — consultations, prescriptions, lab orders, a health vault, and a professional verification/role-elevation pipeline — is implemented as durable, auditable backend modules in `apps/api/src/modules/` (consultations, prescriptions lifecycle, verification, health-vault, hospital-directory, lab-directory), backed by a PostgreSQL/Prisma schema and a hardened financial ledger.

Mobihealth International, under Dr. Funmi Adewara's leadership, is understood publicly to operate in the UK-Nigeria digital health and diaspora-care space, with an associated workforce/logistics capability referred to in this document as "RUNNR." Because this document's authors have no access to Mobihealth's or RUNNR's systems, none of Mobihealth's actual capabilities, data models, regulatory posture, or operational scope can be verified here — they are treated throughout as **unknowns to be defined jointly**, not as assumptions baked into this proposal.

This memo proposes five areas where a joint scoping conversation could be productive, precisely because LifeNest's existing Nigeria-side infrastructure (verified professional identity, escrow-backed booking/consultation flows, a health-record substrate, LiveKit-based video infrastructure, and a multi-organization Console architecture) is the kind of plumbing a UK-Nigeria health partnership would need on the Nigeria side — while being explicit about what does not exist yet on either side:

1. **AI-powered patient continuity & care coordination** — LifeNest has the data substrate (health vault, consultation/clinical-notes model) and, as of 2026-07-17, an optional LLM-backed layer for symptom-triage and general chat (see §2.2 update) — but that layer is scoped narrowly (a fixed set of specialist categories and canned conversational replies) and never touches clinical decision-making or eligibility. Any real continuity-AI feature (cross-visit reasoning, care-plan synthesis) would still be new joint work, not an extension of what exists.
2. **UK↔Nigeria referral pathways** — LifeNest has Nigeria-side verification, role elevation, and booking infrastructure, but no UK-side entities, no cross-border data-sharing or regulatory framework, and no referral-specific data model in its schema today.
3. **Remote care integration** — LiveKit-based consultation rooms, prescription issuance/dispensing, and the health vault are real building blocks, but there is no telemetry/device integration and no clinical-grade audit trail beyond what LifeNest has built for its own consultations.
4. **Workforce/staffing via RUNNR** — entirely outside LifeNest's visibility; this section poses open questions rather than describing any integration.
5. **Joint expansion into underserved African markets** — LifeNest's Nigeria-first, multi-organization Console architecture is a plausible template, but there is no multi-currency support and no localization framework in the codebase today; both would be net-new builds for a second country.

The proposed outcome of this memo is **not** a decision, but a scoping call and, if useful, a short technical discovery session — described in the closing section — to test whether these five areas are worth deeper joint investment.

---

## 1. What LifeNest Actually Is (grounding for the rest of this document)

LifeNest is a super-app monorepo (`LifeNestOmegaMerged/`) comprising:

- `apps/api` — a NestJS backend with roughly 90 feature modules (`LIFENEST_OVERVIEW.md`, line 19; module list confirmed directly against `apps/api/src/modules/`), including `consultations`, `prescriptions`-lifecycle logic inside `consultations/clinical-lifecycle.ts`, `verification`, `health-vault`, `hospital-directory`, `hospitals`, `lab-directory`, `professionals`, `livekit`, `organizations`, `org-commerce`, `wallet`, `payments`, and `assistant`.
- `apps/admin` — a Next.js 15 application serving both the platform-admin panel and the org-scoped institution "Console" (`LIFENEST_OVERVIEW.md`, line 20).
- `apps/mobile` — a Flutter consumer app.
- `packages/contracts` — shared API route/DTO contracts between backend, admin, and mobile.

Data lives in PostgreSQL via Prisma (`apps/api/src/database/prisma/schema.prisma`), with Redis-backed queues (BullMQ) for background reconciliation work. Payments run on Nigerian rails — Paystack and Korapay, NGN-denominated, with automatic provider failover (`LIFENEST_OVERVIEW.md`, lines 24-25). Real-time audio/video uses LiveKit (`apps/api/src/modules/livekit/`).

This grounding matters because every subsequent section either builds directly on these primitives or explicitly says a primitive does not exist.

---

## 2. Collaboration Area 1 — AI-Powered Patient Continuity & Care Coordination

### 2.1 What LifeNest brings

LifeNest's healthcare marketplace already produces a rich, structured clinical data substrate per patient, implemented in `apps/api/src/modules/consultations/consultation.service.ts`. Verified directly by reading this file (5,488 lines), the service defines and persists:

- **Consultation bookings** with mode (video/audio/chat/in-person), delivery type, urgency, and status lifecycle (`booked → confirmed → live → completed/cancelled`) — `ConsultationBooking` interface, `consultation.service.ts` lines 102–126.
- **Clinical intake records** — symptom summaries, pain location, body-map data, triage metadata, and routing logic per consultation — `ConsultationClinicalIntakeRecord`, lines 376–392.
- **Clinical notes** — structured, typed notes tied to a consultation, patient, and professional — `ConsultationClinicalNoteRecord`, lines 406–419.
- **Clinical attachments** — file-backed evidence (lab images, documents) with checksum verification, quarantine/moderation state, legal-hold flags, and signed-URL access grants with expiry — `ConsultationClinicalAttachmentRecord`, lines 471–522, and `ConsultationClinicalAttachmentAccessGrant`, lines 661–678.
- **Prescriptions with a full lifecycle** — draft → review_requested → clinician_review → approved/rejected/revision_requested → issued → sent_to_pharmacy → dispensed, each transition persisted with actor, reviewer, and reason (`issuePrescriptionDurable`, `approvePrescriptionDurable`, `sendPrescriptionToPharmacyDurable`, `markPrescriptionDispensedDurable`, lines 1015–1197).
- **Lab test orders** with their own status lifecycle and result metadata (`ConsultationLabTestOrder`, lines 332–358; `orderLabTestsDurable`, lines 1199–1207).
- **A clinical access-lineage ledger** — every access to clinical data is recorded with actor, action, source, outcome, and an `emergencyOverride` flag that triggers mandatory review (`ConsultationClinicalAccessLineageEvent`, lines 575–582; `ConsultationClinicalEmergencyAccessGrant`, lines 597–616).
- **A continuity snapshot/summary API** — `ConsultationContinuitySnapshot` and `ConsultationClinicalContinuitySummary` (lines 753–767, 794–805) that assemble a patient's consultations, prescriptions, lab orders, intakes, notes, attachments, and crisis handoffs into one view — this is functionally the seam a "continuity" feature would attach to.

Patient-side data also surfaces through a dedicated `health-vault` module (`apps/api/src/modules/health-vault/health-vault.service.ts`), separate from the clinical/consultation record, giving LifeNest two complementary substrates: provider-authored clinical history and patient-managed health-vault data.

### 2.2 The honest state of "AI" in LifeNest today

**Update, 2026-07-17 — the LLM swap described below as pending has partially happened.** `apps/api/src/modules/assistant/assistant-llm.client.ts` now routes symptom-triage and general conversation through a real Anthropic LLM call, forced via `tool_choice` into a fixed 2-tool set (`specialist_triage`, `general_reply`) so it can never emit unconstrained clinical text — active only when `ANTHROPIC_API_KEY` is configured; without it, or on any call failure/timeout, `AssistantService` falls back to the deterministic router described in the original finding below, unchanged. **Donation-eligibility content is excluded from this by design** — messages that can carry HIV/hepatitis status, pregnancy, or recent-surgery disclosures are intercepted in `AssistantService.reply()` and resolved entirely in-process by the same rules engine, before any LLM path is even considered; the LLM client has no `eligibility_check` tool at all. Specialist-triage output is still constrained to the same fixed 8-category enum the old keyword matcher used — the LLM improves intent recognition (catching paraphrases the regex missed), not clinical decision authority. Whether `ANTHROPIC_API_KEY` is set in Mobihealth-facing production is unverified in this pass.

**Original finding (2026-07-16, describing the state before the above fix):** LifeNest's only assistant-style component was `apps/api/src/modules/assistant/assistant.service.ts` ("Ask LifeNest"). Reading the source: it was a deterministic, regex/keyword-driven router. It lower-cased the incoming message and matched against hand-written patterns (`/donat|blood|eligib|plasma|platelet|donor/`, `/pain|fever|headache|symptom|sick|unwell|hurts?|see a doctor|consult/`) to select one of three fixed "tools" — `eligibility_check`, `specialist_triage`, `org_onboarding` — and returned a canned reply plus a hard-coded medical disclaimer (`MEDICAL_DISCLAIMER`, line 30). Specialist triage itself was a `switch`-style keyword match against body-part/symptom words returning a specialty label (`triage()`, lines 144–154) — not a model inference call. The code's own doc-comment was explicit about this: *"'Ask LifeNest' — a grounded assistant orchestrator... A large-language model can slot in behind this same interface later; the tool routing, grounding, and safety rails stay the same."* At that time there was no LLM API integration, no model-hosting, and no embeddings/retrieval layer anywhere in `apps/api/src/modules/assistant/` or `apps/api/src/modules/support-ai/`.

**Implication for this collaboration area:** a genuine "AI-powered continuity" feature (cross-visit reasoning, care-plan synthesis, longitudinal summarization) is still not something Mobihealth could plug into today — the current LLM integration is scoped to conversational triage/chat, not continuity reasoning over the structured clinical data in Section 2.1. That remains new joint work, though the underlying "LLM behind a constrained tool interface" pattern is now proven in production code, not just architected for.

### 2.3 Open questions for Mobihealth

- What patient-continuity problem is Mobihealth trying to solve — post-discharge follow-up, chronic-condition management, diaspora-to-home-country handoffs, something else? (Unknown — to be defined jointly.)
- Does Mobihealth have an existing patient record system whose data model could be compared against LifeNest's consultation/clinical-notes schema for compatibility? (Unknown — no access to Mobihealth's systems.)
- What regulatory constraints (UK GDPR/NHS-adjacent rules, Nigerian NDPR) would govern any shared continuity record? (Unknown — needs joint legal/compliance input.)
- Would "AI-powered" mean an LLM-based summarization/triage layer, a recommendation engine, or something else Mobihealth has in mind? (Unknown.)

---

## 3. Collaboration Area 2 — UK↔Nigeria Referral Pathways

### 3.1 What LifeNest brings

**Professional verification and automatic role elevation.** LifeNest's verification pipeline (`apps/api/src/modules/verification/verification.service.ts` and `apps/api/src/modules/verification/role-elevation.service.ts`) verifies professionals, pharmacies, labs, and hospitals, and automatically elevates their platform role on approval (professional→doctor, pharmacy→pharmacist, lab→laboratory, hospital→hospital) — confirmed in `LIFENEST_OVERVIEW.md` lines 68 and 98–104. Role elevation takes effect on the next request because the JWT strategy re-reads the role from the database per request (`LIFENEST_OVERVIEW.md` line 102), and elevation has downgrade protection — it never reduces privilege and never touches admin/moderator roles (line 103).

**Booking and consultation infrastructure.** The same `consultation.service.ts` machinery described in Section 2.1 — availability checking, slot holds with idempotency keys, escrow-backed protected checkout metadata (`ConsultationProtectedCheckoutMetadata`, lines 67–81), and the full clinical lifecycle — is the Nigeria-side plumbing that would carry a referred patient's local appointment, regardless of where the referral originated.

**Provider discovery.** LifeNest maintains directory modules for hospitals and labs (`apps/api/src/modules/hospital-directory/`, `apps/api/src/modules/lab-directory/`, referenced in `consultation.service.ts` line 25 via `LabDirectoryService`), which a referral pathway could use to route a patient to a verified Nigeria-side facility.

### 3.2 What is explicitly missing

- **No UK-side entities in the schema or codebase.** A direct search of `apps/api/src/database/prisma/schema.prisma` for "referral" returned zero matches. There is no `Referral` model, no cross-border patient-transfer entity, and no concept of an originating (non-Nigerian) health system anywhere in the schema.
- **No cross-border data-sharing or regulatory framework.** LifeNest's data model, consent flows, and access-lineage system (Section 2.1) are built for a single-jurisdiction (Nigerian) deployment. Nothing in the codebase addresses UK data-protection law, cross-border health-data transfer agreements, or reciprocal licensing/insurance recognition between UK and Nigerian practitioners.
- **No referral-specific workflow.** There is no "referred_by," "referring_provider," or "referral_source" field on `ConsultationBooking` or any adjacent model — a referral would today have to be represented, awkwardly, as free-text in the existing `reason` field (`ConsultationBookingInput.reason`, line 95) or in unstructured `metadata` blobs — not as a first-class, queryable object.

### 3.3 Open questions for Mobihealth

- Does Mobihealth already operate (or plan) a UK-side referral or diaspora-care product that would originate referrals? (Unknown — outside LifeNest's visibility.)
- What regulatory sign-off (professional licensing bodies, health authorities in both countries) would a referral pathway require, and who owns securing it? (Unknown — to be defined jointly, likely requiring outside legal counsel on both sides.)
- Would referrals be one-directional (UK diaspora patients seeking Nigeria-based care) or bidirectional? (Unknown.)
- What minimum data set would need to travel with a referral, and under what consent model? (Unknown — a joint data-mapping exercise would be a sensible first step.)

---

## 4. Collaboration Area 3 — Remote Care Integration

### 4.1 What LifeNest brings

**LiveKit-based consultation rooms.** LifeNest's real-time layer is built on LiveKit, with a dedicated module (`apps/api/src/modules/livekit/`) containing a token service (`services/livekit-token.service.ts`) and a room-administration service (`services/livekit-room-admin.service.ts`), exposed via `controllers/livekit.controller.ts`. `ConsultationBooking` records reserve a `roomType: "consultation_room"` (`consultation.service.ts`, line 122), meaning the video-room concept is already wired into the booking lifecycle rather than being a bolt-on.

**Prescription issuance and pharmacy dispensing.** As detailed in Section 2.1, the prescription lifecycle runs end-to-end from clinical issuance through pharmacy-side dispensing (`sendPrescriptionToPharmacyDurable`, `markPrescriptionDispensedDurable`), with a validation gate requiring approved pharmacy legitimacy or an explicit reviewer override before pharmacy fulfillment proceeds (`PRESCRIPTION_PHARMACY_VALIDATION_GATE`, line 830).

**Health vault as a patient-side record.** `apps/api/src/modules/health-vault/health-vault.service.ts` gives patients a persistent health-data surface independent of any single consultation.

**Escrow-protected payments.** Consultations, lab orders, and org-commerce bookings can run through protected (escrow) checkout, with a configurable protection mode (`direct`, `escrow_optional`, `escrow_required` — `ConsultationProtectionMode`, lines 56–59) and policy scope from platform-wide down to per-provider or per-product (`ConsultationProtectionPolicyScope`, lines 60–65).

### 4.2 What is explicitly missing

- **No telemetry or device integration.** There is no wearable, remote-monitoring, or medical-device data ingestion anywhere in `apps/api/src/modules/consultations/` or elsewhere in the modules list. Vitals, device readings, or continuous monitoring streams are not represented in the schema.
- **No clinical-grade audit trail beyond what LifeNest has built for its own use.** LifeNest's access-lineage and emergency-access-grant system (Section 2.1) is a genuine audit mechanism, but it has been built and tested against Nigerian operating assumptions, not against any specific external clinical-governance standard (e.g., UK CQC, HIPAA-equivalent, or an NHS-adjacent framework) that Mobihealth may need to meet. Whether it would satisfy Mobihealth's compliance requirements is unknown and would need a dedicated review.

### 4.3 Open questions for Mobihealth

- What remote-care modality does Mobihealth currently run (if any), and would it plug in at the video layer, the record layer, or both? (Unknown.)
- Does Mobihealth's care model require device/telemetry data that LifeNest would need to build ingestion for? (Unknown.)
- What audit/compliance standard would a joint remote-care product need to meet, and does LifeNest's existing access-lineage model (Section 2.1) come close, or would it need material rework? (Unknown — a joint technical discovery session, described below, is the natural venue to assess this.)

---

## 5. Collaboration Area 4 — Workforce/Staffing via RUNNR

This section is deliberately framed as a set of open questions. RUNNR is entirely outside the visibility of this document's authors — there is no code, contract, dataset, or documentation in the LifeNest repository that references RUNNR, and this document makes no claim about what RUNNR does, how it is structured, or what data it holds.

### 5.1 What LifeNest brings (as candidate connection points, not commitments)

If a staffing/workforce integration were pursued, the LifeNest components most likely to be relevant are:

- **The professional verification and role-elevation pipeline** (Section 3.1) — since any staffing model that places verified health workers would need some notion of "verified" that LifeNest already computes.
- **The organizations/Console architecture** (`apps/admin` `/console/*`, `apps/api/src/modules/organizations/`) — since institution-side staff management already exists as "staff & seats" (`LIFENEST_OVERVIEW.md`, line 72), which is the closest existing LifeNest concept to "workforce."

Neither of these was built with RUNNR or any external staffing system in mind, and connecting them to an external workforce system would be new integration work, not an existing capability.

### 5.2 Open questions for Mobihealth

- What does RUNNR do — is it a logistics/delivery workforce, a clinical-staffing marketplace, a gig-work platform, something else? (Unknown — outside this repo's visibility entirely.)
- What staffing data would need to flow between RUNNR and LifeNest, in which direction, and for what purpose (e.g., matching verified LifeNest professionals to RUNNR-managed assignments, or the reverse)? (Unknown.)
- Does RUNNR have its own verification/credentialing system, and if so, how would it reconcile with LifeNest's role-elevation model (Section 3.1)? (Unknown.)
- Is there an existing API or data contract for RUNNR that LifeNest's team could review in a discovery session? (Unknown — would need to be shared by Mobihealth if this area is pursued.)

No further claims are made in this section, by design.

---

## 6. Collaboration Area 5 — Joint Expansion into Underserved African Markets

### 6.1 What LifeNest brings

**A Nigeria-first build with a defined revenue model.** LifeNest's entire monetization layer — marketplace/escrow commission, tipping commission, coin economy, posting fees, subscriptions, and org-commerce commission — is built around NGN-denominated transactions settling through Paystack and Korapay (`LIFENEST_OVERVIEW.md`, lines 30–48). This is a working, admin-configurable revenue model already deployed for one market, not a hypothetical one.

**A multi-organization Console architecture.** The Console (`apps/admin` `/console/*`) is explicitly built as an org-scoped, self-serve portal: institution staff authenticate with the same auth system as consumers but are authorized by organization membership and capability grants rather than a platform-admin role (`LIFENEST_OVERVIEW.md`, lines 70–73). This means the architecture already supports many independent organizations (pharmacies, labs, hospitals, gyms, wellness brands) operating on shared infrastructure — the same structural pattern a market-by-market expansion would need, even though it has only ever been exercised inside one country.

**A durable, hardened financial ledger.** The wallet/coin system uses advisory-locked, hash-chained balance stores with idempotency keys on every money operation (`LIFENEST_OVERVIEW.md`, lines 84–95) — infrastructure that a second market's transactions could, in principle, run through, subject to the gaps below.

### 6.2 What is explicitly missing for multi-country operation

- **No multi-currency evidence.** A direct grep of `apps/api/src/database/prisma/schema.prisma` for currency handling shows a `currency` field present on most monetary models, but every single default value in the schema is `"NGN"` — there is no observed instance of a non-Nigerian currency being handled, converted, or settled anywhere in the schema or the payments module. The `currency` field's existence suggests the schema was left open for it, not that multi-currency logic has been built.
- **No localization framework.** The schema contains a `preferredLocale` field (`schema.prisma`, line 622) defaulting to `"en"`, but this is a single stored preference, not evidence of a translation/localization system — no locale-switching logic, translation files, or region-specific content variants were found elsewhere in the codebase during this review.
- **Payments infrastructure is Nigeria-specific by construction.** Paystack and Korapay are both Nigeria-centric payment processors; the automatic provider failover between them (`LIFENEST_OVERVIEW.md`, line 25) is a Nigeria-rail failover, not a multi-country payment abstraction. Entering a second market would likely require integrating an entirely different payment processor, not just reconfiguring the existing two.

### 6.3 Open questions for Mobihealth

- Which underserved markets does Mobihealth have in mind, and does it have an existing operational or regulatory foothold in any of them? (Unknown — outside this repo's visibility.)
- Would a joint expansion use LifeNest's Console/organization architecture as the technical template, Mobihealth's own infrastructure, or a new joint build? (Unknown.)
- What payment rails exist in the target market(s), and would Paystack/Korapay-equivalent processors need to be sourced locally? (Unknown.)
- Is there an existing Mobihealth market-entry playbook this expansion could draw on? (Unknown.)

---

## 7. Cross-Cutting Risks and Honesty Notes

To keep this proposal grounded rather than aspirational, three points deserve explicit statement:

1. **Every "what LifeNest brings" claim in this document is cited to a specific file and, where useful, a line number**, so it can be checked against the actual repository rather than taken on faith. Anywhere a claim about LifeNest could not be verified this way, it has been left out.
2. **No claim in this document describes Mobihealth's or RUNNR's actual capabilities.** Phrases referencing Mobihealth's network, RUNNR's operations, or any assumed prior relationship are placeholders for conversations that have not yet happened, not descriptions of verified fact.
3. **"AI-powered" is the area most likely to be over-read.** LifeNest's current assistant is rules-based (Section 2.2). Any AI-powered collaboration claim in future conversations should be checked against this baseline so that expectations on both sides stay calibrated to what exists versus what would need to be built.

---

## 8. Proposed Next Steps (process suggestions only — not commitments)

These are suggestions for how a joint conversation could proceed, offered for Mobihealth's consideration rather than as a fixed plan:

1. **A scoping call** between LifeNest and Mobihealth leadership (Dr. Adewara and counterparts) to react to this document, correct any mischaracterization of Mobihealth's work, and identify which of the five areas (if any) merit deeper exploration first.
2. **A short technical discovery session**, if the scoping call identifies interest, where each side's technical leads walk through their respective data models and infrastructure under mutual NDA — this would let LifeNest show the modules cited above directly, and let Mobihealth share whatever it is comfortable sharing about its own systems, so that both sides are working from verified fact rather than assumption.
3. **A narrow joint pilot definition**, likely starting with whichever single area proves most concretely scoped after discovery (Section 3's referral pathway and Section 4's remote-care integration seem, on the LifeNest side, to have the most existing infrastructure to build from — but this is a hypothesis to test, not a recommendation to commit to).
4. **A regulatory/legal review**, run jointly or independently by each side's counsel, specifically for any area touching cross-border patient data (Section 3) or clinical compliance standards (Section 4) — before any technical integration work begins.
5. **A shared glossary and data-mapping exercise**, so that terms like "referral," "continuity," and "verified professional" mean the same thing on both sides before either side writes code against them.

No step above commits either party to further work; each is offered as a reasonable way to test whether deeper collaboration is warranted.

---

*This document was prepared using only information available in the LifeNest codebase (`LifeNestOmegaMerged/`) and its own overview documentation. It contains no information about Mobihealth International or RUNNR beyond what is publicly attributable to Dr. Funmi Adewara's leadership role, and makes no claim to have verified even that beyond its public framing.*
