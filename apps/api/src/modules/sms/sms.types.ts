import type { SmsProviderName } from '../../config/messaging.config';
import type { CorrelationIds } from '../../common/observability/runtime-logger';

export type SmsFailureState =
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

export interface SmsSendInput {
  messageId?: string;
  notificationId?: string;
  to: string;
  body: string;
  metadata?: Record<string, unknown>;
  correlation?: CorrelationIds;
}

export interface SmsQueuePayload extends SmsSendInput {
  messageId: string;
  requestedAt: string;
}

export interface SmsSendResult {
  accepted: boolean;
  providerMessageId?: string;
  retryable: boolean;
  failureState?: SmsFailureState;
  provider?: SmsProviderName | 'bullmq';
  statusCode?: number;
}

export interface SmsProviderInterface {
  readonly provider: SmsProviderName;
  send(input: SmsSendInput): Promise<SmsSendResult>;
}
