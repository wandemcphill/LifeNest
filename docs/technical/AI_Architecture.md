# LifeNest — AI Architecture (Technical Due Diligence)

*This document answers one question precisely: what, in code, does LifeNest's "AI" actually do? Short answer: a hybrid — a real, opt-in LLM integration for symptom-triage and general conversation, with donation-eligibility content permanently excluded from it by design and resolved by a deterministic rules engine instead.*

---

## 1. How `AssistantService.reply()` actually works

**Files:** `apps/api/src/modules/assistant/assistant.service.ts`, `apps/api/src/modules/assistant/assistant-llm.client.ts`.

- **Institution-console "Setup copilot"** (`context === 'institution_console'`): a single hard-coded canned reply plus three fixed route suggestions (`/console/profile`, `/console/services`, `/console/staff`). No LLM, no rules engine — the reply is identical for every institution-console message regardless of content.
- **Donation-eligibility content never reaches an LLM.** Any message in the `life_network` context, or matching `/donat|blood|eligib|plasma|platelet|donor/`, is intercepted in `AssistantService.reply()` *before* any LLM routing is considered, and resolved entirely in-process: `extractEligibilityAnswers()` runs regex tests (malaria, tattoo/piercing, pregnancy, surgery, "feeling unwell", HIV, hepatitis) to populate a boolean-answer struct, handed to `EligibilityService.check('blood', answers)` (`eligibility.core.ts`) — a separate, deterministic rules engine returning one of `eligible` / `deferred_permanent` / `needs_review` / `deferred_temporary` plus canned `reasons` strings. This is a deliberate data-handling boundary: eligibility answers can include HIV/hepatitis status, pregnancy, or recent-surgery disclosures, and that text must never leave the process to reach a third-party API. The LLM client module has no `eligibility_check` tool at all — the model cannot be asked to see this content even by mistake.
- **Symptom/triage questions and general conversation** are routed through an Anthropic LLM call when `ANTHROPIC_API_KEY` is configured (`assistant-llm.client.ts`), using Anthropic's Messages API via native `fetch` (no SDK dependency added — confirmed no `openai`/`@anthropic-ai/sdk`/`langchain` package in the root `package.json`) with `tool_choice: 'any'` — the model is *forced* to pick from a fixed two-tool set (`specialist_triage`, `general_reply`) and cannot emit free-form clinical text. Specialist selection is constrained to a fixed enum of 8 specialties (cardiologist, dermatologist, dentist, gynaecologist, paediatrician, mental health professional, ophthalmologist, general practitioner) — the LLM only improves *which* specialty gets picked for phrasing a keyword match would miss (paraphrases, compound symptoms), it does not gain any new decision power.
- **Fail-closed fallback:** if no `ANTHROPIC_API_KEY` is set, or the LLM call errors or times out (`ASSISTANT_LLM_TIMEOUT_MS`, default 8s), the service falls back to a deterministic keyword router — `.toLowerCase()` string matching against fixed patterns (e.g. `/pain|fever|headache|symptom|sick|unwell|hurts?|see a doctor|consult/`) mapped to canned reply templates. The platform runs correctly with zero external calls and zero cost if the key is never configured — the LLM is additive, not load-bearing.
- **No conversation memory or embeddings.** Each call is stateless and single-turn.
- Every reply carries a fixed disclaimer string: *"This is general information, not medical advice. Please confirm with a verified professional."*

## 1.1 Mobile-side "AI" surfaces

`apps/mobile/lib/features/health_ai/` exists as a Flutter feature folder (`report_interpretation_repository.dart`, `report_interpretation.dart`, `report_interpretation_screen.dart`, `ai_health_safety_panel.dart`, `report_interpretation_result_panel.dart` — confirmed present via directory listing). A separate `ai_confidence_notice.dart` widget exists under `features/feed/widgets/`. These were **not read in depth** for this report — their directory names suggest a UI shell for surfacing report-interpretation output (likely consuming the same assistant API, or a placeholder) with an explicit "confidence" disclaimer widget, consistent with the disclaimer-first design philosophy seen server-side. **This should be verified directly against the Dart source before being cited as evidence of any additional AI capability** — this report does not claim more than "the folder and file names exist."

