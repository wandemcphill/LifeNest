import { createHash, createHmac } from 'node:crypto';
import type {
  EmailProvider,
  SendEmailInput,
  SendEmailResult,
} from '../email-provider.interface';

/**
 * AWS SES v2 provider — second-choice. Signs requests with SigV4 using
 * node:crypto only (no aws-sdk dependency), matching this repo's zero-dep
 * signing pattern used in the production validation scripts.
 */
export class SesProvider implements EmailProvider {
  readonly name = 'ses' as const;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly region: string;
  private readonly defaultFrom: string;
  private readonly sessionToken?: string;
  private readonly now: () => Date;

  constructor(
    accessKeyId: string,
    secretAccessKey: string,
    region: string,
    defaultFrom: string,
    sessionToken?: string,
    now: () => Date = () => new Date(),
  ) {
    this.accessKeyId = accessKeyId;
    this.secretAccessKey = secretAccessKey;
    this.region = region;
    this.defaultFrom = defaultFrom;
    this.sessionToken = sessionToken;
    this.now = now;
  }

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    const host = `email.${this.region}.amazonaws.com`;
    const path = '/v2/email/outbound-emails';
    const body = JSON.stringify({
      FromEmailAddress: input.from ?? this.defaultFrom,
      Destination: { ToAddresses: [input.to] },
      ReplyToAddresses: input.replyTo ? [input.replyTo] : undefined,
      Content: {
        Simple: {
          Subject: { Data: input.subject, Charset: 'UTF-8' },
          Body: {
            Html: { Data: input.html, Charset: 'UTF-8' },
            Text: { Data: input.text, Charset: 'UTF-8' },
          },
        },
      },
    });

    const headers = this.sign('POST', host, path, body);

    const response = await fetch(`https://${host}${path}`, {
      method: 'POST',
      headers,
      body,
    });

    if (!response.ok) {
      const detail = (await response.text().catch(() => '')).slice(0, 500);
      throw new Error(`SES send failed (${response.status}): ${detail}`);
    }

    const json = (await response.json().catch(() => ({}))) as { MessageId?: string };
    return {
      providerMessageId: json.MessageId ?? null,
      provider: this.name,
      accepted: true,
    };
  }

  private sign(
    method: string,
    host: string,
    path: string,
    body: string,
  ): Record<string, string> {
    const service = 'ses';
    const now = this.now();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);

    const payloadHash = createHash('sha256').update(body).digest('hex');
    const canonicalHeaders =
      `content-type:application/json\n` +
      `host:${host}\n` +
      `x-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n` +
      (this.sessionToken ? `x-amz-security-token:${this.sessionToken}\n` : '');
    const signedHeaders =
      'content-type;host;x-amz-content-sha256;x-amz-date' +
      (this.sessionToken ? ';x-amz-security-token' : '');

    const canonicalRequest = [
      method,
      path,
      '',
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const scope = `${dateStamp}/${this.region}/${service}/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      scope,
      createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');

    const kDate = createHmac('sha256', `AWS4${this.secretAccessKey}`).update(dateStamp).digest();
    const kRegion = createHmac('sha256', kDate).update(this.region).digest();
    const kService = createHmac('sha256', kRegion).update(service).digest();
    const kSigning = createHmac('sha256', kService).update('aws4_request').digest();
    const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    const authorization =
      `AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${scope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Amz-Content-Sha256': payloadHash,
      'X-Amz-Date': amzDate,
      Authorization: authorization,
    };
    if (this.sessionToken) headers['X-Amz-Security-Token'] = this.sessionToken;
    return headers;
  }
}
