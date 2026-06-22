/**
 * Provider-agnostic transactional email contract.
 *
 * Implementations: ResendProvider (preferred) → SesProvider → PostmarkProvider.
 * Selection is handled by {@link createEmailProvider} based on environment.
 */
export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  from?: string;
  replyTo?: string;
  tags?: Record<string, string>;
}

export interface SendEmailResult {
  /** Provider-assigned message id, when the provider returns one. */
  providerMessageId: string | null;
  provider: EmailProviderName;
  accepted: boolean;
}

export type EmailProviderName = 'resend' | 'ses' | 'postmark' | 'noop';

export interface EmailProvider {
  readonly name: EmailProviderName;
  /**
   * Send a single email. MUST throw on a transient/provider error so the queue
   * can retry. Returns an accepted result only when the provider acknowledged it.
   */
  send(input: SendEmailInput): Promise<SendEmailResult>;
}
