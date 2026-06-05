import type { OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker, QueueEvents, type Job } from 'bullmq';
import {
  BULLMQ_QUEUE_POLICY,
  createBullMqConnectionOptions,
  queueRuntimeCanProcess,
  queueRuntimeRoles,
} from '../redis/queue-contracts';
import {
  type CorrelationIds,
  compactCorrelation,
  correlationFromRecord,
  logRuntimeEvent,
} from '../../common/observability/runtime-logger';
import { messagingConfigFromEnv } from '../../config/messaging.config';

export type MessagingDeliveryChannel = 'email' | 'sms' | 'push';

export interface MessagingDeliveryPayload {
  messageId: string;
  requestedAt: string;
  notificationId?: string;
  correlation?: CorrelationIds;
}

export interface MessagingDeliveryResult {
  accepted: boolean;
  providerMessageId?: string;
  retryable: boolean;
  failureState?: string;
  provider?: string;
}

export interface MessagingDeliveryQueueOptions<
  TPayload extends MessagingDeliveryPayload,
  TResult extends MessagingDeliveryResult,
> {
  channel: MessagingDeliveryChannel;
  queueName: string;
  jobName: string;
  processor: (payload: TPayload) => Promise<TResult>;
  sanitize: (payload: TPayload) => Record<string, unknown>;
}

export interface MessagingDeliveryQueueLike<
  TPayload extends MessagingDeliveryPayload,
  TResult extends MessagingDeliveryResult,
> {
  enqueue(payload: TPayload, jobId?: string): Promise<TResult>;
}

export class MessagingDeliveryQueue<
  TPayload extends MessagingDeliveryPayload,
  TResult extends MessagingDeliveryResult,
