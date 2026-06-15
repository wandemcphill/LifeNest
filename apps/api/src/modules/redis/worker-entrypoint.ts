import { createServer, type Server } from 'node:http';
import { Queue, QueueEvents, Worker, type Job } from 'bullmq';
import {
  BULLMQ_QUEUE_POLICY,
  BULLMQ_QUEUE_CONCURRENCY,
  createBullMqConnectionOptions,
  deadLetterQueueName,
  LIFENEST_ALL_QUEUE_NAMES,
  LIFENEST_QUEUE_NAMES,
  LifeNestQueueName,
  queueDeadLetterDescriptor,
  queueRuntimeCanProcess,
  queueRuntimeRoles,
} from './queue-contracts';
import { LIFENEST_QUEUE_PROCESSORS } from './queue-processors';
import { QueueRegistryService } from './queue-registry.service';
import {
  logRuntimeEvent,
  runtimeDependencySummary,
  validateRuntimeEnvironment,
} from '../../common/runtime/runtime-env';
import { emitFatalAlert, installGlobalCrashHandlers } from '../../common/observability/alerting';

export interface LifeNestWorkerRuntime {
  queues: string[];
  runtimeRoles: ReturnType<typeof queueRuntimeRoles>;
  isReady(): boolean;
  readinessError(): Error | undefined;
  waitUntilReady(): Promise<void>;
  close(): Promise<void>;
}

export function createLifeNestWorkerRuntime() {
  process.env.LIFENEST_QUEUE_RUNTIME_ROLE ??= 'worker,scheduler';
  const runtimeValidation = validateRuntimeEnvironment({
    service: queueRuntimeRoles().includes('scheduler') ? 'scheduler' : 'worker',
  });
  const connection = createBullMqConnectionOptions();
  const prefix = process.env.BULLMQ_PREFIX ?? 'lifenest';
  const runtimeRoles = queueRuntimeRoles();
  const standaloneQueueNames = queueRuntimeCanProcess(runtimeRoles)
    ? LIFENEST_QUEUE_NAMES
    : [];
  const deadLetterQueues = new Map<string, Queue>();
  let ready = false;
  let readyError: Error | undefined;

  logRuntimeEvent('worker.starting', {
    service: 'lifenest-worker',
    nodeEnv: runtimeValidation.nodeEnv,
    strictEnvValidation: runtimeValidation.strict,
    prefix,
    runtimeRoles,
    canProcess: queueRuntimeCanProcess(runtimeRoles),
    canSchedule: runtimeRoles.includes('scheduler') || runtimeRoles.includes('all'),
    dependencyHosts: runtimeDependencySummary(),
  });

  const domainContextPromise = bootstrapDomainContext().catch((error: Error) => {
    ready = false;
    readyError = error;
    throw error;
  });

  const workers = standaloneQueueNames.map(
    (queueName) =>
      new Worker(
        queueName,
        async (job) => LIFENEST_QUEUE_PROCESSORS[queueName](job),
        {
          connection: connection as any,
          prefix,
          concurrency: BULLMQ_QUEUE_CONCURRENCY[queueName],
        },
      ),
  );

  const events = standaloneQueueNames.map(
    (queueName) =>
      new QueueEvents(queueName, {
        connection: connection as any,
        prefix,
      }),
  );

  for (const worker of workers) {
    worker.on('completed', (job, result) => {
      console.log(
        JSON.stringify({
          service: 'lifenest-worker',
          event: 'job.completed',
          queueName: worker.name,
          jobId: job.id,
          jobName: job.name,
          resultType: result?.resultType,
          idempotencyKey: result?.idempotency?.key,
          metrics: result?.metrics?.labels,
        }),
      );
    });

    worker.on('failed', (job, error) => {
      const attempts = job?.opts?.attempts ?? BULLMQ_QUEUE_POLICY.attempts;
      const attemptsExhausted = Boolean(job && job.attemptsMade >= attempts);

      console.error(
        JSON.stringify({
          service: 'lifenest-worker',
          event: 'job.failed',
          queueName: worker.name,
          jobId: job?.id,
          jobName: job?.name,
          attemptsMade: job?.attemptsMade,
          attempts,
          deadLettered: attemptsExhausted,
          error: error.message,
          metric: 'jobs_failed_total',
        }),
      );

      if (attemptsExhausted) {
        void publishStandaloneDeadLetter(
          worker.name as LifeNestQueueName,
          job,
          error,
          connection,
          prefix,
          deadLetterQueues,
        );
      }
    });

    worker.on('error', (error) => {
      ready = false;
      readyError = error;
      console.error(
        JSON.stringify({
          service: 'lifenest-worker',
          event: 'worker.error',
          queueName: worker.name,
          error: error.message,
        }),
      );
    });
  }

  const readyPromise = Promise.all([
    ...workers.map((worker) => worker.waitUntilReady()),
    ...events.map((queueEvents) => queueEvents.waitUntilReady()),
    domainContextPromise,
  ])
    .then(() => {
      ready = true;
      readyError = undefined;
      logRuntimeEvent('worker.ready', {
        service: 'lifenest-worker',
        queues: standaloneQueueNames,
        runtimeRoles,
      });
    })
    .catch((error: Error) => {
      ready = false;
      readyError = error;
      throw error;
    });

  void readyPromise.catch(() => undefined);

  return {
    queues: [...LIFENEST_ALL_QUEUE_NAMES],
    runtimeRoles,
    isReady() {
      return ready;
    },
    readinessError() {
      return readyError;
    },
    waitUntilReady() {
      return readyPromise;
    },
    async close() {
      const domainContext = await domainContextPromise.catch(() => undefined);
      await Promise.all([
        ...workers.map((worker) => worker.close()),
        ...events.map((queueEvents) => queueEvents.close()),
        ...Array.from(deadLetterQueues.values()).map((queue) => queue.close()),
        domainContext?.close(),
      ]);
    },
  } satisfies LifeNestWorkerRuntime;
}

