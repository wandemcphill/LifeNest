import type { PushProviderName } from '../../config/messaging.config';
import type { CorrelationIds } from '../../common/observability/runtime-logger';

export type PushFailureState =
  | 'provider_disabled'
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

export interface PushSendInput {
  messageId?: string;
  notificationId?: string;
  userId?: string;
  token?: string;
  title?: string;
  body?: string;
  data?: Record<string, string>;
  payload?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  correlation?: CorrelationIds;
}

export interface PushQueuePayload extends PushSendInput {
  messageId: string;
  requestedAt: string;
}

export interface PushSendResult {
  accepted: boolean;
  providerMessageId?: string;
  retryable: boolean;
  failureState?: PushFailureState;
  provider?: PushProviderName | 'bullmq';
  statusCode?: number;
}

export interface PushProviderInterface {
  readonly provider: PushProviderName;
  send(input: PushSendInput): Promise<PushSendResult>;
}