---

## 2. Classification: implemented vs. stubbed vs. planned

| Capability | Status | Evidence |
|---|---|---|
| Regex/keyword intent routing (fallback path) | **Implemented & verified** | `assistant.service.ts` |
| Third-party LLM (Anthropic) integration for symptom-triage / general chat | **Implemented & verified**, opt-in via `ANTHROPIC_API_KEY`, fails closed to the rules engine if unset/erroring | `assistant-llm.client.ts`, `assistant.service.ts` |
| Donation-eligibility content routed to an LLM | **Never — by design**, intercepted and resolved in-process before any LLM call | `assistant.service.ts` — the eligibility-intent guard runs before the LLM config is even loaded |
| Blood/plasma/platelet donation eligibility rules engine | **Implemented (separate module), invoked, not independently audited** | `eligibility.service.ts`, `eligibility.core.ts` |
| Specialist triage, keyword or LLM-selected | **Implemented & verified** — fixed 8-category enum either way | `assistant.service.ts`, `assistant-llm.client.ts` |
| Institution-console onboarding copilot | **Implemented & verified** — static, context-only, not message-content-aware | `assistant.service.ts` |
| Medical disclaimer on every reply path except institution-console | **Implemented & verified** | `assistant.service.ts` |
| Mobile `health_ai` report-interpretation feature | **Present as a Flutter feature folder; content/mechanism not verified** | Directory listing only |
| `FEATURE_AI_ASSISTANT` flag | **Implemented as a feature toggle**, default `true` in both `.env.production.example` and `render.yaml` — gates whether the assistant surfaces are shown at all, not which backend (LLM vs. rules) serves them | `.env.production.example`, `render.yaml` |
| `ANTHROPIC_API_KEY` set in the live production environment | **Not verified in this pass** — the code supports it and the fallback is safe either way, but deployment-time configuration is a separate fact to confirm | `render.yaml`, platform secrets management |

---

## 3. What this means for investors / healthcare execs

- **Clinical and eligibility decisions are never made by an LLM.** Donation eligibility is 100% rules-engine-driven and never touches the model; specialist triage always maps to a fixed enum of categories the LLM can only choose from, not invent. This is a genuine safety property, not an incidental one — it's enforced by the LLM client having no eligibility-related tool at all, not by a policy that could be forgotten.
- **The symptom-triage/general-chat LLM path is a real, working integration**, not a stub — verified by direct code read, not documentation claims. It is forced via `tool_choice` to a fixed tool set and cannot emit unconstrained clinical text.
- **The platform degrades safely with zero configuration.** If `ANTHROPIC_API_KEY` is never set, every surface still works via the deterministic keyword router, with zero external calls and zero marginal cost — the LLM is additive.
- **Whether the LLM path is actually live for real users has not been confirmed.** The capability is built and tested; production key configuration is a separate, unverified fact. Pitch language should reflect "LLM-capable, deployment status unconfirmed," not an unqualified claim of live AI-powered assistance.
- **Any claim describing this as "AI-powered diagnosis" or clinical decision support should be corrected.** What exists is LLM-assisted intent routing and conversational chat with a fixed disclaimer, not a diagnostic or clinical decision-support system.

---

## 4. Open items for follow-up diligence

1. Read `apps/api/src/modules/eligibility/eligibility.service.ts` and `eligibility.core.ts` in full to independently confirm the donation-eligibility rules table (expected deterministic, given the calling code, but not read line-by-line here).
2. Read the `apps/mobile/lib/features/health_ai/*` Dart files to confirm whether "report interpretation" is (a) client-side display of API-provided output, (b) a local heuristic, or (c) not yet wired to any backend endpoint.
3. Confirm directly against Render/platform secrets whether `ANTHROPIC_API_KEY` is set in the live production environment, to establish whether the LLM path is actually live for real users versus merely built and available.
