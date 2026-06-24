import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Queue, QueueEvents, Worker, type Job } from 'bullmq';
import {
  correlationFromRecord,
  logRuntimeEvent,
} from '../../common/observability/runtime-logger';
import {
  BULLMQ_QUEUE_POLICY,
  BULLMQ_QUEUE_CONCURRENCY,
  createBullMqConnectionOptions,
  deadLetterQueueName,
  getQueueContract,
  LIFENEST_ALL_QUEUE_NAMES,
  LifeNestQueueName,
  queueRuntimeCanProcess,
  queueRuntimeCanProduce,
  queueRuntimeCanSchedule,
  queueRuntimeRoles,
  queueDeadLetterDescriptor,
  queueJobId,
  validateQueuePayload,
} from './queue-contracts';

export type LifeNestQueueProcessor = (
  job: Pick<Job, 'id' | 'name' | 'data'>,
) => Promise<unknown> | unknown;

export interface QueueEnqueueOptions {
  jobId?: string;
  delayMs?: number;
}

@Injectable()
export class QueueRegistryService implements OnModuleDestroy {
  private readonly connection = createBullMqConnectionOptions();
  private readonly runtimeRoles = queueRuntimeRoles();
  private readonly queues = new Map<LifeNestQueueName, Queue>();
  private readonly workers = new Map<LifeNestQueueName, Worker>();
  private readonly events = new Map<LifeNestQueueName, QueueEvents>();
  private readonly deadLetterQueues = new Map<LifeNestQueueName, Queue>();

  getQueue(name: LifeNestQueueName): Queue {
    if (!LIFENEST_ALL_QUEUE_NAMES.includes(name)) {
      throw new Error(`Unknown LifeNest queue: ${name}`);
    }

    const existing = this.queues.get(name);
    if (existing) {
      return existing;
    }

    const queue = new Queue(name, {
      connection: this.connection as any,
      prefix: process.env.BULLMQ_PREFIX ?? 'lifenest',
    });
    this.queues.set(name, queue);
    return queue;
  }

  listQueues() {
    return LIFENEST_ALL_QUEUE_NAMES.map((name) => ({
      name,
      prefix: process.env.BULLMQ_PREFIX ?? 'lifenest',
      contract: {
        jobName: getQueueContract(name).jobName,
        producerSurface: getQueueContract(name).producerSurface,
        workerSurface: getQueueContract(name).workerSurface,
        terminalStates: getQueueContract(name).terminalStates,
        deadLetterQueueName: deadLetterQueueName(name),
        idempotencyKey: 'payload-derived',
      },
      metrics: {
        counters: [
          'jobs_enqueued_total',
          'jobs_duplicate_suppressed_total',
          'jobs_dead_lettered_total',
        ],
      },
    }));
  }

  async enqueue(
    queueName: LifeNestQueueName,
    jobName = getQueueContract(queueName).jobName,
    payload: Record<string, unknown> = {},
    jobIdOrOptions?: string | QueueEnqueueOptions,
  ) {
    if (!queueRuntimeCanProduce(this.runtimeRoles)) {
      throw new Error(
        `Queue runtime role ${this.runtimeRoles.join(',')} cannot enqueue ${queueName}`,
      );
    }

    const validation = validateQueuePayload(queueName, payload);

    if (!validation.valid) {
      throw new Error(
        `Invalid ${queueName} payload: ${validation.errors.join('; ')}`,
      );
    }

    const options =
      typeof jobIdOrOptions === 'string'
        ? { jobId: jobIdOrOptions }
        : jobIdOrOptions ?? {};
    const idempotencyKey = options.jobId ?? queueJobId(queueName, payload);
    const delay = normalizeDelayMs(options.delayMs);

    const job = await this.getQueue(queueName).add(jobName, payload, {
      ...BULLMQ_QUEUE_POLICY,
      jobId: idempotencyKey,
      ...(delay === undefined ? {} : { delay }),
    });
    logRuntimeEvent({
      event: 'queue.job.enqueued',
      correlation: {
        ...correlationFromRecord(payload),
        workerJobId: String(job.id ?? idempotencyKey),
      },
      metadata: {
        queueName,
        jobName,
        jobId: job.id,
        idempotencyKey,
        delayMs: delay,
        attempts: BULLMQ_QUEUE_POLICY.attempts,
      },
    });
    return job;
  }

  registerProcessor(queueName: LifeNestQueueName, processor: LifeNestQueueProcessor) {
    if (!queueRuntimeCanProcess(this.runtimeRoles)) {
      return {
        queueName,
        registered: false as const,
        reason: 'producer_only_role' as const,
        runtimeRoles: this.runtimeRoles,
      };
    }

    const existingWorker = this.workers.get(queueName);

    if (existingWorker) {
      return {
        queueName,
        registered: false as const,
        reason: 'already_registered' as const,
      };
    }

    const prefix = process.env.BULLMQ_PREFIX ?? 'lifenest';
    const worker = new Worker(
      queueName,
      async (job) => {
        const payload = asPayload(job.data);
        const validation = validateQueuePayload(queueName, payload);

        if (!validation.valid) {
          throw new Error(
            `Invalid ${queueName} payload: ${validation.errors.join('; ')}`,
          );
        }

        return processor({
          id: job.id,
          name: job.name || getQueueContract(queueName).jobName,
          data: payload,
        });
      },
      {
        connection: this.connection as any,
        prefix,
        concurrency: BULLMQ_QUEUE_CONCURRENCY[queueName],
      },
    );
    const queueEvents = new QueueEvents(queueName, {
      connection: this.connection as any,
      prefix,
    });

    this.workers.set(queueName, worker);
    this.events.set(queueName, queueEvents);
    this.attachWorkerLogging(queueName, worker, queueEvents);

    return {
      queueName,
      registered: true as const,
      concurrency: BULLMQ_QUEUE_CONCURRENCY[queueName],
    };
  }

