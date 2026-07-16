# LifeNest — AI Architecture (Technical Due Diligence)

*This document exists to answer one question precisely: what, in code, does
LifeNest's "AI" actually do today? The short answer: there is no third-party LLM
integration in this repository. The "Setup copilot" (Console) and "Ask LifeNest"
(mobile) experiences are powered by a single deterministic, regex/keyword-based
rules and tool-routing engine. This is stated in the codebase's own doc comments,
not inferred by this report.*

---

## 1. The core finding

**File:** `apps/api/src/modules/assistant/assistant.service.ts` (156 lines, read in
full).

The class's own doc comment (`:33-42`):

> `"Ask LifeNest" — a grounded assistant orchestrator. It routes a message to
> internal TOOLS (eligibility engine, specialist triage) under the caller's
> context, rather than free-forming over sensitive data. It is educational only,
> never diagnoses, never decides eligibility (the rules engine + a verified
> facility do), and always carries a defer-to-professional disclaimer.`
>
> `"A large-language model can slot in behind this same interface later; the tool
> routing, grounding, and safety rails stay the same."`

That second sentence is the codebase itself confirming: **no LLM is wired in yet.**
The interface is *designed* to make an eventual LLM swap-in low-risk (same
`reply()` contract, same disclaimer/tool-routing shell) — but as shipped, it is not
using one.

### 1.1 How `AssistantService.reply()` actually works

The entire "understanding" of user input is a sequence of regular-expression
tests against a lower-cased copy of the message (`:47-129`):

```ts
reply(input: { context: AssistantContext; message: string }): AssistantReply {
  const text = (input.message || '').toLowerCase();
  ...
  if (input.context === 'institution_console') {
    return { reply: 'I can help you set up your organization ...', usedTools: ['org_onboarding'], ... };
  }
  if (input.context === 'life_network' || /donat|blood|eligib|plasma|platelet|donor/.test(text)) {
    const answers = this.extractEligibilityAnswers(text);
    ...
  }
  if (/pain|fever|headache|symptom|sick|unwell|hurts?|see a doctor|consult/.test(text)) {
    const specialty = this.triage(text);
    ...
  }
  // General fallback
  return { reply: 'I can help you check donation eligibility, find care, ...', usedTools: [], ... };
}
```

Concretely:

- **Console "Setup copilot"** (`context === 'institution_console'`): a single
  hard-coded canned reply plus three fixed route suggestions
  (`/console/profile`, `/console/services`, `/console/staff`) — `:52-64`. There is
  no branching on the *content* of the message in this path at all; the reply is
  identical for every institution-console message.
- **"Ask LifeNest" donation/eligibility path**: keyword-matches
  `donat|blood|eligib|plasma|platelet|donor` (`:70`), then
  `extractEligibilityAnswers()` runs seven more independent regex tests
  (malaria, tattoo/piercing, pregnancy, surgery, "feeling unwell", HIV,
  hepatitis — `:131-142`) to populate a boolean-answer struct, which is handed to
  `EligibilityService.check('blood', answers)` — a **separate, injected rules
  engine** (`../eligibility/eligibility.service.ts`, not itself read in this pass)
  that returns one of a small set of categorical results
  (`eligible` / `deferred_permanent` / other) plus canned `reasons` strings
  (`:76-90`). No model inference occurs; it is regex extraction feeding a rules
  table.
