export const LIFENEST_QUEUE_NAMES = [
  'replay-processing',
  'media-transcoding',
  'push-notifications',
  'moderation-events',
  'email',
] as const;

export const LIFENEST_DOMAIN_QUEUE_NAMES = [
  'protected-transaction-timeouts',
  'visit-safety-no-checkout',
  'healthcare-marketplace-ops',
  'creator-earnings-maintenance',
] as const;

export const LIFENEST_ALL_QUEUE_NAMES = [
  ...LIFENEST_QUEUE_NAMES,
  ...LIFENEST_DOMAIN_QUEUE_NAMES,
] as const;

export type LifeNestStandaloneWorkerQueueName =
  (typeof LIFENEST_QUEUE_NAMES)[number];
export type LifeNestDomainQueueName =
  (typeof LIFENEST_DOMAIN_QUEUE_NAMES)[number];
export type LifeNestQueueName = (typeof LIFENEST_ALL_QUEUE_NAMES)[number];
export type LifeNestDeadLetterQueueName = `${LifeNestQueueName}.dead`;
export type LifeNestQueueRuntimeRole = 'api' | 'worker' | 'scheduler' | 'all';

export type QueuePayloadFieldType = 'string' | 'number' | 'object' | 'array';
export type QueueProcessorPlaceholderStatus = 'validated_placeholder';
export type QueueProcessorCompletedStatus = 'completed';
export type QueueProcessorStatus =
  | QueueProcessorPlaceholderStatus
  | QueueProcessorCompletedStatus;

export interface QueuePayloadField {
  type: QueuePayloadFieldType;
  required: boolean;
  allowedValues?: readonly string[];
}

export interface ReplayProcessingPayload {
  replayId: string;
  roomId: string;
  creatorId: string;
  sourceType: 'live_room' | 'uploaded_recording' | 'external_import';
  recordingId?: string;
  sourceUrl?: string;
  requestedAt: string;
}

export interface MediaTranscodingPayload {
  mediaId: string;
  ownerId: string;
  sha256: string;
  mimeType: string;
  durationSeconds: number;
  objectKey: string;
  visibility: 'private' | 'public';
  sourceSurface: 'replay' | 'creator_upload' | 'medical_upload' | 'support_attachment';
  requestedAt: string;
}

export interface PushNotificationPayload {
  notificationId: string;
  userId: string;
  type: string;
  dedupeKey: string;
  sensitivePreviewPolicy: 'generic' | 'safe_summary' | 'none';
  targetRoute: string;
  requestedAt: string;
  // Optional inline content. When omitted the worker resolves title/body from
  // the persisted InAppNotification row, honouring sensitivePreviewPolicy.
  title?: string;
  body?: string;
  data?: Record<string, string>;
}

export interface EmailQueuePayload {
  emailId: string;
  to: string;
  template: string;
  requestedAt: string;
}

export interface ModerationEventPayload {
  caseId: string;
  subjectType: 'post' | 'replay' | 'room' | 'message' | 'profile' | 'medical_upload';
  subjectId: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  district: string;
  reviewGate: 'automated' | 'human_review' | 'crisis_escalation' | 'nextgen_review';
  requestedAt: string;
}

export type ProtectedTransactionTimeoutJobReason =
  'payment_timeout_and_auto_release';
export type VisitSafetyNoCheckoutJobReason = 'no_checkout_detection';
export type HealthcareMarketplaceOpsJobKind =
  | 'full_sweep'
  | 'credential_expiry_reminders'
  | 'badge_revocation_on_expiry'
  | 'stale_slot_hold_release'
  | 'availability_cleanup';

// R4/R5 — periodic tick that releases due creator earnings and reverses orphaned
// tip debits. Both underlying operations are durable, idempotent, and
// multi-instance-safe, so any number of workers can run this job concurrently.
export type CreatorEarningsMaintenanceJobKind =
  | 'full_sweep'
  | 'release_due_earnings'
  | 'reconcile_orphaned_tips';

export interface ProtectedTransactionTimeoutsPayload extends Record<string, unknown> {
  requestedAt: string;
  runAt: string;
  cadenceMs: number;
  reason: ProtectedTransactionTimeoutJobReason;
}

export interface VisitSafetyNoCheckoutPayload extends Record<string, unknown> {
  requestedAt: string;
  runAt: string;
  cadenceMs: number;
  reason: VisitSafetyNoCheckoutJobReason;
}

