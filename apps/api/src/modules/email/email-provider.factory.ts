import { Logger } from '@nestjs/common';
import type {
  EmailProvider,
  SendEmailInput,
  SendEmailResult,
} from './email-provider.interface';
import { ResendProvider } from './providers/resend.provider';
import { SesProvider } from './providers/ses.provider';
import { PostmarkProvider } from './providers/postmark.provider';

const logger = new Logger('EmailProviderFactory');

/**
 * No-op fallback when no provider is configured. It does NOT pretend to deliver:
 * it logs loudly and reports the email as not accepted so callers/audit can see
 * that nothing was actually sent.
 */
export class NoopEmailProvider implements EmailProvider {
  readonly name = 'noop' as const;

  async send(input: SendEmailInput): Promise<SendEmailResult> {
    logger.warn(
      `No email provider configured — "${input.subject}" to ${input.to} was NOT sent. ` +
        'Set RESEND_API_KEY, or AWS SES, or POSTMARK_SERVER_TOKEN.',
    );
    return { providerMessageId: null, provider: this.name, accepted: false };
  }
}

function defaultFrom(): string {
  return process.env.EMAIL_FROM ?? 'LifeNest <no-reply@lifenest.example>';
}

/**
 * Selects a provider by environment, in the required precedence order:
 * Resend → AWS SES → Postmark → Noop.
 */
export function createEmailProvider(
  env: NodeJS.ProcessEnv = process.env,
): EmailProvider {
  const from = defaultFrom();

  if (env.RESEND_API_KEY) {
    return new ResendProvider(env.RESEND_API_KEY, from);
  }

  if (env.AWS_SES_ACCESS_KEY_ID && env.AWS_SES_SECRET_ACCESS_KEY && env.AWS_SES_REGION) {
    return new SesProvider(
      env.AWS_SES_ACCESS_KEY_ID,
      env.AWS_SES_SECRET_ACCESS_KEY,
      env.AWS_SES_REGION,
      from,
      env.AWS_SES_SESSION_TOKEN,
    );
  }

  if (env.POSTMARK_SERVER_TOKEN) {
    return new PostmarkProvider(env.POSTMARK_SERVER_TOKEN, from);
  }

  return new NoopEmailProvider();
}
