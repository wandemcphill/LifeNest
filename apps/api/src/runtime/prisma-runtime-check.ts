import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  logRuntimeEvent,
  runtimeDependencySummary,
  RuntimeServiceRole,
  validateRuntimeEnvironment,
} from '../common/runtime/runtime-env';

const schemaPath = resolve(process.cwd(), 'src/database/prisma/schema.prisma');
const shouldDeploy = process.argv.includes('--deploy');
const service = resolveServiceRole();

async function main() {
  process.env.LIFENEST_QUEUE_RUNTIME_ROLE ??= service === 'api' || service === 'migrate' ? 'api' : 'worker';

  validateRuntimeEnvironment({ service });

  if (!existsSync(schemaPath)) {
    throw new Error(`Prisma schema not found at ${schemaPath}`);
  }

  logRuntimeEvent('prisma.runtime_check.started', {
    service: runtimeServiceName(),
    deploy: shouldDeploy,
    schemaPath,
    dependencyHosts: runtimeDependencySummary(),
  });

  validateGeneratedPrismaClient();

  if (shouldDeploy) {
    runPrisma(['migrate', 'deploy', '--schema', schemaPath], 'prisma.migrate.deploy');
  }

  runPrisma(['migrate', 'status', '--schema', schemaPath], 'prisma.migrate.status');

  logRuntimeEvent('prisma.runtime_check.completed', {
    service: runtimeServiceName(),
    deploy: shouldDeploy,
    schemaPath,
  });
}

function validateGeneratedPrismaClient() {
  try {
    const prisma = require('@prisma/client');
    if (typeof prisma.PrismaClient !== 'function') {
      throw new Error('PrismaClient export is missing');
    }
    logRuntimeEvent('prisma.client.generated', {
      service: 'lifenest-runtime',
    });
  } catch (error) {
    throw new Error(
      `Generated Prisma Client is unavailable; run prisma generate before runtime boot: ${
        (error as Error).message
      }`,
    );
  }
}

function runPrisma(args: string[], event: string) {
  logRuntimeEvent(`${event}.started`, {
    service: 'lifenest-runtime',
    args,
  });

  const result = spawnSync('npx', ['prisma', ...args], {
    cwd: process.cwd(),
    env: process.env,
    shell: process.platform === 'win32',
    stdio: 'inherit',
  });

  if (result.status !== 0) {
    throw new Error(`${event} failed with exit code ${result.status ?? 'unknown'}`);
  }

  logRuntimeEvent(`${event}.completed`, {
    service: 'lifenest-runtime',
  });
}

main().catch((error) => {
  logRuntimeEvent('prisma.runtime_check.failed', {
    service: runtimeServiceName(),
    error: (error as Error).message,
  }, 'error');
  process.exit(1);
});

function resolveServiceRole(): RuntimeServiceRole {
  const explicit = readArg('--service') as RuntimeServiceRole | undefined;
  if (
    explicit &&
    ['api', 'worker', 'scheduler', 'migrate', 'turbulence-runner'].includes(explicit)
  ) {
    return explicit;
  }
  return shouldDeploy ? 'migrate' : 'api';
}

function readArg(name: string) {
  const index = process.argv.indexOf(name);
  if (index < 0) {
    return undefined;
  }
  return process.argv[index + 1];
}

function runtimeServiceName() {
  if (service === 'migrate') {
    return 'lifenest-migrate';
  }
  if (service === 'worker' || service === 'scheduler') {
    return 'lifenest-worker';
  }
  return 'lifenest-api';
}
