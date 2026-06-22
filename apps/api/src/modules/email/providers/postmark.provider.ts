import type {
  EmailProvider,
  SendEmailInput,
  SendEmailResult,
} from '../email-provider.interface';

/** Postmark (https://postmarkapp.com) — third-choice provider. */
export class PostmarkProvider implements EmailProvider {
  readonly name = 'postmark' as const;
  private readonly serverToken: string;
  private readonly defaultFrom: string;
  private readonly messageStream: string;

  constructor(
    serverToken: string,
    defaultFrom: string,
    messageStream = process.env.POSTMARK_MESSAGE_STREAM ?? 'outbound',
  ) {
    this.serverToken = serverToken;
    this.defaultFrom = defaultFrom;
    this.messageStream = messageStream;
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const response = await fetch('https://api.postmarkapp.com/email', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Postmark-Server-Token': this.serverToken,
      },
      body: JSON.stringify({
        From: input.from ?? this.defaultFrom,
        To: input.to,
        Subject: input.subject,
        HtmlBody: input.html,
        TextBody: input.text,
        ReplyTo: input.replyTo,
        MessageStream: this.messageStream,
      }),
    });

    const json = (await response.json().catch(() => ({}))) as {
      MessageID?: string;
      Message?: string;
      ErrorCode?: number;
    };

    if (!response.ok || (json.ErrorCode && json.ErrorCode !== 0)) {
      throw new Error(
        `Postmark send failed (${response.status}/${json.ErrorCode ?? '?'}): ${json.Message ?? 'unknown'}`,
      );
    }

    return {
      providerMessageId: json.MessageID ?? null,
      provider: this.name,
      accepted: true,
    };
  }
}
