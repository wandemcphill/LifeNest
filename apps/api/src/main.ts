import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import {
  logRuntimeEvent,
  runtimeDependencySummary,
  validateRuntimeEnvironment,
} from './common/runtime/runtime-env';
import { AppModule } from './app.module';

async function bootstrap() {
  process.env.LIFENEST_QUEUE_RUNTIME_ROLE ??= 'api';
  const runtime = validateRuntimeEnvironment({ service: 'api' });
  const port = Number(process.env.PORT ?? 3000);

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
  });
  process.once('SIGTERM', () => {
    logRuntimeEvent('api.shutdown_signal', {
      service: 'lifenest-api',
      signal: 'SIGTERM',
    }, 'warn');
  });

  await app.listen(port);

  logRuntimeEvent('api.ready', {
    service: 'lifenest-api',
    port,
    readinessPath: '/api/ready',
    healthPath: '/api/health',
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
  logRuntimeEvent('api.startup_failed', {
    service: 'lifenest-api',
    error: error.message,
  }, 'error');
  process.exit(1);
});