- **Symptom/triage path**: one more keyword test
  (`pain|fever|headache|symptom|sick|unwell|hurts?|see a doctor|consult`, `:103`)
  routes to `triage(text)`, an **eight-branch if/else chain** mapping keyword hits
  to a specialty string (cardiologist, dermatologist, dentist, gynaecologist,
  paediatrician, "mental health professional", ophthalmologist, else "general
  practitioner" — `:144-154`). This is the entirety of the "AI triage" logic.
- **Fallback**: a static menu reply with two suggested routes (`:117-128`).

There is no conversation memory, no embedding/similarity search, no ranking model,
and no confidence scoring beyond which regex matched first. Every reply is one of
a small, enumerable set of template strings.

### 1.2 Confirming there is no LLM SDK in the dependency/import graph

- `package.json` (root) dependencies/devDependencies list only NestJS core packages,
  `class-transformer`/`class-validator`, `@prisma/fetch-engine`, `typescript`, and a
  handful of build utilities (`luxon`, `iterare`, `@mapbox/node-pre-gyp`) — **no**
  `openai`, `@anthropic-ai/sdk`, `langchain`, `@google/generative-ai`, or similar
  package appears anywhere in the root manifest (`package.json:79-93`).
- No import of `openai`, `anthropic`, `@anthropic-ai/*`, `langchain`, or a
  `gpt-*`/model-name string was found in the assistant module or its immediate
  dependency (`eligibility.service.ts`, `eligibility.core.ts` — imported at
  `assistant.service.ts:2-3`). A full-repo grep for these terms was attempted but
  the automated search tooling in this environment timed out on the full
  `node_modules`-inclusive tree; the targeted read of the assistant module (the
  only place either "Setup copilot" or "Ask LifeNest" could plausibly be
  implemented, per the product overview) is the direct evidence, and its own
  doc-comment independently corroborates the "not an LLM yet" conclusion. A
  diligence team wanting an exhaustive repo-wide negative-search guarantee should
  run `grep -RIl -i -e openai -e anthropic -e langchain --exclude-dir=node_modules`
  against a clone.

### 1.3 Mobile-side "AI" surfaces

`apps/mobile/lib/features/health_ai/` exists as a Flutter feature folder
(`report_interpretation_repository.dart`, `report_interpretation.dart`,
`report_interpretation_screen.dart`, `ai_health_safety_panel.dart`,
`report_interpretation_result_panel.dart` — confirmed present via directory
listing). A separate `ai_confidence_notice.dart` widget exists under
`features/feed/widgets/`. These were **not read in depth** for this report — their
directory names suggest a UI shell for surfacing report-interpretation output
(likely consuming the same rules-engine-backed API, or a placeholder) with an
explicit "confidence" disclaimer widget, which is consistent with the
disclaimer-first design philosophy seen server-side. **This should be verified
directly against the Dart source before being cited as evidence of any additional
AI capability** — this report does not claim more than "the folder and file names
exist."

---

## 2. Classification: implemented vs. stubbed vs. planned

| Capability | Status | Evidence |
|---|---|---|
| Regex/keyword intent routing (`AssistantService.reply`) | **Implemented & verified** | `assistant.service.ts:47-129` |
| Blood/plasma/platelet donation eligibility rules engine | **Implemented (separate module), invoked, not independently audited** | `assistant.service.ts:2-3,76-90`; `eligibility.service.ts` not read |
| Specialist triage keyword mapping | **Implemented & verified** | `assistant.service.ts:103,144-154` |
| Institution-console onboarding copilot | **Implemented & verified** — static, context-only, not message-content-aware | `assistant.service.ts:52-64` |
| Medical disclaimer on every reply path except institution-console | **Implemented & verified** | `assistant.service.ts:30-31,49,95,110,123` |
| Third-party LLM (OpenAI/Anthropic/etc.) integration | **Not found in code** | No SDK in `package.json`; class doc-comment states an LLM "can slot in ... later" (`:40-41`) |
| Mobile `health_ai` report-interpretation feature | **Present as a Flutter feature folder; content/mechanism not verified** | Directory listing only |
| `FEATURE_AI_ASSISTANT` flag | **Implemented as a feature toggle**, default `true` in both `.env.production.example:47` and `render.yaml:226-227` — gates whether the (non-LLM) assistant surfaces are shown, not an ML capability flag | `.env.production.example:47`; `render.yaml:226-227` |

---

## 3. What this means for investors / healthcare execs

- **No hallucination risk from a generative model** exists today, because no
  generative model is called — every "Ask LifeNest" and "Setup copilot" response
  is a hand-authored template selected by keyword match. This is a genuine safety
  advantage for a healthcare-adjacent product at this stage: the system cannot
  say something a clinician didn't pre-approve, because it can only say one of a
  fixed set of sentences.
- **It is also a genuine capability ceiling.** The assistant cannot answer a
  question outside its ~10 hard-coded branches, cannot hold context across turns,
  and cannot handle compound or ambiguous input better than "first regex to match
  wins." Marketing language describing this as "AI" should be read as "rules-based
  automation with an LLM-shaped interface," not as a trained or fine-tuned model.
- **The architecture is genuinely LLM-ready**, in the narrow sense that
  `AssistantService.reply()`'s input/output contract (`AssistantContext`,
  `AssistantReply` with `usedTools`/`disclaimers`/`suggestedActions`) is already
  shaped like a tool-routing wrapper around a model call. Swapping in a real LLM
  would be a contained change to this one service (plus a separate safety-review
  and compliance process for grounding/hallucination controls, which does not
  exist yet because there is no model to ground).
- **Any claim, external or internal, that LifeNest offers "AI-powered diagnosis,"
  "AI health insights" beyond templated triage-routing, or "conversational AI"
  should be corrected or qualified** to reflect the deterministic nature of the
  current implementation, particularly given the healthcare context and the
  regulatory sensitivity of AI-in-health claims.

---

## 4. Open items for follow-up diligence

1. Read `apps/api/src/modules/eligibility/eligibility.service.ts` and
   `eligibility.core.ts` in full to confirm the donation-eligibility rules table
   is itself deterministic (expected, given the calling code, but not read here).
2. Read the `apps/mobile/lib/features/health_ai/*` Dart files to confirm whether
   "report interpretation" is (a) client-side display of API-provided
   rules-engine output, (b) a local heuristic, or (c) not yet wired to any
   backend endpoint (stub UI).
3. Run an exhaustive, `node_modules`-excluded, whole-repo case-insensitive search
   for `openai|anthropic|langchain|gpt-4|gpt-3|huggingface|cohere|gemini` to
   obtain a completed negative-search certificate (this pass's tooling could not
   complete that scan due to environment timeouts, though the targeted read above
   is strong positive evidence for the "no LLM" conclusion).
