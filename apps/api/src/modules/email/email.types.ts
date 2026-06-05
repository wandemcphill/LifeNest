import type { EmailProviderName } from '../../config/messaging.config';
import type { CorrelationIds } from '../../common/observability/runtime-logger';

export type EmailFailureState =
  | 'invalid_payload'
  | 'invalid_recipient'
  | 'missing_configuration'
  | 'authentication_failed'
  | 'provider_rejected'
  | 'provider_rate_limited'
  | 'provider_unavailable'
  | 'provider_timeout'
  | 'provider_exception'
  | 'queue_unavailable'
  | 'messaging_queue_disabled'
  | 'unknown_failure';

export interface EmailSendInput {
  messageId?: string;
  notificationId?: string;
  to: string | string[];
  from?: string;
  replyTo?: string;
  subject: string;
  text?: string;
  html?: string;
  metadata?: Record<string, unknown>;
  correlation?: CorrelationIds;
}

export interface EmailQueuePayload extends EmailSendInput {
  messageId: string;
  requestedAt: string;
}

export interface EmailSendResult {
  accepted: boolean;
  providerMessageId?: string;
  retryable: boolean;
  failureState?: EmailFailureState;
  provider?: EmailProviderName | 'bullmq';
  statusCode?: number;
}

export interface EmailProviderInterface {
  readonly provider: EmailProviderName;
  send(input: EmailSendInput): Promise<EmailSendResult>;
}