  describeRuntimeSurfaces() {
    return LIFENEST_ALL_QUEUE_NAMES.map((queueName) => ({
      queueName,
      idempotencyKey: 'payload-derived',
      deadLetter: queueDeadLetterDescriptor(queueName),
      processorResult: 'QueueProcessorResult',
      metricsSurface: ['jobs_enqueued_total', 'jobs_dead_lettered_total'],
    }));
  }

  describeRuntimeRoles() {
    return {
      roles: this.runtimeRoles,
      canProduce: queueRuntimeCanProduce(this.runtimeRoles),
      canProcess: queueRuntimeCanProcess(this.runtimeRoles),
      canSchedule: this.canSchedule(),
      registeredProcessors: this.registeredProcessorNames(),
    };
  }

  canSchedule(): boolean {
    return queueRuntimeCanSchedule(this.runtimeRoles);
  }

  registeredProcessorNames(): LifeNestQueueName[] {
    return Array.from(this.workers.keys());
  }

  async waitForRegisteredProcessorsReady(): Promise<void> {
    await Promise.all([
      ...Array.from(this.workers.values()).map((worker) => worker.waitUntilReady()),
      ...Array.from(this.events.values()).map((queueEvents) => queueEvents.waitUntilReady()),
    ]);
  }

  async checkRedis(): Promise<boolean> {
    try {
      const queue = this.getQueue(LIFENEST_ALL_QUEUE_NAMES[0]);
      const client = await queue.client;
      return (await (client as any).ping?.()) === 'PONG';
    } catch {
      return false;
    }
  }

  /**
   * Cross-node evidence for M-2: how many BullMQ workers are currently attached to
   * a queue. A producer/api node uses this to detect that the worker/scheduler
   * service is missing entirely. Returns 0 on any error (fail closed).
   */
  async countQueueWorkers(name: LifeNestQueueName): Promise<number> {
    try {
      const workers = await (this.getQueue(name) as any).getWorkersCount?.();
      if (typeof workers === 'number') {
        return workers;
      }
      const list = await this.getQueue(name).getWorkers();
      return Array.isArray(list) ? list.length : 0;
    } catch {
      return 0;
    }
  }

  async checkBullMqProducers(): Promise<boolean> {
    try {
      await Promise.all(
        LIFENEST_ALL_QUEUE_NAMES.map(async (name) => {
          const queue = this.getQueue(name);
          await queue.getJobCounts('waiting', 'delayed', 'active', 'failed');
        }),
      );
      return true;
    } catch {
      return false;
    }
  }

  async collectQueueMetrics() {
    const checkedAt = new Date().toISOString();
    const queues = await Promise.all(
      LIFENEST_ALL_QUEUE_NAMES.map(async (queueName) => {
        const queue = this.getQueue(queueName);
        const deadQueue = this.getDeadLetterQueue(queueName);
        const counts = await queue.getJobCounts(
          'waiting',
          'delayed',
          'active',
          'failed',
          'completed',
          'paused',
        );
        const deadCounts = await deadQueue.getJobCounts(
          'waiting',
          'delayed',
          'active',
          'failed',
          'completed',
        );

        return Object.freeze({
          queueName,
          counts: Object.freeze({
            waiting: Number((counts as any).waiting || 0),
            delayed: Number((counts as any).delayed || 0),
            active: Number((counts as any).active || 0),
            failed: Number((counts as any).failed || 0),
            completed: Number((counts as any).completed || 0),
            paused: Number((counts as any).paused || 0),
          }),
          deadLetter: Object.freeze({
            queueName: deadLetterQueueName(queueName),
            waiting: Number((deadCounts as any).waiting || 0),
            delayed: Number((deadCounts as any).delayed || 0),
            active: Number((deadCounts as any).active || 0),
            failed: Number((deadCounts as any).failed || 0),
            completed: Number((deadCounts as any).completed || 0),
          }),
        });
      }),
    );

    return Object.freeze({
      checkedAt,
      queues: Object.freeze(queues),
      totals: Object.freeze(
        queues.reduce(
          (totals, queue) => ({
            waiting: totals.waiting + queue.counts.waiting,
            delayed: totals.delayed + queue.counts.delayed,
            active: totals.active + queue.counts.active,
            failed: totals.failed + queue.counts.failed,
            completed: totals.completed + queue.counts.completed,
            dlqWaiting: totals.dlqWaiting + queue.deadLetter.waiting,
            dlqFailed: totals.dlqFailed + queue.deadLetter.failed,
            dlqCompleted: totals.dlqCompleted + queue.deadLetter.completed,
          }),
          {
            waiting: 0,
            delayed: 0,
            active: 0,
            failed: 0,
            completed: 0,
            dlqWaiting: 0,
            dlqFailed: 0,
            dlqCompleted: 0,
          },
        ),
      ),
    });
  }