export interface HealthcareMarketplaceOpsPayload extends Record<string, unknown> {
  requestedAt: string;
  runAt: string;
  cadenceMs: number;
  jobKind: HealthcareMarketplaceOpsJobKind;
}

export interface CreatorEarningsMaintenancePayload extends Record<string, unknown> {
  requestedAt: string;
  runAt: string;
  cadenceMs: number;
  jobKind: CreatorEarningsMaintenanceJobKind;
}

export interface LifeNestQueuePayloads {
  'replay-processing': ReplayProcessingPayload;
  'media-transcoding': MediaTranscodingPayload;
  'push-notifications': PushNotificationPayload;
  'moderation-events': ModerationEventPayload;
  'email': EmailQueuePayload;
  'protected-transaction-timeouts': ProtectedTransactionTimeoutsPayload;
  'visit-safety-no-checkout': VisitSafetyNoCheckoutPayload;
  'healthcare-marketplace-ops': HealthcareMarketplaceOpsPayload;
  'creator-earnings-maintenance': CreatorEarningsMaintenancePayload;
}

export interface QueuePayloadValidationResult {
  valid: boolean;
  errors: string[];
}

export interface QueueIdempotencyDescriptor {
  key: string;
  source: 'payload';
  strategy: 'dedupe_existing_job';
}

export interface QueueDeadLetterDescriptor {
  queueName: LifeNestQueueName;
  deadLetterQueueName: LifeNestDeadLetterQueueName;
  suffix: typeof DEAD_LETTER_QUEUE_SUFFIX;
  retentionDays: number;
  reasonCodes: readonly QueueDeadLetterReasonCode[];
}

export type QueueDeadLetterReasonCode =
  | 'payload_validation_failed'
  | 'retry_attempts_exhausted'
  | 'processor_exception';

export interface QueueProcessorMetricsSurface {
  labels: {
    queueName: LifeNestQueueName;
    jobName: string;
    resultType: QueueProcessorStatus;
  };
  counters: readonly [
    'jobs_validated_total',
    'jobs_failed_validation_total',
    'jobs_dead_lettered_total',
  ];
  histograms: readonly ['job_validation_duration_ms'];
}

export interface QueueProcessorResult<TPayload extends Record<string, unknown>> {
  resultType: QueueProcessorStatus;
  queueName: LifeNestQueueName;
  jobId: string | number | undefined;
  jobName: string;
  status: QueueProcessorStatus;
  payload: TPayload;
  payloadValidation: QueuePayloadValidationResult;
  idempotency: QueueIdempotencyDescriptor;
  metrics: QueueProcessorMetricsSurface;
  deadLetter: QueueDeadLetterDescriptor;
  terminalStates: readonly string[];
  emittedEvents: readonly string[];
  execution?: unknown;
  note: string;
}

export interface QueueContract<TPayload extends Record<string, unknown>> {
  queueName: LifeNestQueueName;
  jobName: string;
  schema: Record<string, QueuePayloadField>;
  producerSurface: string;
  workerSurface: string;
  terminalStates: readonly string[];
  emittedEvents: readonly string[];
  idempotencyKey(payload: TPayload): string;
}

export const DEAD_LETTER_QUEUE_SUFFIX = '.dead' as const;
export const DEAD_LETTER_RETENTION_DAYS = Number(
  process.env.BULLMQ_DEAD_LETTER_RETENTION_DAYS ?? 7,
);

export const BULLMQ_QUEUE_POLICY = {
  attempts: Number(process.env.BULLMQ_ATTEMPTS ?? 3),
  backoff: {
    type: 'exponential',
    delay: Number(process.env.BULLMQ_BACKOFF_DELAY_MS ?? 5000),
  },
  removeOnComplete: {
    age: Number(process.env.BULLMQ_REMOVE_COMPLETE_AGE_SECONDS ?? 86_400),
    count: Number(process.env.BULLMQ_REMOVE_COMPLETE_COUNT ?? 1000),
  },
  removeOnFail: {
    age: Number(process.env.BULLMQ_REMOVE_FAIL_AGE_SECONDS ?? 604_800),
    count: Number(process.env.BULLMQ_REMOVE_FAIL_COUNT ?? 5000),
  },
  deadLetter: {
    suffix: DEAD_LETTER_QUEUE_SUFFIX,
    retentionDays: DEAD_LETTER_RETENTION_DAYS,
    reasonCodes: [
      'payload_validation_failed',
      'retry_attempts_exhausted',
      'processor_exception',
    ] satisfies QueueDeadLetterReasonCode[],
  },
} as const;

