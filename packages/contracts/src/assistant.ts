// "Ask LifeNest" — the pervasive, grounded AI assistant.
//
// Guardrails encoded here:
//  - The assistant calls internal services as TOOLS under the caller's
//    permissions; it does not free-form over sensitive data.
//  - Replies are educational only, always carry disclaimers, and defer clinical
//    decisions (including donation eligibility) to a verified professional/facility.

export const ASSISTANT_TOOLS = [
  'eligibility_check',
  'specialist_triage',
  'provider_discovery',
  'medication_info',
  'booking',
  'org_onboarding', // staff-facing console copilot
  'analytics_query',
] as const;

export type AssistantTool = (typeof ASSISTANT_TOOLS)[number];

// Context is injected per screen so the assistant is domain-aware.
export const ASSISTANT_CONTEXTS = [
  'general',
  'life_network',
  'consultations',
  'marketplace',
  'feed',
  'institution_console',
] as const;

export type AssistantContext = (typeof ASSISTANT_CONTEXTS)[number];

export interface AssistantMessageInput {
  readonly context: AssistantContext;
  readonly message: string;
  // Do NOT send raw sensitive data; the server resolves it via tools under the
  // caller's permissions.
  readonly locale?: string;
}

export interface AssistantSuggestedAction {
  readonly label: string;
  readonly route?: string;
}

export interface AssistantReply {
  readonly reply: string;
  readonly usedTools: readonly AssistantTool[];
  // Always includes an educational/"confirm with a verified professional" note.
  readonly disclaimers: readonly string[];
  readonly suggestedActions?: readonly AssistantSuggestedAction[];
}
