# 04 — Healthcare Impact Report

*Evidence basis: direct code reads of `apps/api/src/modules/*` in `LifeNestOmegaMerged` (this repo), cross-checked against `LIFENEST_OVERVIEW.md` §3B and §6. Last verified 2026-07-16.*

## 0. What this document is — and is not

This is a **capability report**, not an **outcomes report**. LifeNest has no production deployment history, no patient cohort, and no clinical usage data in this repository or anywhere made available to us. Any claim below about health impact describes **what the platform enables by design and by code**, never a measured result. We have not seen — and this document does not cite — any patient outcome statistic, clinical trial data, adherence rate, mortality/morbidity figure, or user-count claim. Where the overview document or prior LifeNest materials use language like "impact," we treat that as aspirational framing to be evaluated against code, not as evidence of impact achieved.

For a reader like Dr. Funmi Adewara or an institutional health-tech investor, the honest positioning is: **LifeNest has built real, non-trivial clinical-workflow software with unusually mature safety/audit scaffolding for its stage — and has not yet operated it on real patients at scale.**

## 1. Method: three-tier verification

Every capability claim in this report is tagged:

- **(A) Implemented & verified in code** — we read the source file(s), the logic exists, and it is wired into a running module (has a controller/service pair registered in `app.module.ts`, or a persistence path, or both).
- **(B) Partially implemented** — the mechanism exists in code but is deliberately limited (e.g., rules-based rather than LLM-based), runs in-memory rather than durably, or is gated behind a flag/feature that is not universally enforced.
- **(C) Planned/described but not found in code** — mentioned in the overview or adjacent docs, but we could not locate an implementation.

## 2. Core clinical workflow — (A) Implemented & verified

### 2.1 Consultations
`apps/api/src/modules/consultations/consultation.service.ts` and `consultations.controller.ts` implement a full booking lifecycle: slot availability query → slot hold (with idempotency key and expiry) → paid booking (escrow-backed, see `ConsultationProtectedCheckoutMetadata`) → confirm → live → complete/cancel. Bookings carry `mode` (video/audio/chat/in_person), `deliveryType` (remote/facility/home_visit), and `urgency` (routine/same_day/urgent/emergency) as first-class fields — i.e., the data model distinguishes an emergency booking from a routine one, which matters for triage claims below.

### 2.2 Prescriptions
Defined in `apps/api/src/modules/consultations/clinical-lifecycle.ts` (`PRESCRIPTION_LIFECYCLE_STATUSES`) and implemented via ~10 dedicated durable methods in `consultation.service.ts` (`issuePrescriptionDurable`, `requestPrescriptionReviewDurable`, `approvePrescriptionDurable`, `rejectPrescriptionDurable`, `requestPrescriptionRevisionDurable`, `sendPrescriptionToPharmacyDurable`, `markPrescriptionDispensedDurable`, etc.). The lifecycle is a real state machine: `draft → review_requested → clinician_review → (revision_requested|approved) → issued → sent_to_pharmacy → dispensed`, with `cancelled`/`rejected` as terminal exits, and each transition enforces valid prior-state sets (e.g. dispensing is only reachable from `sent_to_pharmacy` or `issued`).

Critically, **sending a prescription to a pharmacy is gated on pharmacy legitimacy validation**: `sendPrescriptionToPharmacyDurable` calls `validatedPrescriptionPharmacyAssignment` before the transition, and the code defines an explicit gate constant, `PRESCRIPTION_PHARMACY_VALIDATION_GATE = "Prescription pharmacy fulfillment requires approved pharmacy legitimacy validation or reviewer override lineage"`. This ties directly into the pharmacy verification pipeline (§2.4).

### 2.3 Laboratory test orders
Also in `clinical-lifecycle.ts` / `consultation.service.ts`: `LAB_TEST_ORDER_LIFECYCLE_STATUSES` runs `ordered → assigned → sample_collected → processing → result_ingested → clinician_review → released_to_patient`, with a distinct `abnormal_escalated` branch. This means an abnormal lab result has its own status and, per `ClinicalReviewLineage.abnormalResult`, a reviewer sign-off field — the workflow structurally requires a clinician to touch an abnormal result before it can be marked reviewed, though the code does not itself interpret what "abnormal" means (that determination is an input, not something the platform computes).

