import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Socket } from 'node:net';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiRequire = createRequire(resolve(root, 'apps/api/package.json'));
const runId = `g4a-${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}-${Math.random()
  .toString(36)
  .slice(2, 7)}`;

class BlockedCheck extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'BlockedCheck';
    this.details = details;
  }
}

function parseArgs(argv) {
  const parsed = {
    json: undefined,
    platform: process.env.LIFENEST_STAGING_PLATFORM || 'compose',
    composeFile: process.env.LIFENEST_STAGING_COMPOSE_FILE || 'docker-compose.staging.yml',
    databaseUrl:
      process.env.DATABASE_URL ||
      'postgresql://lifenest:lifenest@127.0.0.1:5432/lifenest?schema=public',
    redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    apiUrls: csv(process.env.LIFENEST_STAGING_API_URLS) || [
      'http://127.0.0.1:3101',
      'http://127.0.0.1:3102',
    ],
    workerReadyUrls: csv(process.env.LIFENEST_STAGING_WORKER_READY_URLS) || [
      'http://127.0.0.1:3201/readyz',
      'http://127.0.0.1:3202/readyz',
    ],
    schedulerReadyUrls: csv(process.env.LIFENEST_STAGING_SCHEDULER_READY_URLS) || [
      'http://127.0.0.1:3203/readyz',
    ],
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];
    if (arg === '--json' && next) {
      parsed.json = next;
      index += 1;
    } else if (arg === '--platform' && next) {
      parsed.platform = next;
      index += 1;
    } else if (arg === '--compose-file' && next) {
      parsed.composeFile = next;
      index += 1;
    } else if (arg === '--database-url' && next) {
      parsed.databaseUrl = next;
      index += 1;
    } else if (arg === '--redis-url' && next) {
      parsed.redisUrl = next;
      index += 1;
    } else if (arg === '--api-urls' && next) {
      parsed.apiUrls = csv(next) || [];
      index += 1;
    } else if (arg === '--worker-ready-urls' && next) {
      parsed.workerReadyUrls = csv(next) || [];
      index += 1;
    } else if (arg === '--scheduler-ready-urls' && next) {
      parsed.schedulerReadyUrls = csv(next) || [];
      index += 1;
    }
  }

  return parsed;
}

function csv(value) {
  if (!value) {
    return undefined;
  }
  const values = value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return values.length ? values : undefined;
}

const options = parseArgs(process.argv.slice(2));

function commandExists(command) {
  const probe = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [command], {
    stdio: 'ignore',
  });
  return probe.status === 0;
}

function run(command, args) {
  return spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: 'pipe',
  });
}

function maskDatabaseUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.password) {
      parsed.password = '***';
    }
    return parsed.toString();
  } catch {
    return '<invalid DATABASE_URL>';
  }
}

function tcpProbeUrl(rawUrl, timeoutMs = 1_500) {
  return new Promise((resolveProbe) => {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      resolveProbe(false);
      return;
    }

    const socket = new Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) {
        return;
      }
      settled = true;
      socket.destroy();
      resolveProbe(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80)), parsed.hostname);
  });
}