  async onModuleDestroy() {
    await Promise.all(
      [
        ...Array.from(this.workers.values()).map(async (worker) => {
          await worker.close();
        }),
        ...Array.from(this.events.values()).map(async (queueEvents) => {
          await queueEvents.close();
        }),
        ...Array.from(this.deadLetterQueues.values()).map(async (queue) => {
          await queue.close();
        }),
        ...Array.from(this.queues.values()).map(async (queue) => {
          await queue.close();
        }),
      ],
    );
  }

  private attachWorkerLogging(
    queueName: LifeNestQueueName,
    worker: Worker,
    queueEvents: QueueEvents,
  ) {
    worker.on('completed', (job, result) => {
      logRuntimeEvent({
        event: 'queue.job.completed',
        correlation: {
          ...correlationFromRecord(job.data),
          workerJobId: String(job.id ?? ''),
        },
        metadata: {
          queueName,
          jobId: job.id,
          jobName: job.name,
          resultType: result?.resultType,
          idempotencyKey: result?.idempotency?.key,
        },
      });
    });

    worker.on('failed', (job, error) => {
      const attempts = job?.opts?.attempts ?? BULLMQ_QUEUE_POLICY.attempts;
      const attemptsExhausted = Boolean(job && job.attemptsMade >= attempts);

      logRuntimeEvent({
        level: attemptsExhausted ? 'error' : 'warn',
        event: attemptsExhausted ? 'queue.job.failed_exhausted' : 'queue.job.retry_scheduled',
        correlation: {
          ...correlationFromRecord(asPayload(job?.data)),
          workerJobId: String(job?.id ?? ''),
        },
        metadata: {
          queueName,
          jobId: job?.id,
          jobName: job?.name,
          attemptsMade: job?.attemptsMade,
          attempts,
          deadLettered: attemptsExhausted,
        },
        error,
      });

      if (attemptsExhausted) {
        void this.publishDeadLetter(queueName, job, error, 'retry_attempts_exhausted');
      }
    });

    worker.on('error', (error) => {
      logRuntimeEvent({
        level: 'error',
        event: 'queue.worker.error',
        metadata: { queueName },
        error,
      });
    });

    queueEvents.on('error', (error) => {
      logRuntimeEvent({
        level: 'error',
        event: 'queue.events.error',
        metadata: { queueName },
        error,
      });
    });
  }

  private getDeadLetterQueue(queueName: LifeNestQueueName): Queue {
    const existing = this.deadLetterQueues.get(queueName);
    if (existing) {
      return existing;
    }

    const queue = new Queue(deadLetterQueueName(queueName), {
      connection: this.connection as any,
      prefix: process.env.BULLMQ_PREFIX ?? 'lifenest',
    });
    this.deadLetterQueues.set(queueName, queue);
    return queue;
  }

  private async publishDeadLetter(
    queueName: LifeNestQueueName,
    job: Job | undefined,
    error: Error,
    reasonCode: 'retry_attempts_exhausted' | 'processor_exception',
  ) {
    const descriptor = queueDeadLetterDescriptor(queueName);
    const failedAt = new Date().toISOString();

    await this.getDeadLetterQueue(queueName).add(
      'dead-letter',
      {
        originalQueueName: queueName,
        originalJobId: job?.id,
        originalJobName: job?.name,
        payload: job?.data ?? {},
        attemptsMade: job?.attemptsMade ?? 0,
        failedAt,
        error: error.message,
        reasonCode,
        retentionDays: descriptor.retentionDays,
      },
      {
        jobId: `${descriptor.deadLetterQueueName}:${job?.id ?? failedAt}`,
        attempts: 1,
        removeOnComplete: {
          age: descriptor.retentionDays * 86_400,
          count: 10_000,
        },
      },
    );
    logRuntimeEvent({
      level: 'error',
      event: 'queue.job.dead_lettered',
      correlation: {
        ...correlationFromRecord(asPayload(job?.data)),
        workerJobId: String(job?.id ?? ''),
      },
      metadata: {
        queueName,
        deadLetterQueueName: descriptor.deadLetterQueueName,
        originalJobId: job?.id,
        originalJobName: job?.name,
        attemptsMade: job?.attemptsMade ?? 0,
        reasonCode,
        retentionDays: descriptor.retentionDays,
      },
      error,
    });
  }
}

function asPayload(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {};
  }

  return data as Record<string, unknown>;
}

function normalizeDelayMs(delayMs: number | undefined) {
  if (delayMs === undefined) {
    return undefined;
  }

  if (!Number.isFinite(delayMs) || delayMs <= 0) {
    return 0;
  }

  return Math.floor(delayMs);
}