export const BULLMQ_QUEUE_CONCURRENCY: Record<LifeNestQueueName, number> = {
  'replay-processing': Number(process.env.REPLAY_PROCESSING_CONCURRENCY ?? 2),
  'media-transcoding': Number(process.env.MEDIA_TRANSCODING_CONCURRENCY ?? 2),
  'push-notifications': Number(process.env.PUSH_NOTIFICATIONS_CONCURRENCY ?? 5),
  'moderation-events': Number(process.env.MODERATION_EVENTS_CONCURRENCY ?? 3),
  'email': Number(process.env.EMAIL_QUEUE_CONCURRENCY ?? 5),
  'protected-transaction-timeouts': Number(
    process.env.PROTECTED_TRANSACTION_TIMEOUTS_CONCURRENCY ?? 1,
  ),
  'visit-safety-no-checkout': Number(
    process.env.VISIT_SAFETY_NO_CHECKOUT_CONCURRENCY ?? 1,
  ),
  'healthcare-marketplace-ops': Number(
    process.env.HEALTHCARE_MARKETPLACE_OPS_CONCURRENCY ?? 1,
  ),
  'creator-earnings-maintenance': Number(
    process.env.CREATOR_EARNINGS_MAINTENANCE_CONCURRENCY ?? 1,
  ),
};

export const PROTECTED_TRANSACTION_TIMEOUTS_QUEUE_INTERVAL_MS =
  normalizeQueueIntervalMs(
    Number(process.env.PROTECTED_TRANSACTION_TIMEOUTS_QUEUE_INTERVAL_MS ?? 60_000),
    60_000,
  );
export const VISIT_SAFETY_NO_CHECKOUT_QUEUE_INTERVAL_MS =
  normalizeQueueIntervalMs(
    Number(process.env.VISIT_SAFETY_NO_CHECKOUT_QUEUE_INTERVAL_MS ?? 300_000),
    300_000,
  );
export const HEALTHCARE_MARKETPLACE_OPS_QUEUE_INTERVAL_MS =
  normalizeQueueIntervalMs(
    Number(process.env.HEALTHCARE_MARKETPLACE_OPS_QUEUE_INTERVAL_MS ?? 3_600_000),
    3_600_000,
  );
// Default 2 min (within the 1–5 min target). The release + reconciliation work is
// idempotent and cheap, so a tight cadence keeps creator payouts and orphaned-debit
// reversals prompt without risk.
export const CREATOR_EARNINGS_MAINTENANCE_QUEUE_INTERVAL_MS =
  normalizeQueueIntervalMs(
    Number(process.env.CREATOR_EARNINGS_MAINTENANCE_QUEUE_INTERVAL_MS ?? 120_000),
    120_000,
  );

export function queueRuntimeRoles(
  raw =
    process.env.LIFENEST_QUEUE_RUNTIME_ROLE ??
    process.env.QUEUE_RUNTIME_ROLE ??
    process.env.QUEUE_ROLE ??
    'api',
): readonly LifeNestQueueRuntimeRole[] {
  const roles = raw
    .split(',')
    .map((role) => role.trim().toLowerCase())
    .filter(Boolean);
  const allowed = new Set<LifeNestQueueRuntimeRole>([
    'api',
    'worker',
    'scheduler',
    'all',
  ]);
  const parsed = roles.filter((role): role is LifeNestQueueRuntimeRole =>
    allowed.has(role as LifeNestQueueRuntimeRole),
  );

  return parsed.length ? Object.freeze([...new Set(parsed)]) : Object.freeze(['api']);
}

export function queueRuntimeCanProduce(
  roles = queueRuntimeRoles(),
): boolean {
  return roles.includes('all') || roles.includes('api') || roles.includes('scheduler') || roles.includes('worker');
}

export function queueRuntimeCanProcess(
  roles = queueRuntimeRoles(),
): boolean {
  return roles.includes('all') || roles.includes('worker');
}

export function queueRuntimeCanSchedule(
  roles = queueRuntimeRoles(),
): boolean {
  return roles.includes('all') || roles.includes('scheduler');
}

