import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));
const apiDir = resolve(repoRoot, 'apps/api');
const workerEntrypoint = resolve(
  apiDir,
  'dist/modules/redis/worker-entrypoint.js',
);

await run('npm', ['--workspace', 'apps/api', 'run', 'build'], repoRoot);

if (!existsSync(workerEntrypoint)) {
  throw new Error(`Worker entrypoint was not built: ${workerEntrypoint}`);
}

await run(process.execPath, [workerEntrypoint], repoRoot, {
  stdio: 'inherit',
});

function envOrDevDefault(name, fallback) {
  const value = process.env[name];
  if (value && value.trim()) {
    return value;
  }

  if (requiresExplicitRuntimeEnv()) {
    throw new Error(`${name} is required when starting the BullMQ worker outside development.`);
  }

  return fallback;
}

function requiresExplicitRuntimeEnv() {
  const nodeEnv = `${process.env.NODE_ENV || 'development'}`.trim().toLowerCase();
  return (
    nodeEnv === 'production' ||
    nodeEnv === 'staging' ||
    process.env.LIFENEST_RUNTIME_ENV_VALIDATION === 'strict'
  );
}

function run(command, args, cwd, options = {}) {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn(command, args, {
      cwd,
      env: {
        ...process.env,
        REDIS_URL: envOrDevDefault('REDIS_URL', 'redis://localhost:6379'),
        BULLMQ_PREFIX: envOrDevDefault('BULLMQ_PREFIX', 'lifenest'),
        LIFENEST_QUEUE_RUNTIME_ROLE: envOrDevDefault(
          'LIFENEST_QUEUE_RUNTIME_ROLE',
          'worker,scheduler',
        ),
        WORKER_HEALTH_PORT: envOrDevDefault('WORKER_HEALTH_PORT', '3001'),
      },
      shell: process.platform === 'win32',
      stdio: options.stdio ?? 'inherit',
    });

    child.on('error', rejectPromise);
    child.on('exit', (code, signal) => {
      if (code === 0) {
        resolvePromise();
        return;
      }

      rejectPromise(
        new Error(
          `${command} ${args.join(' ')} exited with ${
            signal ? `signal ${signal}` : `code ${code}`
          }`,
        ),
      );
    });
  });
}
