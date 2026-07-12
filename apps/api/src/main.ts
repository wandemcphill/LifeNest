import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import {
  logRuntimeEvent,
  runtimeDependencySummary,
  validateRuntimeEnvironment,
} from './common/runtime/runtime-env';
import { emitFatalAlert, installGlobalCrashHandlers } from './common/observability/alerting';
import { AppModule } from './app.module';
import {
  createLifeNestWorkerRuntime,
  startWorkerReadinessServer,
  type LifeNestWorkerRuntime,
} from './modules/redis/worker-entrypoint';
import { queueRuntimeCanProcess, queueRuntimeCanSchedule, queueRuntimeRoles } from './modules/redis/queue-contracts';

async function bootstrap() {
  installGlobalCrashHandlers('lifenest-api');
  process.env.LIFENEST_QUEUE_RUNTIME_ROLE ??= 'api';
  const runtime = validateRuntimeEnvironment({ service: 'api' });
  const port = Number(process.env.PORT ?? 3000);

  // Cost-reduced deployment: when QUEUE_RUNTIME_ROLE includes worker/scheduler
  // (Render's standalone lifenest-worker service was removed), run the BullMQ
  // worker + scheduler in this same process instead of a second paid service.
  const roles = queueRuntimeRoles();
  let workerRuntime: LifeNestWorkerRuntime | undefined;
  if (queueRuntimeCanProcess(roles) || queueRuntimeCanSchedule(roles)) {
    workerRuntime = createLifeNestWorkerRuntime();
    startWorkerReadinessServer(workerRuntime);
    workerRuntime.waitUntilReady().catch((error) => {
      void emitFatalAlert({
        service: 'lifenest-api',
        event: 'worker.not_ready',
        error,
        context: { runtimeRoles: workerRuntime?.runtimeRoles },
      }).finally(() => {
        process.exit(1);
      });
    });
  }

  logRuntimeEvent('api.starting', {
    service: 'lifenest-api',
    port,
    nodeEnv: runtime.nodeEnv,
    strictEnvValidation: runtime.strict,
    dependencyHosts: runtimeDependencySummary(),
  });

  const app = await NestFactory.create(AppModule, { rawBody: true });
  const requestId = new RequestIdMiddleware();

  app.setGlobalPrefix('api');
  app.enableCors({
    origin: resolveCorsOrigins(),
    credentials: true,
  });
  app.use(requestId.use.bind(requestId));
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );
  app.enableShutdownHooks();

  process.once('SIGINT', () => {
    logRuntimeEvent('api.shutdown_signal', {
      service: 'lifenest-api',
      signal: 'SIGINT',
    }, 'warn');
    void workerRuntime?.close();
  });
  process.once('SIGTERM', () => {
    logRuntimeEvent('api.shutdown_signal', {
      service: 'lifenest-api',
      signal: 'SIGTERM',
    }, 'warn');
    void workerRuntime?.close();
  });

  await app.listen(port);

  logRuntimeEvent('api.ready', {
    service: 'lifenest-api',
    port,
    readinessPath: '/api/ready',
    healthPath: '/api/health',
    workerRolesInProcess: workerRuntime?.runtimeRoles ?? [],
  });
}

function resolveCorsOrigins() {
  const raw = process.env.CORS_ORIGINS ?? process.env.ALLOWED_ORIGINS;
  if (!raw) {
    return false;
  }

  const origins = raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return origins.length ? origins : false;
}

bootstrap().catch((error) => {
  void emitFatalAlert({
    service: 'lifenest-api',
    event: 'api.startup_failed',
    error,
  }).finally(() => {
    process.exit(1);
  });
});
