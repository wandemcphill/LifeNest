import type { Job } from 'bullmq';
import {
  queueDeadLetterDescriptor,
  queueIdempotency,
  queueMetricsSurface,
  getQueueContract,
  LifeNestQueueName,
  LifeNestStandaloneWorkerQueueName,
  QueueProcessorResult,
  QueueProcessorStatus,
  validateQueuePayload,
} from './queue-contracts';

export type LifeNestQueueProcessorResult = QueueProcessorResult<
  Record<string, unknown>
>;
export type PlaceholderProcessorResult = LifeNestQueueProcessorResult;

export const LIFENEST_QUEUE_PROCESSORS: Record<
  LifeNestStandaloneWorkerQueueName,
  (job: Pick<Job, 'id' | 'name' | 'data'>) => Promise<PlaceholderProcessorResult>
> = {
  'replay-processing': createPlaceholderProcessor(
    'replay-processing',
    'Phase 2 replay processing placeholder only; no replay is marked ready here.',
  ),
  'media-transcoding': createPlaceholderProcessor(
    'media-transcoding',
    'Phase 2 media transcoding placeholder only; no object storage writes are performed here.',
  ),
  'push-notifications': createPlaceholderProcessor(
    'push-notifications',
    'Delivery skeleton validates payloads before a provider adapter is wired.',
  ),
  'moderation-events': createPlaceholderProcessor(
    'moderation-events',
    'Moderation skeleton validates payloads before model/provider execution is wired.',
  ),
};

function createPlaceholderProcessor(
  queueName: LifeNestQueueName,
  note: string,
): (job: Pick<Job, 'id' | 'name' | 'data'>) => Promise<PlaceholderProcessorResult> {
  return async (job) => {
    const payload = asPayload(job.data);
    const validation = validateQueuePayload(queueName, payload);

    if (!validation.valid) {
      throw new Error(
        `Invalid ${queueName} payload: ${validation.errors.join('; ')}`,
      );
    }

    return createQueueProcessorResult(
      queueName,
      job,
      payload,
      note,
      'validated_placeholder',
    );
  };
}

export function createQueueProcessorResult(
  queueName: LifeNestQueueName,
  job: Pick<Job, 'id' | 'name' | 'data'>,
  payload: Record<string, unknown>,
  note: string,
  status: QueueProcessorStatus = 'completed',
  execution?: unknown,
): LifeNestQueueProcessorResult {
  const contract = getQueueContract(queueName);
  const validation = validateQueuePayload(queueName, payload);
  const metrics = queueMetricsSurface(queueName);

  return {
    resultType: status,
    queueName,
    jobId: job.id,
    jobName: job.name || contract.jobName,
    status,
    payload,
    payloadValidation: validation,
    idempotency: queueIdempotency(queueName, payload),
    metrics: {
      ...metrics,
      labels: {
        ...metrics.labels,
        resultType: status,
      },
    },
    deadLetter: queueDeadLetterDescriptor(queueName),
    terminalStates: contract.terminalStates,
    emittedEvents: contract.emittedEvents,
    execution,
    note,
  };
}

function asPayload(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {};
  }

  return data as Record<string, unknown>;
}
