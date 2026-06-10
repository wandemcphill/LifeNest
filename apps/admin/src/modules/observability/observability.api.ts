import { resolveAdminApiBaseUrl } from '../../lib/admin-runtime-config';

export type ObservabilitySeverity = 'low' | 'medium' | 'high' | 'critical' | string;
export type ObservabilityStatus = 'pass' | 'fail' | 'unavailable' | string;

export type ObservabilityIncidentSnapshot = {
  kind: string;
  checkedAt?: string;
  status: ObservabilityStatus;
  severity: ObservabilitySeverity;
  summary?: Record<string, unknown>;
  evidence?: Array<Record<string, unknown>>;
  runbook?: string;
};

export type ObservabilityMetrics = {
  checkedAt?: string;
  queues?: Record<string, unknown>;
  outbox?: Record<string, unknown>;
  schedulerLeases?: Record<string, unknown>;
  webhooks?: Record<string, unknown>;
  reconciliation?: Record<string, unknown>;
  moderation?: Record<string, unknown>;
  trust?: Record<string, unknown>;
  wallet?: Record<string, unknown>;
  incidents?: Record<string, unknown>;
};

export type ObservabilityCoverage = {
  generatedAt?: string;
  scope?: string;
  correlationIds?: string[];
  runtimeLogs?: string[];
  incidentSnapshots?: string[];
  propagation?: Record<string, string>;
};

type ObservabilityRequestOptions = {
  accessToken?: string;
  signal?: AbortSignal;
};

export function fetchObservabilityCoverage(options: ObservabilityRequestOptions = {}) {
  return observabilityRequest<ObservabilityCoverage>('/ops/observability/coverage', options);
}

export function fetchObservabilityMetrics(options: ObservabilityRequestOptions = {}) {
  return observabilityRequest<ObservabilityMetrics>('/ops/observability/metrics', options);
}

export function fetchObservabilityIncidents(options: ObservabilityRequestOptions = {}) {
  return observabilityRequest<ObservabilityIncidentSnapshot[]>('/ops/observability/incidents', options);
}

async function observabilityRequest<T>(path: string, options: ObservabilityRequestOptions = {}) {
  const response = await fetch(`${resolveAdminApiBaseUrl()}${path}`, {
    method: 'GET',
    credentials: 'include',
    signal: options.signal,
    headers: {
      Accept: 'application/json',
      ...(options.accessToken ? { Authorization: `Bearer ${options.accessToken}` } : {}),
    },
  });

  if (!response.ok) {
    throw new ObservabilityApiError(await responseErrorMessage(response), response.status);
  }

  return (await response.json()) as T;
}

export class ObservabilityApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ObservabilityApiError';
    this.status = status;
  }
}

async function responseErrorMessage(response: Response) {
  const fallback = `Observability request failed with status ${response.status}.`;

  try {
    const payload = (await response.json()) as {
      message?: unknown;
      error?: unknown;
    };
    const message = payload?.message ?? payload?.error;

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  } catch {
    return fallback;
  }

  return fallback;
}