async function bootstrapDomainContext() {
  const [{ NestFactory }, { AppModule }] = await Promise.all([
    import('@nestjs/core'),
    import('../../app.module'),
  ]);
  const context = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn', 'log'],
  });
  const registry = context.get(QueueRegistryService);
  await registry.waitForRegisteredProcessorsReady();
  return context;
}

async function publishStandaloneDeadLetter(
  queueName: LifeNestQueueName,
  job: Job | undefined,
  error: Error,
  connection: ReturnType<typeof createBullMqConnectionOptions>,
  prefix: string,
  queues: Map<string, Queue>,
) {
  const descriptor = queueDeadLetterDescriptor(queueName);
  const queue =
    queues.get(queueName) ??
    new Queue(deadLetterQueueName(queueName), {
      connection: connection as any,
      prefix,
    });
  queues.set(queueName, queue);
  const failedAt = new Date().toISOString();

  await queue.add(
    'dead-letter',
    {
      originalQueueName: queueName,
      originalJobId: job?.id,
      originalJobName: job?.name,
      payload: job?.data ?? {},
      attemptsMade: job?.attemptsMade ?? 0,
      failedAt,
      error: error.message,
      reasonCode: 'retry_attempts_exhausted',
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
}

export function startWorkerReadinessServer(runtime: LifeNestWorkerRuntime) {
  const port = Number(process.env.WORKER_HEALTH_PORT ?? 3001);
  const server = createServer((request, response) => {
    if (request.url === '/healthz') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(
        JSON.stringify({
          service: 'lifenest-worker',
          status: 'alive',
          queues: runtime.queues,
          runtime: {
            roles: runtime.runtimeRoles,
          },
        }),
      );
      return;
    }

    if (request.url === '/readyz') {
      const isReady = runtime.isReady();
      response.writeHead(isReady ? 200 : 503, {
        'content-type': 'application/json',
      });
      response.end(
        JSON.stringify({
          service: 'lifenest-worker',
          status: isReady ? 'ready' : 'not_ready',
          queues: runtime.queues,
          runtime: {
            roles: runtime.runtimeRoles,
            canProcess: queueRuntimeCanProcess(runtime.runtimeRoles),
            canSchedule: runtime.runtimeRoles.includes('scheduler') || runtime.runtimeRoles.includes('all'),
          },
          error: runtime.readinessError()?.message,
        }),
      );
      return;
    }

    response.writeHead(404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'not_found' }));
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(
      JSON.stringify({
        service: 'lifenest-worker',
        event: 'readiness.server.started',
        port,
        endpoints: ['/healthz', '/readyz'],
      }),
    );
  });

  return server;
}

async function closeReadinessServer(server: Server) {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

if (require.main === module) {
  installGlobalCrashHandlers('lifenest-worker');

  const runtime = createLifeNestWorkerRuntime();
  const readinessServer = startWorkerReadinessServer(runtime);

  console.log(
    JSON.stringify({
      service: 'lifenest-worker',
      mode: 'bullmq-dedicated-worker',
      queues: runtime.queues,
    }),
  );

  const shutdown = async () => {
    await Promise.all([runtime.close(), closeReadinessServer(readinessServer)]);
    process.exit(0);
  };

  // Fail fast: a worker/scheduler that cannot reach ready state must page and
  // exit non-zero so Render restarts it, instead of lingering alive-but-idle
  // while money-movement jobs (settlement, payout, escrow) silently stall.
  runtime.waitUntilReady().catch((error) => {
    void emitFatalAlert({
      service: 'lifenest-worker',
      event: 'worker.not_ready',
      error,
      context: { runtimeRoles: runtime.runtimeRoles },
    }).finally(() => {
      void closeReadinessServer(readinessServer).catch(() => undefined);
      process.exit(1);
    });
  });

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