### 2.4 Pharmacy verification
`apps/api/src/modules/pharmacy-verification/pharmacy-verification.service.ts` models a real regulatory-evidence workflow specific to Nigeria: fields for `premisesLicense`, `superintendentPharmacistLicense`, and `nafdacRegistrationNumbers` (NAFDAC being Nigeria's National Agency for Food and Drug Administration and Control). States run `submitted → in_review → approved/rejected`, with further `suspended`/`revoked`/`expired` states and a formal appeal workflow (`PharmacyAppealState`: none/open/under_review/accepted/rejected). This is the specific mechanism that must approve a pharmacy before it can receive prescriptions per §2.2.

### 2.5 Crisis handoff
`clinical-lifecycle.ts` defines `CRISIS_HANDOFF_STATUSES` (`detected → review_required → handoff_created → assigned → acknowledged → escalated → resolved/dismissed`), and `consultation.service.ts` implements `createCrisisHandoffDurable` / `updateCrisisHandoffStatusDurable`. A crisis handoff record captures `detectedSignals` (an array of `{type, source, matched}` — i.e., which phrase or pattern triggered detection), `severity`, and `resolutionNotes`. This is a real triage-escalation data structure, not a placeholder: it exists specifically to route a patient interaction that looks dangerous to a human reviewer rather than letting an automated flow silently continue.

A related, independent guardrail lives in `apps/api/src/modules/support-ai/support-ai.service.ts` (`SupportAIService.detectHighRiskConversation`), which keyword-matches on a fixed list including `suicide`, `kill myself`, `cannot breathe`, `chest pain`, `overdose`, `severe bleeding` and forces `humanReviewRequired = true` / `safeResponseRequired = true` on any match. It also runs `guardMedicalOutput()` to block auto-sending any AI-generated reply that contains high-risk medical language or matches a fixed medical-misinformation term list — this specifically protects the peer support-group feature (§3) from an automated reply giving unsafe medical guidance.

**Assessment**: this is real, deliberate safety engineering — a keyword/pattern detector feeding a human-review gate, with an explicit data model for the handoff lifecycle. It is **not** a clinical triage algorithm validated against real presentations, and it is **not** an emergency-services integration (no 911/112-equivalent dispatch, no ambulance routing) — it hands off to a human reviewer inside the platform, nothing more.

### 2.6 Storefronts / pharmacy commerce
`apps/api/src/modules/storefronts/storefront.service.ts` and `storefronts.controller.ts`, backed by `storefront-durable-store.ts` and two dedicated migrations (`20260623140000_storefront_durability`, `20260623150000_storefront_available_stock`), implement store creation, product listings, and paid orders with real inventory/stock accounting. This is the pharmacy (and other institution) commerce rail that a dispensed prescription or an over-the-counter order flows through.

### 2.7 Directories and appointments
`hospital-directory/`, `lab-directory/`, `hospitals/` (with a separate `hospital-facilities.controller.ts`), and `appointments/` provide provider discovery and facility-level booking, independent of the 1:1 doctor-consultation flow above.

### 2.8 Verification-gated professional roles
`apps/api/src/modules/verification/role-elevation.service.ts` is the mechanism that turns a generic registered `user` into a `doctor`, `pharmacist`, `laboratory`, or `hospital` role once a verification record is approved. Two properties matter for clinical-safety credibility: (1) role derivation is pulled from **durable** profile data, not from a client-supplied claim — so a pharmacist cannot self-declare as a doctor by mislabeling a form field; (2) elevation is monotonic (`ROLE_RANK` table) — it can only increase privilege, never silently swap or downgrade an existing professional designation. `JwtStrategy.validate()` re-reads role from the database on every request, so an elevation takes effect on the very next call.

## 3. Adjacent wellness / community capability — (A) implemented, (B) partial

- **Health vault** (`apps/api/src/modules/health-vault/health-vault.service.ts`) stores saved reels, saved AI explanations, report *metadata* (not file bodies — `POLICY.fileBodiesStored = false`, `extractedReportValuesStored = false`), and personal milestones. The service's own `POLICY` object declares `persistence: 'in_memory_until_restart'` and `diagnosticUseAllowed: false` — **this is explicitly non-durable today**: a server restart loses health-vault contents, and the code is honest about that in its own policy object rather than silently degrading. This is a meaningful gap for a health-records feature and should be disclosed as such to any clinical partner, not glossed over.
- **Support groups** (`apps/api/src/modules/support-groups/`) run under the `SupportAIService` safety guardrail from §2.5 — anonymity is on by default (`participantNamesHidden`, `anonymityRequired` both default `true`), and any post that trips the risk/medical-misinformation detector is blocked from auto-posting (`allowedToPost: !humanReviewRequired`).
- **Donor card / eligibility** (`apps/api/src/modules/donor/`, `apps/api/src/modules/eligibility/`) implement a rules-engine blood/plasma/platelet donation eligibility check (`EligibilityService.check('blood', answers)` in `eligibility.core.ts`) with defined disqualifying conditions (recent tattoo/piercing, pregnancy/postpartum, recent surgery, HIV/hepatitis-positive, feeling unwell) and returns an `eligible` / `deferred_permanent` / needs-review verdict plus an educational disclaimer string — never a medical determination presented as final.
- **Herbal medicine** (`apps/api/src/modules/herbal-medicine/`) and **visit safety** (`apps/api/src/modules/visit-safety/`) exist as distinct modules; we verified their presence and basic service shape but did not do a deep line-by-line audit for this report — treat as (A) implemented, capability unconfirmed beyond existence.

## 4. The "AI assistant" — (B) Partially implemented, and this is the most important nuance in this report

`apps/api/src/modules/assistant/assistant.service.ts` (`AssistantService`, surfaced as "Ask LifeNest" on mobile and "Setup copilot" in the Console) is explicit in its own code comment:

> *"Ask LifeNest" — a grounded assistant orchestrator. It routes a message to internal TOOLS (eligibility engine, specialist triage) under the caller's context, rather than free-forming over sensitive data. It is educational only, never diagnoses, never decides eligibility ... A large-language model can slot in behind this same interface later; the tool routing, grounding, and safety rails stay the same.*

Concretely, the implementation is:
- A `.toLowerCase()` string match against fixed keyword lists (e.g. `/pain|fever|headache|symptom|sick|unwell|hurts?|see a doctor|consult/`) that routes to one of a handful of canned reply templates.
- A `triage()` method that maps keyword hits (`heart|chest` → cardiologist, `tooth|teeth|dental|gum` → dentist, etc.) to a specialist-type suggestion string — again keyword matching, not a model.
- Every reply carries a fixed disclaimer string: *"This is general information, not medical advice. Please confirm with a verified professional."*

**Update, 2026-07-17: the LLM swap described below has partially happened.** `assistant-llm.client.ts` now routes symptom-triage and general conversation through a real Anthropic LLM call, forced via `tool_choice` into a fixed 2-tool set so it can never emit unconstrained clinical text — but only when `ANTHROPIC_API_KEY` is configured; without it (or on any call failure/timeout), the service falls back to the deterministic router described above unchanged. Critically, **donation-eligibility content still never reaches the LLM** — messages that can include HIV/hepatitis status, pregnancy, or recent-surgery disclosures are intercepted and resolved entirely in-process by the same rules engine, before any LLM routing is even considered; this is enforced at the code level (the LLM client has no `eligibility_check` tool at all), not just a policy. Specialist-triage selection is still constrained to the same fixed 8-category enum the old `triage()` function used — the LLM only improves which category gets picked for phrasing the regex missed, it does not gain new decision authority. Whether `ANTHROPIC_API_KEY` is actually set in the live production environment has not been verified in this pass — the capability is built, tested (0 failures across the full API suite), and available, but its production deployment status is a separate fact to confirm. *(Original 2026-07-16 finding, describing the fully rules-based state before this fix, is preserved above for the audit trail.)*

Separately, `report-interpretation.service.ts` and `medicine-recognition.service.ts` exist under `apps/api/src/modules/ai/` — we confirmed their presence and that they are wired into the professional-review triage path (`ProfessionalReviewTriageEscalation`, which forces any AI-assisted specialist suggestion through a `professional_review` escalation mode with a fixed `nonDiagnosticCopy` string: *"This specialist suggestion supports professional review only. It does not diagnose, prescribe, or decide urgency."*) — but did not audit their internal logic depth for this report.

## 5. Feature-flag enforcement — (B) partial, and narrower than the overview implies

The overview states flags are "defined in contracts but not yet gating." We verified this is **only partly true**: `apps/api/src/modules/feature-flags/feature-flags.guard.ts` is a real, functioning NestJS guard (`FeatureFlagsGuard.canActivate` calls `this.flags.assertEnabled(flag)`), and `@RequireFeature(...)` decorators are actually applied in 6 controllers we found: `organizations`, `org-commerce`, `eligibility`, `donor`, `life-credits`, and `assistant`. So the **Life Network / Console-adjacent surfaces are flag-gated in practice**. What is *not* flag-gated: the core clinical path — `consultations`, prescriptions, lab orders, pharmacy verification, health-vault, storefronts — carries no `@RequireFeature` decorator in any file we found. So "flags aren't enforced" is accurate for the clinical core, inaccurate as a blanket statement about the whole platform.

## 6. Planned/described but not found in code — (C)

We searched specifically and found **no** dedicated module or service for: telemedicine device integrations (wearables, remote vitals), insurance/NHIS claims processing, a clinical decision-support rules engine beyond the triage keyword router above, or any integration with a national health information exchange. If these are part of the roadmap, they should be presented as roadmap, not current capability.

## 7. Summary table

| Capability | Status | Evidence |
|---|---|---|
| Consultation booking (escrow-paid, urgency-aware) | (A) Implemented | `consultations/consultation.service.ts` |
| Prescription lifecycle with pharmacy-legitimacy gate | (A) Implemented | `consultations/clinical-lifecycle.ts`, `consultation.service.ts` |
| Lab test order lifecycle with abnormal-result branch | (A) Implemented | `consultations/clinical-lifecycle.ts` |
| Pharmacy regulatory verification (NAFDAC, licenses) | (A) Implemented | `pharmacy-verification/pharmacy-verification.service.ts` |
| Crisis handoff data model + human-review gate | (A) Implemented | `consultations/clinical-lifecycle.ts`, `support-ai/support-ai.service.ts` |
| Professional role elevation on verification approval | (A) Implemented | `verification/role-elevation.service.ts` |
| Pharmacy/storefront commerce with durable inventory | (A) Implemented | `storefronts/` |
| Hospital/lab directories + appointments | (A) Implemented | `hospital-directory/`, `lab-directory/`, `appointments/` |
| Donor eligibility rules engine | (A) Implemented | `eligibility/eligibility.core.ts` |
| Health vault (personal health record) | (B) Partial — in-memory, no file bodies stored | `health-vault/health-vault.service.ts` |
| "Ask LifeNest" AI assistant | (B) Partial — optionally LLM-backed for triage/chat since 2026-07-17 (opt-in via `ANTHROPIC_API_KEY`, prod status unverified); eligibility always stays rules-only | `assistant/assistant.service.ts`, `assistant/assistant-llm.client.ts` |
| Feature-flag enforcement | (B) Partial — enforced on Life Network surfaces, not on clinical core | `feature-flags/feature-flags.guard.ts` |
| Measured patient/health outcomes | Not applicable — no deployment data exists | — |
| Wearables/insurance/HIE integration | (C) Not found in code | — |

## 8. What we are willing to claim, and what we are not

**We can credibly claim**: LifeNest has built a clinically-literate workflow engine — booking, prescribing, lab ordering, pharmacy verification, and crisis escalation are modeled as real state machines with audit trails, idempotency, and human-review gates, at a level of structural rigor that is unusual for a pre-launch product. The regulatory specificity (NAFDAC numbers, superintendent pharmacist licenses) suggests the team modeled Nigerian pharmacy regulation deliberately rather than genericizing it.

**We cannot credibly claim**: that this platform has improved any patient's health outcome, that its AI is an LLM, that its crisis-detection is clinically validated, or that its health vault is durable today. Any investor-facing narrative should describe the healthcare module as **de-risked plumbing for a healthcare marketplace**, not as a healthcare *outcomes* product — because outcomes require real patients, real time, and real measurement that does not yet exist.
