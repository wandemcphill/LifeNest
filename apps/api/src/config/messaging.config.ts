export type EmailProviderName = 'log' | 'smtp' | 'resend';
export type SmsProviderName = 'log' | 'termii' | 'twilio';
export type PushProviderName = 'disabled' | 'fcm';

export interface MessagingConfig {
  email: {
    provider: EmailProviderName;
    from: string;
    resend: {
      apiKey?: string;
      from?: string;
      baseUrl: string;
      timeoutMs: number;
    };
    smtp: {
      host?: string;
      port: number;
      username?: string;
      password?: string;
      from?: string;
      secure: boolean;
      requireTls: boolean;
      timeoutMs: number;
    };
  };
  sms: {
    provider: SmsProviderName;
    termii: {
      apiKey?: string;
      senderId?: string;
      channel: string;
      baseUrl: string;
      timeoutMs: number;
    };
    twilio: {
      accountSid?: string;
      authToken?: string;
      from?: string;
      baseUrl: string;
      timeoutMs: number;
    };
  };
  push: {
    provider: PushProviderName;
    fcm: {
      serverKey?: string;
      accessToken?: string;
      projectId?: string;
      baseUrl: string;
      timeoutMs: number;
    };
  };
  queue: {
    enabled: boolean;
    workerEnabled: boolean;
    concurrency: number;
  };
}

export function messagingConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): MessagingConfig {
  return {
    email: {
      provider: providerValue(env.EMAIL_PROVIDER, ['log', 'smtp', 'resend'], 'log'),
      from: env.EMAIL_FROM || env.SMTP_FROM || env.RESEND_FROM || 'LifeNest <no-reply@example.com>',
      resend: {
        apiKey: optional(env.RESEND_API_KEY),
        from: optional(env.RESEND_FROM),
        baseUrl: env.RESEND_BASE_URL || 'https://api.resend.com',
        timeoutMs: positiveInt(env.RESEND_TIMEOUT_MS, 10_000),
      },
      smtp: {
        host: optional(env.SMTP_HOST),
        port: positiveInt(env.SMTP_PORT, 587),
        username: optional(env.SMTP_USERNAME),
        password: optional(env.SMTP_PASSWORD),
        from: optional(env.SMTP_FROM),
        secure: booleanValue(env.SMTP_SECURE, false),
        requireTls: booleanValue(env.SMTP_REQUIRE_TLS, true),
        timeoutMs: positiveInt(env.SMTP_TIMEOUT_MS, 10_000),
      },
    },
    sms: {
      provider: providerValue(env.SMS_PROVIDER, ['log', 'termii', 'twilio'], 'log'),
      termii: {
        apiKey: optional(env.TERMII_API_KEY),
        senderId: optional(env.TERMII_SENDER_ID),
        channel: env.TERMII_CHANNEL || 'generic',
        baseUrl: env.TERMII_BASE_URL || 'https://api.ng.termii.com',
        timeoutMs: positiveInt(env.TERMII_TIMEOUT_MS, 10_000),
      },
      twilio: {
        accountSid: optional(env.TWILIO_ACCOUNT_SID),
        authToken: optional(env.TWILIO_AUTH_TOKEN),
        from: optional(env.TWILIO_FROM),
        baseUrl: env.TWILIO_BASE_URL || 'https://api.twilio.com',
        timeoutMs: positiveInt(env.TWILIO_TIMEOUT_MS, 10_000),
      },
    },
    push: {
      provider: providerValue(env.PUSH_PROVIDER, ['disabled', 'fcm'], 'disabled'),
      fcm: {
        serverKey: optional(env.FCM_SERVER_KEY),
        accessToken: optional(env.FCM_ACCESS_TOKEN),
        projectId: optional(env.FCM_PROJECT_ID),
        baseUrl: env.FCM_BASE_URL || 'https://fcm.googleapis.com',
        timeoutMs: positiveInt(env.FCM_TIMEOUT_MS, 10_000),
      },
    },
    queue: {
      enabled: !disabledValue(env.MESSAGING_QUEUE_ENABLED),
      workerEnabled: !disabledValue(env.MESSAGING_WORKER_ENABLED),
      concurrency: positiveInt(env.MESSAGING_QUEUE_CONCURRENCY, 5),
    },
  };
}

function providerValue<T extends string>(
  raw: string | undefined,
  allowed: readonly T[],
  fallback: T,
): T {
  const normalized = `${raw || ''}`.trim().toLowerCase() as T;
  return allowed.includes(normalized) ? normalized : fallback;
}

function optional(value: string | undefined): string | undefined {
  const normalized = `${value || ''}`.trim();
  return normalized || undefined;
}

function positiveInt(value: string | number | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function booleanValue(value: string | undefined, fallback: boolean): boolean {
  const normalized = `${value || ''}`.trim().toLowerCase();
  if (!normalized) {
    return fallback;
  }

  return ['1', 'true', 'yes', 'on'].includes(normalized);
}

function disabledValue(value: string | undefined): boolean {
  const normalized = `${value || ''}`.trim().toLowerCase();
  return ['0', 'false', 'off', 'disabled'].includes(normalized);
}