export const LIFENEST_QUEUE_CONTRACTS: {
  [TQueueName in LifeNestQueueName]: QueueContract<
    LifeNestQueuePayloads[TQueueName] & Record<string, unknown>
  >;
} = {
  'replay-processing': {
    queueName: 'replay-processing',
    jobName: 'process-replay',
    producerSurface: 'apps/api/src/queues/replay-processing.queue.ts',
    workerSurface: 'apps/api/src/modules/replays/workers/replay-processing.worker.ts',
    terminalStates: ['ready', 'failed'],
    emittedEvents: ['replay:processing', 'replay:ready', 'replay:failed'],
    schema: {
      replayId: { type: 'string', required: true },
      roomId: { type: 'string', required: true },
      creatorId: { type: 'string', required: true },
      sourceType: {
        type: 'string',
        required: true,
        allowedValues: ['live_room', 'uploaded_recording', 'external_import'],
      },
      recordingId: { type: 'string', required: false },
      sourceUrl: { type: 'string', required: false },
      requestedAt: { type: 'string', required: true },
    },
    idempotencyKey: (payload) => `replay_${payload.replayId}`,
  },
  'media-transcoding': {
    queueName: 'media-transcoding',
    jobName: 'transcode-media',
    producerSurface: 'apps/api/src/modules/media/media.service.ts',
    workerSurface: 'apps/api/src/modules/media/workers/transcoding.worker.ts',
    terminalStates: ['ready', 'failed'],
    emittedEvents: ['media:transcoding', 'media:ready', 'media:failed'],
    schema: {
      mediaId: { type: 'string', required: true },
      ownerId: { type: 'string', required: true },
      sha256: { type: 'string', required: true },
      mimeType: { type: 'string', required: true },
      durationSeconds: { type: 'number', required: true },
      objectKey: { type: 'string', required: true },
      visibility: { type: 'string', required: true, allowedValues: ['private', 'public'] },
      sourceSurface: {
        type: 'string',
        required: true,
        allowedValues: ['replay', 'creator_upload', 'medical_upload', 'support_attachment'],
      },
      requestedAt: { type: 'string', required: true },
    },
    idempotencyKey: (payload) => `media_${payload.sha256}`,
  },
  'push-notifications': {
    queueName: 'push-notifications',
    jobName: 'deliver-push-notification',
    producerSurface: 'apps/api/src/modules/notifications/notification.service.ts',
    workerSurface: 'apps/api/src/modules/notifications/workers/push-notification.worker.ts',
    terminalStates: ['delivered', 'failed'],
    emittedEvents: ['notification:delivered', 'notification:failed'],
    schema: {
      notificationId: { type: 'string', required: true },
      userId: { type: 'string', required: true },
      type: { type: 'string', required: true },
      dedupeKey: { type: 'string', required: true },
      sensitivePreviewPolicy: {
        type: 'string',
        required: true,
        allowedValues: ['generic', 'safe_summary', 'none'],
      },
      targetRoute: { type: 'string', required: true },
      requestedAt: { type: 'string', required: true },
    },
    idempotencyKey: (payload) => `notification_${payload.dedupeKey}`,
  },
  'email': {
    queueName: 'email',
    jobName: 'deliver-email',
    producerSurface: 'apps/api/src/modules/email/email.service.ts',
    workerSurface: 'apps/api/src/modules/redis/queue-processors.ts',
    terminalStates: ['sent', 'failed'],
    emittedEvents: ['email:sent', 'email:failed'],
    schema: {
      emailId: { type: 'string', required: true },
      to: { type: 'string', required: true },
      template: { type: 'string', required: true },
      requestedAt: { type: 'string', required: true },
    },
    idempotencyKey: (payload) => `email_${payload.emailId}`,
  },
  'moderation-events': {
    queueName: 'moderation-events',
    jobName: 'process-moderation-event',
    producerSurface: 'apps/api/src/modules/moderation/moderation.service.ts',
    workerSurface: 'apps/api/src/modules/ai-moderation/ai-moderation.service.ts',
    terminalStates: ['reviewed', 'escalated', 'failed'],
    emittedEvents: ['moderation:reviewed', 'moderation:escalated', 'moderation:failed'],
    schema: {
      caseId: { type: 'string', required: true },
      subjectType: {
        type: 'string',
        required: true,
        allowedValues: ['post', 'replay', 'room', 'message', 'profile', 'medical_upload'],
      },
      subjectId: { type: 'string', required: true },
      severity: {
        type: 'string',
        required: true,
        allowedValues: ['low', 'medium', 'high', 'critical'],
      },
      district: { type: 'string', required: true },
      reviewGate: {
        type: 'string',
        required: true,
        allowedValues: ['automated', 'human_review', 'crisis_escalation', 'nextgen_review'],
      },
      requestedAt: { type: 'string', required: true },
    },
    idempotencyKey: (payload) => `moderation_${payload.caseId}`,
  },
  'protected-transaction-timeouts': {
    queueName: 'protected-transaction-timeouts',
    jobName: 'run-protected-transaction-timeouts',
    producerSurface:
      'apps/api/src/modules/protected-transactions/protected-transactions.module.ts',
    workerSurface:
      'apps/api/src/modules/redis/worker-entrypoint.ts',
    terminalStates: ['checked', 'failed'],
    emittedEvents: [
      'protected_checkout.expired',
      'protected_checkout.auto_released',
    ],
    schema: {
      requestedAt: { type: 'string', required: true },
      runAt: { type: 'string', required: true },
      cadenceMs: { type: 'number', required: true },
      reason: {
        type: 'string',
        required: true,
        allowedValues: ['payment_timeout_and_auto_release'],
      },
    },
    idempotencyKey: (payload) =>
      `protected-transaction-timeouts_${payload.runAt}`.replace(/:/g, '_'),
  },
  'visit-safety-no-checkout': {
    queueName: 'visit-safety-no-checkout',
    jobName: 'detect-visit-no-checkouts',
    producerSurface: 'apps/api/src/modules/visit-safety/visit-safety.module.ts',
    workerSurface: 'apps/api/src/modules/redis/worker-entrypoint.ts',
    terminalStates: ['checked', 'flagged', 'failed'],
    emittedEvents: ['visit_safety.no_checkout_detected'],
    schema: {
      requestedAt: { type: 'string', required: true },
      runAt: { type: 'string', required: true },
      cadenceMs: { type: 'number', required: true },
      reason: {
        type: 'string',
        required: true,
        allowedValues: ['no_checkout_detection'],
      },
    },
    idempotencyKey: (payload) =>
      `visit-safety-no-checkout_${payload.runAt}`.replace(/:/g, '_'),
  },
  'healthcare-marketplace-ops': {
    queueName: 'healthcare-marketplace-ops',
    jobName: 'run-healthcare-marketplace-ops',
    producerSurface:
      'apps/api/src/modules/healthcare-marketplace-ops/healthcare-marketplace-ops.module.ts',
    workerSurface:
      'apps/api/src/modules/redis/worker-entrypoint.ts',
    terminalStates: ['checked', 'failed'],
    emittedEvents: [
      'healthcare_marketplace.credentials.expiry_reminders_checked',
      'healthcare_marketplace.badges.revocation_checked',
      'healthcare_marketplace.slot_holds.stale_release_checked',
      'healthcare_marketplace.availability.cleanup_checked',
    ],
    schema: {
      requestedAt: { type: 'string', required: true },
      runAt: { type: 'string', required: true },
      cadenceMs: { type: 'number', required: true },
      jobKind: {
        type: 'string',
        required: true,
        allowedValues: [
          'full_sweep',
          'credential_expiry_reminders',
          'badge_revocation_on_expiry',
          'stale_slot_hold_release',
          'availability_cleanup',
        ],
      },
    },
    idempotencyKey: (payload) =>
      `healthcare-marketplace-ops_${payload.jobKind}_${payload.runAt}`.replace(/:/g, '_'),
  },
  'creator-earnings-maintenance': {
    queueName: 'creator-earnings-maintenance',
    jobName: 'run-creator-earnings-maintenance',
    producerSurface:
      'apps/api/src/modules/tipping/creator-earnings-maintenance.module.ts',
    workerSurface:
      'apps/api/src/modules/redis/worker-entrypoint.ts',
    terminalStates: ['checked', 'failed'],
    emittedEvents: [
      'creator_earnings.released',
      'tipping.orphaned_debit.reversed',
    ],
    schema: {
      requestedAt: { type: 'string', required: true },
      runAt: { type: 'string', required: true },
      cadenceMs: { type: 'number', required: true },
      jobKind: {
        type: 'string',
        required: true,
        allowedValues: [
          'full_sweep',
          'release_due_earnings',
          'reconcile_orphaned_tips',
        ],
      },
    },
    idempotencyKey: (payload) =>
      `creator-earnings-maintenance_${payload.jobKind}_${payload.runAt}`.replace(/:/g, '_'),
  },
};

