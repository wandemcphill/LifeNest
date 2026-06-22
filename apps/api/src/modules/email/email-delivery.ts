import type { EmailProvider } from './email-provider.interface';

/**
 * Email delivery core invoked by the BullMQ `email` queue processor.
 * Dependency-injected and decorator-free so it runs in the worker (outside Nest
 * DI) and is unit-testable.
 */
export interface EmailDeliveryRow {
  id: string;
  to: string;
  template: string;
  subject: string;
  html: string;
  text: string;
  attempts: number;
}

export interface EmailDeliveryDeps {
  provider: EmailProvider;
  loadEmail(emailId: string): Promise<EmailDeliveryRow | null>;
  markSent(emailId: string, providerMessageId: string | null, provider: string): Promise<void>;
  markFailed(emailId: string, error: string, provider: string): Promise<void>;
}

export interface EmailDeliveryOutcome {
  emailId: string;
  status: 'sent' | 'not_accepted' | 'failed' | 'missing';
  provider: string;
  providerMessageId: string | null;
  retryable: boolean;
  error: string | null;
}

export async function deliverEmail(
  deps: EmailDeliveryDeps,
  emailId: string,
): Promise<EmailDeliveryOutcome> {
  const row = await deps.loadEmail(emailId);
  if (!row) {
    return {
      emailId,
      status: 'missing',
      provider: deps.provider.name,
      providerMessageId: null,
      retryable: false,
      error: 'EmailDelivery row not found',
    };
  }

  try {
    const result = await deps.provider.send({
      to: row.to,
      subject: row.subject,
      html: row.html,
      text: row.text,
      tags: { template: row.template, emailId: row.id },
    });

    if (!result.accepted) {
      // No provider configured (noop) — record but do not retry forever.
      await deps.markFailed(emailId, 'no email provider configured', result.provider);
      return {
        emailId,
        status: 'not_accepted',
        provider: result.provider,
        providerMessageId: null,
        retryable: false,
        error: 'no email provider configured',
      };
    }

    await deps.markSent(emailId, result.providerMessageId, result.provider);
    return {
      emailId,
      status: 'sent',
      provider: result.provider,
      providerMessageId: result.providerMessageId,
      retryable: false,
      error: null,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'email send threw';
    await deps.markFailed(emailId, message, deps.provider.name);
    // Provider/transport errors are transient → retry via BullMQ backoff.
    return {
      emailId,
      status: 'failed',
      provider: deps.provider.name,
      providerMessageId: null,
      retryable: true,
      error: message,
    };
  }
}
