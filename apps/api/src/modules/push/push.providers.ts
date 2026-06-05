import { messagingConfigFromEnv } from '../../config/messaging.config';
import type {
  PushFailureState,
  PushProviderInterface,
  PushSendInput,
  PushSendResult,
} from './push.types';

export class DisabledPushProvider implements PushProviderInterface {
  readonly provider = 'disabled' as const;

  async send(): Promise<PushSendResult> {
    return {
      accepted: false,
      retryable: false,
      failureState: 'provider_disabled',
      provider: this.provider,
    };
  }
}

export class FcmPushProvider implements PushProviderInterface {
  readonly provider = 'fcm' as const;

  async send(input: PushSendInput): Promise<PushSendResult> {
    const config = messagingConfigFromEnv().push.fcm;
    const token = `${input.token || ''}`.trim();

    if (!token) {
      return failure(this.provider, 'invalid_recipient', false);
    }

    if (!config.serverKey && !config.accessToken) {
      return failure(this.provider, 'missing_configuration', false);
    }

    try {
      const response = config.accessToken
        ? await this.sendHttpV1(input, token, config)
        : await this.sendLegacy(input, token, config);
      const body = await parseJson(response);

      if (response.ok) {
        return {
          accepted: true,
          providerMessageId:
            optionalString(body.name) ||
            optionalString(body.message_id) ||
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

  private sendLegacy(
    input: PushSendInput,
    token: string,
    config: ReturnType<typeof messagingConfigFromEnv>['push']['fcm'],
  ) {
    return fetchWithTimeout(
      `${trimTrailingSlash(config.baseUrl)}/fcm/send`,
      {
        method: 'POST',
        headers: {
          authorization: `key=${config.serverKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          to: token,
          notification: input.title || input.body
            ? {
                title: input.title,
                body: input.body,
              }
            : undefined,
          data: input.data || safeStringData(input.payload),
        }),
      },
      config.timeoutMs,
    );
  }

  private sendHttpV1(
    input: PushSendInput,
    token: string,
    config: ReturnType<typeof messagingConfigFromEnv>['push']['fcm'],
  ) {
    if (!config.projectId) {
      return Promise.resolve(new Response('{}', { status: 400 }));
    }

    return fetchWithTimeout(
      `${trimTrailingSlash(config.baseUrl)}/v1/projects/${config.projectId}/messages:send`,
      {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.accessToken}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token,
            notification: input.title || input.body
              ? {
                  title: input.title,
                  body: input.body,
                }
              : undefined,
            data: input.data || safeStringData(input.payload),
          },
        }),
      },
      config.timeoutMs,
    );
  }
}

export function createPushProvider(): PushProviderInterface {
  const provider = messagingConfigFromEnv().push.provider;

  switch (provider) {
    case 'fcm':
      return new FcmPushProvider();
    case 'disabled':
    default:
      return new DisabledPushProvider();
  }
}

function failure(
  provider: PushSendResult['provider'],
  failureState: PushFailureState,
  retryable: boolean,
  statusCode?: number,
): PushSendResult {
  return {
    accepted: false,
    retryable,
    failureState,
    provider,
    statusCode,
  };
}

function failureStateForStatus(status: number): PushFailureState {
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

function safeStringData(payload?: Record<string, unknown>): Record<string, string> | undefined {
  if (!payload) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(payload)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([key, value]) => [key, String(value)]),
  );
}

function optionalString(value: unknown): string | undefined {
  const normalized = `${value || ''}`.trim();
  return normalized || undefined;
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