export function createBullMqConnectionOptions() {
  return {
    url: requiredRedisUrlForBullMq(),
    maxRetriesPerRequest: null,
  };
}

export function getQueueContract<TQueueName extends LifeNestQueueName>(
  queueName: TQueueName,
) {
  return LIFENEST_QUEUE_CONTRACTS[queueName];
}

export function validateQueuePayload(
  queueName: LifeNestQueueName,
  payload: Record<string, unknown>,
): QueuePayloadValidationResult {
  const contract = getQueueContract(queueName);
  const errors: string[] = [];

  for (const [fieldName, field] of Object.entries(contract.schema)) {
    const value = payload[fieldName];

    if (field.required && isEmptyValue(value)) {
      errors.push(`${fieldName} is required`);
      continue;
    }

    if (isEmptyValue(value)) {
      continue;
    }

    if (!matchesFieldType(value, field.type)) {
      errors.push(`${fieldName} must be ${field.type}`);
      continue;
    }

    if (
      field.allowedValues &&
      typeof value === 'string' &&
      !field.allowedValues.includes(value)
    ) {
      errors.push(`${fieldName} must be one of ${field.allowedValues.join(', ')}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// BullMQ rejects custom job IDs that contain ':' (used internally as a Redis
// key separator). Sanitise every generated key before it reaches BullMQ.
export function sanitiseJobId(raw: string): string {
  return raw.replace(/:/g, '_');
}

export function queueJobId(
  queueName: LifeNestQueueName,
  payload: Record<string, unknown>,
) {
  const contract = getQueueContract(queueName);
  return sanitiseJobId(contract.idempotencyKey(payload as never));
}

export function queueIdempotency(
  queueName: LifeNestQueueName,
  payload: Record<string, unknown>,
): QueueIdempotencyDescriptor {
  return {
    key: queueJobId(queueName, payload),
    source: 'payload',
    strategy: 'dedupe_existing_job',
  };
}

export function deadLetterQueueName(
  queueName: LifeNestQueueName,
): LifeNestDeadLetterQueueName {
  return `${queueName}${DEAD_LETTER_QUEUE_SUFFIX}` as LifeNestDeadLetterQueueName;
}

export function queueDeadLetterDescriptor(
  queueName: LifeNestQueueName,
): QueueDeadLetterDescriptor {
  return {
    queueName,
    deadLetterQueueName: deadLetterQueueName(queueName),
    suffix: DEAD_LETTER_QUEUE_SUFFIX,
    retentionDays: DEAD_LETTER_RETENTION_DAYS,
    reasonCodes: BULLMQ_QUEUE_POLICY.deadLetter.reasonCodes,
  };
}

export function queueMetricsSurface(
  queueName: LifeNestQueueName,
): QueueProcessorMetricsSurface {
  const contract = getQueueContract(queueName);

  return {
    labels: {
      queueName,
      jobName: contract.jobName,
      resultType: 'validated_placeholder',
    },
    counters: [
      'jobs_validated_total',
      'jobs_failed_validation_total',
      'jobs_dead_lettered_total',
    ],
    histograms: ['job_validation_duration_ms'],
  };
}

export function createProtectedTransactionTimeoutsPayload(
  input: Partial<ProtectedTransactionTimeoutsPayload> = {},
): ProtectedTransactionTimeoutsPayload {
  const cadenceMs = normalizeQueueIntervalMs(
    input.cadenceMs ?? PROTECTED_TRANSACTION_TIMEOUTS_QUEUE_INTERVAL_MS,
    PROTECTED_TRANSACTION_TIMEOUTS_QUEUE_INTERVAL_MS,
  );

  return {
    requestedAt: input.requestedAt ?? new Date().toISOString(),
    runAt: input.runAt ?? nextQueueRunAt(cadenceMs),
    cadenceMs,
    reason: input.reason ?? 'payment_timeout_and_auto_release',
  };
}

export function createVisitSafetyNoCheckoutPayload(
  input: Partial<VisitSafetyNoCheckoutPayload> = {},
): VisitSafetyNoCheckoutPayload {
  const cadenceMs = normalizeQueueIntervalMs(
    input.cadenceMs ?? VISIT_SAFETY_NO_CHECKOUT_QUEUE_INTERVAL_MS,
    VISIT_SAFETY_NO_CHECKOUT_QUEUE_INTERVAL_MS,
  );

  return {
    requestedAt: input.requestedAt ?? new Date().toISOString(),
    runAt: input.runAt ?? nextQueueRunAt(cadenceMs),
    cadenceMs,
    reason: input.reason ?? 'no_checkout_detection',
  };
}

export function createHealthcareMarketplaceOpsPayload(
  input: Partial<HealthcareMarketplaceOpsPayload> = {},
): HealthcareMarketplaceOpsPayload {
  const cadenceMs = normalizeQueueIntervalMs(
    input.cadenceMs ?? HEALTHCARE_MARKETPLACE_OPS_QUEUE_INTERVAL_MS,
    HEALTHCARE_MARKETPLACE_OPS_QUEUE_INTERVAL_MS,
  );

  return {
    requestedAt: input.requestedAt ?? new Date().toISOString(),
    runAt: input.runAt ?? nextQueueRunAt(cadenceMs),
    cadenceMs,
    jobKind: input.jobKind ?? 'full_sweep',
  };
}

export function createCreatorEarningsMaintenancePayload(
  input: Partial<CreatorEarningsMaintenancePayload> = {},
): CreatorEarningsMaintenancePayload {
  const cadenceMs = normalizeQueueIntervalMs(
    input.cadenceMs ?? CREATOR_EARNINGS_MAINTENANCE_QUEUE_INTERVAL_MS,
    CREATOR_EARNINGS_MAINTENANCE_QUEUE_INTERVAL_MS,
  );

  return {
    requestedAt: input.requestedAt ?? new Date().toISOString(),
    runAt: input.runAt ?? nextQueueRunAt(cadenceMs),
    cadenceMs,
    jobKind: input.jobKind ?? 'full_sweep',
  };
}

export function nextQueueRunAt(intervalMs: number, fromMs = Date.now()) {
  const normalizedIntervalMs = normalizeQueueIntervalMs(intervalMs, 60_000);
  const nextRunAtMs =
    Math.ceil((fromMs + 1) / normalizedIntervalMs) * normalizedIntervalMs;

  return new Date(nextRunAtMs).toISOString();
}

export function queueDelayUntil(runAt: string, fromMs = Date.now()) {
  const runAtMs = Date.parse(runAt);

  if (!Number.isFinite(runAtMs)) {
    return 0;
  }

  return Math.max(0, runAtMs - fromMs);
}

function isEmptyValue(value: unknown) {
  return value === undefined || value === null || value === '';
}

function matchesFieldType(value: unknown, fieldType: QueuePayloadFieldType) {
  switch (fieldType) {
    case 'array':
      return Array.isArray(value);
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    default:
      return typeof value === fieldType;
  }
}

function normalizeQueueIntervalMs(value: number, fallback: number) {
  if (!Number.isFinite(value) || value <= 0) {
    return fallback;
  }

  return Math.floor(value);
}

function requiredRedisUrlForBullMq() {
  const value = process.env.REDIS_URL?.trim();
  if (value) {
    assertNoLocalRedisUrl(value);
    return value;
  }

  if (requiresStrictRemoteRuntime()) {
    throw new Error('REDIS_URL is required for BullMQ runtime.');
  }

  return 'redis://localhost:6379';
}

function requiresStrictRemoteRuntime() {
  const nodeEnv = `${process.env.NODE_ENV || 'development'}`.trim().toLowerCase();
  return (
    nodeEnv === 'production' ||
    nodeEnv === 'staging' ||
    process.env.LIFENEST_RUNTIME_ENV_VALIDATION === 'strict'
  );
}

function assertNoLocalRedisUrl(value: string) {
  if (!requiresRemoteDependencyRuntime()) {
    return;
  }

  try {
    const parsed = new URL(value);
    if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(parsed.hostname)) {
      throw new Error('REDIS_URL must not target localhost in production or staging.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('localhost')) {
      throw error;
    }
  }
}

function requiresRemoteDependencyRuntime() {
  const nodeEnv = `${process.env.NODE_ENV || 'development'}`.trim().toLowerCase();
  return nodeEnv === 'production' || nodeEnv === 'staging';
}