async function withTimeout(label, promise, timeoutMs = 10_000) {
  let timeout;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error(`Timed out during ${label}`)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

async function check(results, id, title, fn) {
  const startedAt = Date.now();
  try {
    const details = await withTimeout(title, Promise.resolve().then(fn), 20_000);
    results.push({
      id,
      title,
      status: 'passed',
      durationMs: Date.now() - startedAt,
      details: details || {},
    });
  } catch (error) {
    results.push({
      id,
      title,
      status: error instanceof BlockedCheck ? 'blocked' : 'failed',
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
      details: error?.details || {},
    });
  }
}

function optionalApiPackage(name) {
  try {
    return apiRequire(name);
  } catch (error) {
    throw new BlockedCheck(`Required API workspace package is unavailable: ${name}`, {
      packageName: name,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

async function fetchJson(url, expectedStatus = 200) {
  if (!(await tcpProbeUrl(url))) {
    throw new BlockedCheck(`HTTP endpoint is not reachable at ${url}`, { url });
  }

  const response = await fetch(url, { signal: AbortSignal.timeout(5_000) });
  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }
  if (response.status !== expectedStatus) {
    throw new Error(`Expected ${expectedStatus} from ${url}, got ${response.status}`);
  }
  return body;
}

async function checkComposeConfig() {
  if (options.platform !== 'compose') {
    return { platform: options.platform, skipped: 'non_compose_platform' };
  }

  const composePath = resolve(root, options.composeFile);
  if (!existsSync(composePath)) {
    throw new BlockedCheck('Staging Compose file is missing', { composeFile: options.composeFile });
  }

  if (!commandExists('docker')) {
    throw new BlockedCheck('Docker CLI is not available for disposable staging bring-up', {
      remediation: 'Install Docker or run with --platform external and provide live staging URLs.',
    });
  }

  const composeVersion = run('docker', ['compose', 'version']);
  if (composeVersion.status !== 0) {
    throw new BlockedCheck('Docker Compose plugin is not available', {
      stderr: composeVersion.stderr,
    });
  }

  const result = run('docker', ['compose', '-f', options.composeFile, 'config', '--quiet']);
  if (result.status !== 0) {
    throw new Error(`Staging Compose config failed validation: ${result.stderr || result.stdout}`);
  }

  return { composeFile: options.composeFile };
}

async function checkApiReadiness() {
  const bodies = [];
  for (const baseUrl of options.apiUrls) {
    const body = await fetchJson(`${baseUrl.replace(/\/$/, '')}/api/ready`);
    const roles = body.runtime?.roles || [];
    if (body.status !== 'ready') {
      throw new Error(`API at ${baseUrl} is not ready`);
    }
    if (!roles.includes('api') || body.runtime?.canProcess !== false || body.runtime?.canSchedule !== false) {
      throw new Error(`API at ${baseUrl} does not report producer-only runtime`);
    }
    bodies.push({ baseUrl, checks: body.checks, runtime: body.runtime });
  }
  return { apiCount: bodies.length, api: bodies };
}

async function checkWorkerReadiness() {
  const workers = [];
  for (const readyUrl of options.workerReadyUrls) {
    const body = await fetchJson(readyUrl);
    const roles = body.runtime?.roles || [];
    if (body.status !== 'ready') {
      throw new Error(`Worker at ${readyUrl} is not ready`);
    }
    if (!roles.includes('worker') || roles.includes('scheduler')) {
      throw new Error(`Worker at ${readyUrl} does not report worker-only runtime`);
    }
    workers.push({ readyUrl, queues: body.queues, runtime: body.runtime });
  }
  return { workerCount: workers.length, workers };
}

async function checkSchedulerReadiness() {
  const schedulers = [];
  for (const readyUrl of options.schedulerReadyUrls) {
    const body = await fetchJson(readyUrl);
    const roles = body.runtime?.roles || [];
    if (body.status !== 'ready') {
      throw new Error(`Scheduler at ${readyUrl} is not ready`);
    }
    if (!roles.includes('worker') || !roles.includes('scheduler') || body.runtime?.canSchedule !== true) {
      throw new Error(`Scheduler at ${readyUrl} does not report worker,scheduler runtime`);
    }
    schedulers.push({ readyUrl, queues: body.queues, runtime: body.runtime });
  }
  return { schedulerCount: schedulers.length, schedulers };
}

async function checkRedis() {
  if (!(await tcpProbeUrl(options.redisUrl))) {
    throw new BlockedCheck(`Redis TCP endpoint is not reachable at ${options.redisUrl}`, {
      redisUrl: options.redisUrl,
    });
  }

  const Redis = optionalApiPackage('ioredis');
  const redis = new Redis(options.redisUrl, {
    lazyConnect: true,
    connectTimeout: 1_500,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
  });
  redis.on('error', () => undefined);
  try {
    await redis.connect();
    const pong = await redis.ping();
    if (pong !== 'PONG') {
      throw new Error(`Unexpected Redis ping response: ${pong}`);
    }
    const info = await redis.info('server');
    return {
      redisUrl: options.redisUrl,
      redisVersion: /redis_version:([^\r\n]+)/.exec(info)?.[1] || 'unknown',
    };
  } finally {
    redis.disconnect();
  }
}

async function connectPrisma() {
  if (!(await tcpProbeUrl(options.databaseUrl))) {
    throw new BlockedCheck(`Postgres TCP endpoint is not reachable at ${maskDatabaseUrl(options.databaseUrl)}`, {
      databaseUrl: maskDatabaseUrl(options.databaseUrl),
    });
  }

  const { PrismaClient } = optionalApiPackage('@prisma/client');
  const prisma = new PrismaClient({
    datasources: { db: { url: options.databaseUrl } },
    log: [],
  });
  await prisma.$queryRaw`SELECT 1`;
  return prisma;
}

async function checkPostgresAndMigrations() {
  const prisma = await connectPrisma();
  try {
    const delegates = [
      'distributedLease',
      'operationalOutboxEvent',
      'paymentWebhookReceipt',
      'paymentTransaction',
      'paymentReconciliationReport',
    ];
    const missingDelegates = delegates.filter((delegate) => !prisma[delegate]);
    if (missingDelegates.length > 0) {
      throw new Error(`Generated Prisma client is missing delegates: ${missingDelegates.join(', ')}`);
    }

    const migrations = await prisma.$queryRawUnsafe(
      'SELECT migration_name, finished_at FROM "_prisma_migrations" WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 10',
    );
    if (!Array.isArray(migrations) || migrations.length === 0) {
      throw new Error('No applied Prisma migrations were found.');
    }

    return {
      databaseUrl: maskDatabaseUrl(options.databaseUrl),
      delegates,
      appliedMigrationCountSample: migrations.length,
      latestMigration: migrations[0]?.migration_name,
    };
  } finally {
    await prisma.$disconnect().catch(() => undefined);
  }
}

async function checkDistributedLease() {
  const prisma = await connectPrisma();
  const resource = `${runId}:lease`;
  const now = new Date();
  const future = new Date(now.getTime() + 30_000);
  const past = new Date(now.getTime() - 1_000);
  try {
    await prisma.distributedLease.create({
      data: {
        resource,
        ownerId: `${runId}:owner-a`,
        leaseUntil: future,
        metadata: { runId, phase: 'initial' },
      },
    });
    const denied = await prisma.distributedLease.updateMany({
      where: {
        resource,
        OR: [{ ownerId: `${runId}:owner-b` }, { leaseUntil: { lte: now } }],
      },
      data: {
        ownerId: `${runId}:owner-b`,
        leaseUntil: future,
        metadata: { runId, phase: 'denied' },
      },
    });
    await prisma.distributedLease.update({
      where: { resource },
      data: { leaseUntil: past },
    });
    const recovered = await prisma.distributedLease.updateMany({
      where: {
        resource,
        OR: [{ ownerId: `${runId}:owner-b` }, { leaseUntil: { lte: new Date() } }],
      },
      data: {
        ownerId: `${runId}:owner-b`,
        leaseUntil: future,
        metadata: { runId, phase: 'recovered' },
      },
    });

    if (denied.count !== 0 || recovered.count !== 1) {
      throw new Error('Distributed lease contention/expiry semantics failed');
    }

    return {
      resource,
      deniedActiveContender: denied.count === 0,
      recoveredExpiredLease: recovered.count === 1,
    };
  } finally {
    await prisma.distributedLease.deleteMany({ where: { resource } }).catch(() => undefined);
    await prisma.$disconnect().catch(() => undefined);
  }
}

async function main() {
  const results = [];
  await check(results, 'compose-config', 'Disposable staging Compose config', checkComposeConfig);
  await check(results, 'redis-connectivity', 'Redis connectivity', checkRedis);
  await check(results, 'postgres-migrations', 'Postgres connectivity and Prisma migrations', checkPostgresAndMigrations);
  await check(results, 'api-readiness', 'API readiness and producer-only roles', checkApiReadiness);
  await check(results, 'worker-readiness', 'Worker readiness and worker-only roles', checkWorkerReadiness);
  await check(results, 'scheduler-readiness', 'Scheduler readiness and scheduler role', checkSchedulerReadiness);
  await check(results, 'distributed-lease', 'DB-backed distributed lease acquisition', checkDistributedLease);

  const counts = results.reduce((acc, result) => {
    acc[result.status] = (acc[result.status] || 0) + 1;
    return acc;
  }, {});
  const certified = !results.some((result) => result.status !== 'passed');
  const report = {
    runId,
    checkedAt: new Date().toISOString(),
    options: {
      platform: options.platform,
      composeFile: options.composeFile,
      databaseUrl: maskDatabaseUrl(options.databaseUrl),
      redisUrl: options.redisUrl,
      apiUrls: options.apiUrls,
      workerReadyUrls: options.workerReadyUrls,
      schedulerReadyUrls: options.schedulerReadyUrls,
    },
    summary: { certified, counts },
    results,
  };

  console.log('\nLifeNest staging runtime certification');
  console.log(`Run id: ${runId}`);
  console.log(`Certified: ${certified ? 'yes' : 'no'}`);
  console.log(
    `Results: ${Object.entries(counts)
      .map(([key, value]) => `${key}=${value}`)
      .join(', ')}`,
  );
  for (const result of results) {
    console.log(`\n[${result.status.toUpperCase()}] ${result.title} (${result.durationMs}ms)`);
    if (result.error) {
      console.log(`  ${result.error}`);
    }
    if (result.details && Object.keys(result.details).length > 0) {
      console.log(`  ${JSON.stringify(result.details, null, 2).replace(/\n/g, '\n  ')}`);
    }
  }

  if (options.json) {
    const outputPath = resolve(root, options.json);
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`\nWrote JSON report: ${outputPath}`);
  }

  process.exit(certified ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