> implements MessagingDeliveryQueueLike<TPayload, TResult>, OnModuleDestroy {
  private readonly connection = createBullMqConnectionOptions();
  private readonly prefix = process.env.BULLMQ_PREFIX ?? 'lifenest';
  private queue?: Queue<TPayload>;
  private deadLetterQueue?: Queue;
  private worker?: Worker<TPayload, TResult>;
  private events?: QueueEvents;

  constructor(private readonly options: MessagingDeliveryQueueOptions<TPayload, TResult>) {}

  async enqueue(payload: TPayload, jobId = payload.messageId): Promise<TResult> {
    const config = messagingConfigFromEnv();

    if (!config.queue.enabled) {
      return this.queueUnavailableResult('messaging_queue_disabled');
    }

    try {
      const job = await this.getQueue().add(this.options.jobName as any, payload as any, {
        ...BULLMQ_QUEUE_POLICY,
        jobId,
      });

      this.log('messaging.job.enqueued', payload, {
        jobId: job.id,
        status: 'queued',
      });

      return {
        accepted: true,
        providerMessageId: String(job.id ?? jobId),
        retryable: false,
        provider: 'bullmq',
      } as TResult;
    } catch {
      this.log('messaging.job.enqueue_failed', payload, {
        status: 'queue_unavailable',
      }, 'error');
      return this.queueUnavailableResult('queue_unavailable');
    }
  }

  startWorkerIfEnabled(): void {
    const config = messagingConfigFromEnv();
    const roles = queueRuntimeRoles();

    if (!config.queue.enabled || !config.queue.workerEnabled || !queueRuntimeCanProcess(roles)) {
      return;
    }

    if (this.worker) {
      return;
    }

    this.worker = new Worker<TPayload, TResult>(
      this.options.queueName,
      (job) => this.process(job),
      {
        connection: this.connection as any,
        prefix: this.prefix,
        concurrency: config.queue.concurrency,
      },
    );
    this.events = new QueueEvents(this.options.queueName, {
      connection: this.connection as any,
      prefix: this.prefix,
    });
    this.attachWorkerLogging();
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([
      this.worker?.close(),
      this.events?.close(),
      this.deadLetterQueue?.close(),
      this.queue?.close(),
    ]);
  }

  private async process(job: Job<TPayload>): Promise<TResult> {
    const payload = job.data;

    try {
      const result = await this.options.processor(payload);

      if (result.accepted) {
        this.log('messaging.delivery.accepted', payload, {
          jobId: job.id,
          status: 'accepted',
          provider: result.provider,
          providerMessageId: result.providerMessageId,
        });
        return result;
      }

      if (result.retryable) {
        throw new RetryableMessagingDeliveryError(result.failureState || 'retryable_failure');
      }

      await this.publishDeadLetter(job, result.failureState || 'permanent_failure');
      this.log('messaging.delivery.permanent_failure', payload, {
        jobId: job.id,
        status: 'failed',
        provider: result.provider,
        failureState: result.failureState,
        retryable: false,
      }, 'warn');
      return result;
    } catch (error) {
      if (error instanceof RetryableMessagingDeliveryError) {
        throw error;
      }

      throw new RetryableMessagingDeliveryError('provider_exception');
    }
  }

  private attachWorkerLogging(): void {
    this.worker?.on('failed', (job, error) => {
      const attempts = job?.opts?.attempts ?? BULLMQ_QUEUE_POLICY.attempts;
      const exhausted = Boolean(job && job.attemptsMade >= attempts);
      const payload = this.asPayload(job?.data);

      this.log(
        exhausted ? 'messaging.delivery.retry_exhausted' : 'messaging.delivery.retry_scheduled',
        payload,
        {
          jobId: job?.id,
          status: exhausted ? 'dead_lettered' : 'retry_scheduled',
          attemptsMade: job?.attemptsMade,
          attempts,
          failureState: error.message,
        },
        exhausted ? 'error' : 'warn',
      );

      if (exhausted && job) {
        void this.publishDeadLetter(job, 'retry_attempts_exhausted');
      }
    });

    this.worker?.on('error', (error) => {
      logRuntimeEvent({
        level: 'error',
        event: 'messaging.worker.error',
        metadata: {
          channel: this.options.channel,
          queueName: this.options.queueName,
          status: 'worker_error',
        },
        error: new RetryableMessagingDeliveryError(error.message),
      });
    });

    this.events?.on('error', (error) => {
      logRuntimeEvent({
        level: 'error',
        event: 'messaging.queue_events.error',
        metadata: {
          channel: this.options.channel,
          queueName: this.options.queueName,
          status: 'queue_events_error',
        },
        error: new RetryableMessagingDeliveryError(error.message),
      });
    });
  }

  private async publishDeadLetter(
    job: Pick<Job<TPayload>, 'id' | 'name' | 'data' | 'attemptsMade'>,
    reasonCode: string,
  ): Promise<void> {
    const payload = this.asPayload(job.data);
    const failedAt = new Date().toISOString();

    await this.getDeadLetterQueue().add(
      'dead-letter',
      {
        channel: this.options.channel,
        originalQueueName: this.options.queueName,
        originalJobId: job.id,
        originalJobName: job.name,
        attemptsMade: job.attemptsMade ?? 0,
        failedAt,
        reasonCode,
        payload: this.options.sanitize(payload),
      },
      {
        jobId: `${this.options.queueName}.dead:${job.id ?? payload.messageId ?? failedAt}`,
        attempts: 1,
        removeOnComplete: {
          age: BULLMQ_QUEUE_POLICY.deadLetter.retentionDays * 86_400,
          count: 10_000,
        },
      },
    );
  }

  private getQueue(): Queue<TPayload> {
    if (!this.queue) {
      this.queue = new Queue<TPayload>(this.options.queueName, {
        connection: this.connection as any,
        prefix: this.prefix,
      });
    }

    return this.queue;
  }

  private getDeadLetterQueue(): Queue {
    if (!this.deadLetterQueue) {
      this.deadLetterQueue = new Queue(`${this.options.queueName}.dead`, {
        connection: this.connection as any,
        prefix: this.prefix,
      });
    }

    return this.deadLetterQueue;
  }

  private queueUnavailableResult(failureState: string): TResult {
    return {
      accepted: false,
      retryable: true,
      failureState,
      provider: 'bullmq',
    } as TResult;
  }

  private log(
    event: string,
    payload: TPayload,
    metadata: Record<string, unknown>,
    level: 'info' | 'warn' | 'error' = 'info',
  ): void {
    logRuntimeEvent({
      level,
      event,
      correlation: compactCorrelation({
        ...correlationFromRecord(payload as Record<string, unknown>),
        ...payload.correlation,
        workerJobId: String(metadata.jobId || payload.messageId || ''),
      }),
      metadata: {
        channel: this.options.channel,
        queueName: this.options.queueName,
        messageId: payload.messageId,
        notificationId: payload.notificationId,
        ...metadata,
      },
    });
  }

  private asPayload(value: unknown): TPayload {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as TPayload;
    }

    return {
      messageId: 'unknown',
      requestedAt: new Date().toISOString(),
    } as TPayload;
  }
}

class RetryableMessagingDeliveryError extends Error {
  constructor(failureState: string) {
    super(failureState);
    this.name = 'RetryableMessagingDeliveryError';
  }
}
