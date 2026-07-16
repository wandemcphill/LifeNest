// Decorator-free LLM router for the "Ask LifeNest" assistant.
//
// This calls an LLM (Anthropic Messages API) purely to (a) understand intent
// and (b) extract structured parameters from free text — it is FORCED to pick
// one of a fixed set of tools (tool_choice: 'any') and never allowed to emit
// unconstrained clinical text. The actual triage LOGIC still runs through the
// deterministic rules in assistant.service.ts; the LLM never diagnoses.
//
// IMPORTANT — donation-eligibility content NEVER reaches this module. Messages
// that mention donation/blood/plasma/etc. (or arrive in the `life_network`
// context) can include sensitive disclosures (HIV/hepatitis status, pregnancy,
// recent surgery) and are routed to the fully in-process rules engine by
// assistant.service.ts *before* this client is ever called — this module has
// no `eligibility_check` tool at all, so the model cannot be asked to see that
// text even by mistake. If the call fails, times out, or no API key is
// configured, the caller falls back to the regex-based router — this module
// fails closed, not open.

export type AssistantLlmIntent =
  | { tool: 'specialist_triage'; specialty: string }
  | { tool: 'general_reply'; message: string };

const SPECIALTIES = [
  'cardiologist',
  'dermatologist',
  'dentist',
  'gynaecologist',
  'paediatrician',
  'mental health professional',
  'ophthalmologist',
  'general practitioner',
] as const;

const SYSTEM_PROMPT = `You are the routing layer behind "Ask LifeNest", a healthcare/creator-economy
super-app assistant. You NEVER diagnose and NEVER give definitive medical advice — a rules engine
and a verified professional always make those calls, not you. You are never shown donation-
eligibility questions (those are handled entirely elsewhere, in-process) — you only ever see
symptom/care questions or general conversation. Your only job is to pick exactly one tool per turn:

- specialist_triage: the user describes a symptom or wants to see a doctor. Pick exactly one
  specialty from the allowed list that best matches.
- general_reply: anything else (greetings, small talk, "what can you do"). Keep it under 200
  characters, friendly, and make no clinical claims of any kind.

Always call exactly one tool.`;

const TOOLS = [
  {
    name: 'specialist_triage',
    description: 'Route a symptom description to the single best-matching specialist category.',
    input_schema: {
      type: 'object',
      properties: {
        specialty: { type: 'string' as const, enum: [...SPECIALTIES] },
      },
      required: ['specialty'],
    },
  },
  {
    name: 'general_reply',
    description: 'Anything else — a short, non-clinical conversational reply.',
    input_schema: {
      type: 'object',
      properties: { message: { type: 'string' as const } },
      required: ['message'],
    },
  },
];

export interface AssistantLlmConfig {
  apiKey: string;
  model: string;
  baseUrl: string;
  timeoutMs: number;
}

export function loadAssistantLlmConfig(): AssistantLlmConfig | null {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return null;
  return {
    apiKey,
    model: process.env.ASSISTANT_LLM_MODEL || 'claude-haiku-4-5-20251001',
    baseUrl: process.env.ANTHROPIC_BASE_URL || 'https://api.anthropic.com',
    timeoutMs: Number(process.env.ASSISTANT_LLM_TIMEOUT_MS || 8000),
  };
}

export async function routeWithLlm(
  config: AssistantLlmConfig,
  input: { context: string; message: string },
): Promise<AssistantLlmIntent> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);

  try {
    const res = await fetch(`${config.baseUrl}/v1/messages`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': config.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: 512,
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        tool_choice: { type: 'any' },
        messages: [
          {
            role: 'user',
            content: `Context: ${input.context}\nMessage: ${input.message}`,
          },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`Anthropic API returned ${res.status}`);
    }

    const data = (await res.json()) as {
      content: Array<{ type: string; name?: string; input?: Record<string, unknown> }>;
    };

    const toolUse = data.content.find((block) => block.type === 'tool_use');
    if (!toolUse || !toolUse.name) {
      throw new Error('Model did not return a tool_use block');
    }

    if (toolUse.name === 'specialist_triage') {
      const specialty = String(toolUse.input?.specialty || 'general practitioner');
      return {
        tool: 'specialist_triage',
        specialty: (SPECIALTIES as readonly string[]).includes(specialty)
          ? specialty
          : 'general practitioner',
      };
    }

    return {
      tool: 'general_reply',
      message: String(toolUse.input?.message || '').slice(0, 400),
    };
  } finally {
    clearTimeout(timeout);
  }
}
