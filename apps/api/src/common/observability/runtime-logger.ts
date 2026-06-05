export interface CorrelationIds {
  readonly requestId?: string;
  readonly correlationId?: string;
  readonly webhookEventId?: string;
  readonly transactionId?: string;
  readonly escrowId?: string;
  readonly consultationId?: string;
  readonly moderationCaseId?: string;
  readonly outboxEventId?: string;
  readonly workerJobId?: string;
  readonly schedulerLeaseId?: string;
}

export type RuntimeLogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface RuntimeLogInput {
  readonly level?: RuntimeLogLevel;
  readonly service?: string;
  readonly event: string;
  readonly message?: string;
  readonly correlation?: CorrelationIds;
  readonly metadata?: Record<string, unknown>;
  readonly error?: unknown;
}

const CORRELATION_KEYS: Array<keyof CorrelationIds> = [
  'requestId',
  'correlationId',
  'webhookEventId',
  'transactionId',
  'escrowId',
  'consultationId',
  'moderationCaseId',
  'outboxEventId',
  'workerJobId',
  'schedulerLeaseId',
];

export function correlationFromRecord(
  value?: Record<string, unknown> | null,
): CorrelationIds {
  if (!value) {
    return {};
  }

  const metadata = recordFromUnknown(value.metadata);
  const lineage = recordFromUnknown(value.lineage);
  const source = {
    ...metadata,
    ...lineage,
    ...value,
  };

  return compactCorrelation({
    requestId: optionalString(source.requestId),
    correlationId: optionalString(source.correlationId),
    webhookEventId:
      optionalString(source.webhookEventId) ||
      optionalString(source.eventId),
    transactionId:
      optionalString(source.transactionId) ||
      optionalString(source.paymentTransactionId) ||
      optionalString(source.reference),
    escrowId:
      optionalString(source.escrowId) ||
      optionalString(source.protectedTransactionId),
    consultationId: optionalString(source.consultationId),
    moderationCaseId:
      optionalString(source.moderationCaseId) ||
      optionalString(source.caseId),
    outboxEventId:
      optionalString(source.outboxEventId) ||
      optionalString(source.eventId),
    workerJobId:
      optionalString(source.workerJobId) ||
      optionalString(source.jobId),
    schedulerLeaseId:
      optionalString(source.schedulerLeaseId) ||
      optionalString(source.leaseId) ||
      optionalString(source.resource),
  });
}

export function compactCorrelation(input: CorrelationIds = {}): CorrelationIds {
  const normalized: Record<string, string> = {};

  for (const key of CORRELATION_KEYS) {
    const value = optionalString(input[key]);
    if (value) {
      normalized[key] = value;
    }
  }

  if (!normalized.correlationId) {
    normalized.correlationId =
      normalized.requestId ||
      normalized.webhookEventId ||
      normalized.transactionId ||
      normalized.escrowId ||
      normalized.consultationId ||
      normalized.moderationCaseId ||
      normalized.outboxEventId ||
      normalized.workerJobId ||
      normalized.schedulerLeaseId;
  }

  return Object.freeze(normalized);
}

export function mergeCorrelationIds(
  ...items: Array<CorrelationIds | Record<string, unknown> | undefined>
): CorrelationIds {
  const merged: Record<string, unknown> = {};

  for (const item of items) {
    if (!item) {
      continue;
    }
    Object.assign(merged, correlationFromRecord(item as Record<string, unknown>));
    for (const key of CORRELATION_KEYS) {
      if ((item as any)[key] !== undefined) {
        merged[key] = (item as any)[key];
      }
    }
  }

  return compactCorrelation(merged as CorrelationIds);
}

export function enrichMetadataWithCorrelation(
  metadata: Record<string, unknown> = {},
  correlation: CorrelationIds = {},
): Record<string, unknown> {
  return {
    ...metadata,
    ...compactCorrelation(mergeCorrelationIds(correlation, metadata)),
  };
}

export function logRuntimeEvent(input: RuntimeLogInput): void {
  const level = input.level || 'info';
  const error = errorPayload(input.error);
  const body = removeUndefined({
    service: input.service || 'lifenest-api',
    event: input.event,
    level,
    message: input.message,
    checkedAt: new Date().toISOString(),
    ...compactCorrelation(input.correlation),
    ...(input.metadata ? jsonObject(input.metadata) : {}),
    ...(error ? { error } : {}),
  });
  const line = JSON.stringify(body);

  if (level === 'error') {
    console.error(line);
    return;
  }

  if (level === 'warn') {
    console.warn(line);
    return;
  }

  console.log(line);
}

export function optionalString(value: unknown): string | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }

  const normalized = String(value).trim();
  return normalized || undefined;
}

function recordFromUnknown(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

function jsonObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return JSON.parse(JSON.stringify(value));
}

function removeUndefined(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(value).filter(([, item]) => item !== undefined),
  );
}

function errorPayload(error: unknown): Record<string, unknown> | undefined {
  if (!error) {
    return undefined;
  }

  if (error instanceof Error) {
    return removeUndefined({
      name: error.name,
      message: error.message,
      stack: process.env.NODE_ENV === 'production' ? undefined : error.stack,
    });
  }

  return { message: String(error) };
}
