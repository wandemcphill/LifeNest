import type {
  EmailProvider,
  SendEmailInput,
  SendEmailResult,
} from '../email-provider.interface';

/** Resend (https://resend.com) — preferred provider. Uses the global fetch. */
export class ResendProvider implements EmailProvider {
  readonly name = 'resend' as const;
  private readonly apiKey: string;
  private readonly defaultFrom: string;

  constructor(apiKey: string, defaultFrom: string) {
    this.apiKey = apiKey;
    this.defaultFrom = defaultFrom;
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: input.from ?? this.defaultFrom,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
        reply_to: input.replyTo,
        tags: input.tags
          ? Object.entries(input.tags).map(([name, value]) => ({ name, value }))
          : undefined,
      }),
    });

    if (!response.ok) {
      const detail = await safeBody(response);
      throw new Error(`Resend send failed (${response.status}): ${detail}`);
    }

    const json = (await response.json().catch(() => ({}))) as { id?: string };
    return {
      providerMessageId: json.id ?? null,
      provider: this.name,
      accepted: true,
    };
  }
}

async function safeBody(response: Response): Promise<string> {
  try {
    return (await response.text()).slice(0, 500);
  } catch {
    return '<no body>';
  }
}
