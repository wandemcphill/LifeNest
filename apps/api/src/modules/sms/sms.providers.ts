import { Buffer } from 'node:buffer';
import { messagingConfigFromEnv } from '../../config/messaging.config';
import { logRuntimeEvent } from '../../common/observability/runtime-logger';
import type {
  SmsFailureState,
  SmsProviderInterface,
  SmsSendInput,
  SmsSendResult,
} from './sms.types';

export class LogSmsProvider implements SmsProviderInterface {
  readonly provider = 'log' as const;

  async send(input: SmsSendInput): Promise<SmsSendResult> {
    logRuntimeEvent({
      event: 'messaging.sms.log_provider.accepted',
      correlation: input.correlation,
      metadata: {
        channel: 'sms',
        provider: this.provider,
        messageId: input.messageId,
        notificationId: input.notificationId,
        status: 'accepted',
      },
    });

    return {
      accepted: true,
      providerMessageId: `sms-log:${input.messageId || Date.now()}`,
      retryable: false,
      provider: this.provider,
    };
  }
}

export class TermiiSmsProvider implements SmsProviderInterface {
  readonly provider = 'termii' as const;

  async send(input: SmsSendInput): Promise<SmsSendResult> {
    const config = messagingConfigFromEnv().sms.termii;

    if (!config.apiKey || !config.senderId) {
      return failure(this.provider, 'missing_configuration', false);
    }

    if (!normalized(input.to)) {
      return failure(this.provider, 'invalid_recipient', false);
    }

    try {
      const response = await fetchWithTimeout(
        `${trimTrailingSlash(config.baseUrl)}/api/sms/send`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            api_key: config.apiKey,
            to: input.to,
            from: config.senderId,
            sms: input.body,
            type: 'plain',
            channel: config.channel,
          }),
        },
        config.timeoutMs,
      );
      const body = await parseJson(response);

      if (response.ok) {
        return {
          accepted: true,
          providerMessageId:
            optionalString(body.message_id) ||
            optionalString(body.messageId) ||
            optionalString(body.id),
          retryable: false,
          provider: this.provider,
          statusCode: response.status,
        };
      }

      return failure(this.provider, failureStateForStatus(response.status), retryableStatus(response.status), response.status);
    } catch (error) {
      return failure(this.provider, error instanceof TimeoutError ? 'provider_timeout' : 'provider_exception', true);
    }
  }
}

export class TwilioSmsProvider implements SmsProviderInterface {
  readonly provider = 'twilio' as const;

  async send(input: SmsSendInput): Promise<SmsSendResult> {
    const config = messagingConfigFromEnv().sms.twilio;

    if (!config.accountSid || !config.authToken || !config.from) {
      return failure(this.provider, 'missing_configuration', false);
    }

    if (!normalized(input.to)) {
      return failure(this.provider, 'invalid_recipient', false);
    }

    const form = new URLSearchParams({
      To: input.to,
      From: config.from,
      Body: input.body,
    });

    try {
      const response = await fetchWithTimeout(
        `${trimTrailingSlash(config.baseUrl)}/2010-04-01/Accounts/${config.accountSid}/Messages.json`,
        {
          method: 'POST',
          headers: {
            authorization: `Basic ${Buffer.from(`${config.accountSid}:${config.authToken}`).toString('base64')}`,
            'content-type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        },
        config.timeoutMs,
      );
      const body = await parseJson(response);

      if (response.ok) {
        return {
          accepted: true,
          providerMessageId: optionalString(body.sid) || optionalString(body.id),
          retryable: false,
          provider: this.provider,
          statusCode: response.status,
        };
      }

      return failure(this.provider, failureStateForStatus(response.status), retryableStatus(response.status), response.status);
    } catch (error) {
      return failure(this.provider, error instanceof TimeoutError ? 'provider_timeout' : 'provider_exception', true);
    }
  }
}

export function createSmsProvider(): SmsProviderInterface {
  const provider = messagingConfigFromEnv().sms.provider;

  switch (provider) {
    case 'termii':
      return new TermiiSmsProvider();
    case 'twilio':
      return new TwilioSmsProvider();
    case 'log':
    default:
      return new LogSmsProvider();
  }
}

function failure(
  provider: SmsSendResult['provider'],
  failureState: SmsFailureState,
  retryable: boolean,
  statusCode?: number,
): SmsSendResult {
  return {
    accepted: false,
    retryable,
    failureState,
    provider,
    statusCode,
  };
}

function failureStateForStatus(status: number): SmsFailureState {
  if (status === 401 || status === 403) {
    return 'authentication_failed';
  }
  if (status === 408) {
    return 'provider_timeout';
  }
  if (status === 429) {
    return 'provider_rate_limited';
  }
  if (status >= 500) {
    return 'provider_unavailable';
  }
  return 'provider_rejected';
}

function retryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      throw new TimeoutError();
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function parseJson(response: Response): Promise<Record<string, unknown>> {
  try {
    const parsed = await response.json();
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {};
  } catch {
    return {};
  }
}

function optionalString(value: unknown): string | undefined {
  const normalized = `${value || ''}`.trim();
  return normalized || undefined;
}

function normalized(value: string): string {
  return `${value || ''}`.trim();
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

class TimeoutError extends Error {
  constructor() {
    super('provider_timeout');
    this.name = 'TimeoutError';
  }
}
