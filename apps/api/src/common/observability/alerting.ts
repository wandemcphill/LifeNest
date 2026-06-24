import { logRuntimeEvent } from '../runtime/runtime-env';

/**
 * Provider-agnostic production alerting.
 *
 * Emits a structured `error`-level runtime event (captured by the platform log
 * drain) and, when `ALERT_WEBHOOK_URL` is configured, POSTs the same payload to
 * an external incident sink (Slack / PagerDuty / Opsgenie / Better Stack — any
 * endpoint that accepts a JSON webhook). No vendor SDK is required, so this adds
 * zero heavy dependencies while still giving ops a real paging path.
 *
 * The webhook is best-effort and time-bounded: a slow or failing sink must never
 * block or crash the process that is trying to report a fatal condition.
 */

const ALERT_WEBHOOK_TIMEOUT_MS = Number(process.env.ALERT_WEBHOOK_TIMEOUT_MS ?? 3000);

export type AlertSeverity = 'warning' | 'critical';

export interface OperationalAlert {
  readonly service: string;
  readonly event: string;
  readonly severity?: AlertSeverity;
  readonly error?: unknown;
  readonly context?: Record<string, unknown>;
}

export type FatalAlert = OperationalAlert;

function errorMessage(error: unknown): string | undefined {
  if (!error) {
    return undefined;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return `${error}`;
}

/**
 * Provider-agnostic alert emitter shared by fatal and non-fatal incident paths.
 * Emits a structured runtime event at the severity-appropriate log level and,
 * when `ALERT_WEBHOOK_URL` is configured, POSTs the same payload to the external
 * sink. Best-effort and time-bounded so a slow sink never blocks the caller.
 */
export async function emitAlert(alert: OperationalAlert): Promise<void> {
  const severity: AlertSeverity = alert.severity ?? 'critical';
  const payload = {
    service: alert.service,
    severity,
    event: alert.event,
    error: errorMessage(alert.error),
    instanceId: process.env.LIFENEST_INSTANCE_ID ?? process.env.HOSTNAME,
    nodeEnv: process.env.NODE_ENV ?? 'development',
    occurredAt: new Date().toISOString(),
    ...(alert.context ?? {}),
  };

  logRuntimeEvent(alert.event, { ...payload }, severity === 'critical' ? 'error' : 'warn');

  const webhookUrl = `${process.env.ALERT_WEBHOOK_URL ?? ''}`.trim();
  if (!webhookUrl || typeof fetch !== 'function') {
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ALERT_WEBHOOK_TIMEOUT_MS);
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: `[${payload.severity}] ${payload.service}: ${payload.event}`, ...payload }),
      signal: controller.signal,
    });
  } catch {
    // Never let the alert sink failure mask the condition being reported.
    logRuntimeEvent('alerting.webhook_failed', { service: alert.service, event: alert.event }, 'warn');
  } finally {
    clearTimeout(timer);
  }
}

export async function emitFatalAlert(alert: FatalAlert): Promise<void> {
  return emitAlert({ ...alert, severity: 'critical' });
}

/**
 * Install last-resort crash handlers. An uncaught exception or unhandled
 * rejection in a money-handling service must page and exit non-zero (so the
 * orchestrator restarts it) rather than leave a half-dead process running.
 */
export function installGlobalCrashHandlers(service: string): void {
  const handle = (event: string) => (error: unknown) => {
    void emitFatalAlert({ service, event, error }).finally(() => {
      process.exit(1);
    });
  };

  process.on('uncaughtException', handle('process.uncaught_exception'));
  process.on('unhandledRejection', handle('process.unhandled_rejection'));
}
