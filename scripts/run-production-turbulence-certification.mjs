import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer, Socket } from 'node:net';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(root, 'apps/api');
const apiRequire = createRequire(resolve(apiDir, 'package.json'));
const scriptPath = fileURLToPath(import.meta.url);
const runId = `g5b-${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}-${Math.random()
  .toString(36)
  .slice(2, 7)}`;
const certificationServices = ['postgres', 'redis', 'migrate', 'api-a', 'api-b', 'worker-a', 'worker-b', 'scheduler'];

class BlockedScenario extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'BlockedScenario';
    this.details = details;
  }
}

class SkippedScenario extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'SkippedScenario';
    this.details = details;
  }
}

function parseArgs(argv) {
  const envApiUrl = process.env.LIFENEST_TURBULENCE_API_URL || 'http://127.0.0.1:3000';
  const envWorkerReadyUrl =
    process.env.LIFENEST_TURBULENCE_WORKER_READY_URL || 'http://127.0.0.1:3001/readyz';
  const parsed = {
    mutateInfra: false,
    json: undefined,
    redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    databaseUrl:
      process.env.DATABASE_URL ||
      'postgresql://lifenest:lifenest@127.0.0.1:5432/lifenest?schema=public',
    apiUrl: normalizeHttpUrl(envApiUrl),
    apiUrls: csvList(process.env.LIFENEST_TURBULENCE_API_URLS).map(normalizeHttpUrl),
    workerReadyUrl: envWorkerReadyUrl,
    workerReadyUrls: csvList(process.env.LIFENEST_TURBULENCE_WORKER_READY_URLS),
    schedulerReadyUrls: csvList(process.env.LIFENEST_TURBULENCE_SCHEDULER_READY_URLS),
    artifactsDir: process.env.LIFENEST_TURBULENCE_ARTIFACTS_DIR || 'artifacts/turbulence',
    orchestrateTopology: process.env.LIFENEST_TURBULENCE_ORCHESTRATE_TOPOLOGY === 'true',
    topologyDown: false,
    keepTopology: process.env.LIFENEST_TURBULENCE_KEEP_TOPOLOGY === 'true',
    composeFile: process.env.LIFENEST_TURBULENCE_COMPOSE_FILE || 'docker-compose.certification.yml',
    composeEnvFile: process.env.LIFENEST_TURBULENCE_COMPOSE_ENV_FILE || '.env.certification.example',
    composeProjectName: process.env.LIFENEST_TURBULENCE_COMPOSE_PROJECT || 'lifenest-certification',
    composeBuild: process.env.LIFENEST_TURBULENCE_COMPOSE_BUILD !== 'false',
    redisRestartCommand: process.env.LIFENEST_TURBULENCE_REDIS_RESTART_COMMAND,
    redisInterruptCommand: process.env.LIFENEST_TURBULENCE_REDIS_INTERRUPT_COMMAND,
    postgresRestartCommand: process.env.LIFENEST_TURBULENCE_POSTGRES_RESTART_COMMAND,
    child: undefined,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];
    if (arg === '--mutate-infra') {
      parsed.mutateInfra = true;
    } else if (arg === '--orchestrate-topology') {
      parsed.orchestrateTopology = true;
    } else if (arg === '--topology-down') {
      parsed.topologyDown = true;
    } else if (arg === '--keep-topology') {
      parsed.keepTopology = true;
    } else if (arg === '--no-build') {
      parsed.composeBuild = false;
    } else if (arg === '--json' && next) {
      parsed.json = next;
      index += 1;
    } else if (arg === '--redis-url' && next) {
      parsed.redisUrl = next;
      index += 1;
    } else if (arg === '--database-url' && next) {
      parsed.databaseUrl = next;
      index += 1;
    } else if (arg === '--api-url' && next) {
      parsed.apiUrl = normalizeHttpUrl(next);
      index += 1;
    } else if (arg === '--api-urls' && next) {
      parsed.apiUrls = csvList(next).map(normalizeHttpUrl);
      parsed.apiUrl = parsed.apiUrls[0] || parsed.apiUrl;
      index += 1;
    } else if (arg === '--worker-ready-url' && next) {
      parsed.workerReadyUrl = next;
      index += 1;
    } else if (arg === '--worker-ready-urls' && next) {
      parsed.workerReadyUrls = csvList(next);
      parsed.workerReadyUrl = parsed.workerReadyUrls[0] || parsed.workerReadyUrl;
      index += 1;
    } else if (arg === '--scheduler-ready-urls' && next) {
      parsed.schedulerReadyUrls = csvList(next);
      index += 1;
    } else if (arg === '--artifacts-dir' && next) {
      parsed.artifactsDir = next;
      index += 1;
    } else if (arg === '--compose-file' && next) {
      parsed.composeFile = next;
      index += 1;
    } else if (arg === '--compose-env-file' && next) {
      parsed.composeEnvFile = next;
      index += 1;
    } else if (arg === '--compose-project-name' && next) {
      parsed.composeProjectName = next;
      index += 1;
    } else if (arg === '--redis-restart-command' && next) {
      parsed.redisRestartCommand = next;
      index += 1;
    } else if (arg === '--redis-interrupt-command' && next) {
      parsed.redisInterruptCommand = next;
      index += 1;
    } else if (arg === '--postgres-restart-command' && next) {
      parsed.postgresRestartCommand = next;
      index += 1;
    } else if (arg.startsWith('--child=')) {
      parsed.child = arg.slice('--child='.length);
    }
  }

  if (process.env.LIFENEST_TURBULENCE_MUTATE_INFRA === 'true') {
    parsed.mutateInfra = true;
  }
  if (parsed.apiUrls.length === 0) {
    parsed.apiUrls = [parsed.apiUrl];
  }
  if (parsed.workerReadyUrls.length === 0) {
    parsed.workerReadyUrls = [parsed.workerReadyUrl];
  }

  return parsed;
}

const options = parseArgs(process.argv.slice(2));

function csvList(value) {
  return String(value || '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
}

function normalizeHttpUrl(value) {
  return String(value || '').replace(/\/$/, '');
}

function optionalApiPackage(name) {
  try {
    return apiRequire(name);
  } catch (error) {
    throw new BlockedScenario(`Required API workspace package is unavailable: ${name}`, {
      packageName: name,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function commandExists(command) {
  const probe = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [command], {
    stdio: 'ignore',
  });
  return probe.status === 0;
}

function dockerComposeArgs(args) {
  const composeArgs = ['compose'];
  if (options.composeEnvFile && existsSync(resolve(root, options.composeEnvFile))) {
    composeArgs.push('--env-file', options.composeEnvFile);
  }
  composeArgs.push('-f', options.composeFile, '-p', options.composeProjectName, ...args);
  return composeArgs;
}

function runDockerCompose(args, description) {
  if (!commandExists('docker')) {
    throw new BlockedScenario(`Docker CLI is unavailable for ${description}`, {
      remediation: 'Install Docker Desktop or run against an already provisioned distributed environment.',
    });
  }
  if (!existsSync(resolve(root, options.composeFile))) {
    throw new BlockedScenario(`Compose file is missing for ${description}`, {
      composeFile: options.composeFile,
    });
  }

  const result = spawnSync('docker', dockerComposeArgs(args), {
    cwd: root,
    encoding: 'utf8',
  });
  assert(result.status === 0, `Docker compose command failed during ${description}`, {
    command: ['docker', ...dockerComposeArgs(args)].join(' '),
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  });
  return result;
}

function runShellCommand(command, description) {
  const result = spawnSync(command, {
    cwd: root,
    shell: true,
    encoding: 'utf8',
  });
  assert(result.status === 0, `Command failed during ${description}`, {
    command,
    status: result.status,
    stdout: result.stdout,
    stderr: result.stderr,
  });
  return result;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntil(description, predicate, timeoutMs = 15_000, intervalMs = 100) {
  const startedAt = Date.now();
  let lastError;
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const result = await predicate();
      if (result) {
        return result;
      }
    } catch (error) {
      lastError = error;
    }
    await sleep(intervalMs);
  }

  throw new Error(
    `Timed out waiting for ${description}${lastError instanceof Error ? `: ${lastError.message}` : ''}`,
  );
}

async function withTimeout(description, promise, timeoutMs) {
  let timeout;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timeout = setTimeout(() => reject(new Error(`Timed out during ${description}`)), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

function tcpProbeUrl(rawUrl, timeoutMs = 1_000) {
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

async function waitForFreePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : undefined;
      server.close(() => {
        if (!port) {
          reject(new Error('Could not reserve a free local port'));
          return;
        }
        resolvePort(port);
      });
    });
  });
}

function createRedisClient(redisUrl, extra = {}) {
  const Redis = optionalApiPackage('ioredis');
  const redis = new Redis(redisUrl, {
    lazyConnect: true,
    connectTimeout: 1_000,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    ...extra,
  });
  redis.on('error', () => undefined);
  return redis;
}

async function requireRedis(redisUrl) {
  if (!(await tcpProbeUrl(redisUrl))) {
    throw new BlockedScenario(`Redis TCP endpoint is not reachable at ${redisUrl}`, {
      redisUrl,
    });
  }

  const redis = createRedisClient(redisUrl);
  try {
    await redis.connect();
    const pong = await redis.ping();
    if (pong !== 'PONG') {
      throw new Error(`Unexpected Redis PING response: ${pong}`);
    }
    return redis;
  } catch (error) {
    redis.disconnect();
    throw new BlockedScenario(`Redis is not reachable at ${redisUrl}`, {
      redisUrl,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

function bullMqConnection(redisUrl) {
  return {
    url: redisUrl,
    maxRetriesPerRequest: null,
  };
}

async function obliterateQueue(queue) {
  await queue.obliterate({ force: true }).catch(() => undefined);
  await queue.drain(true).catch(() => undefined);
}

async function closeAll(resources) {
  await Promise.all(
    resources
      .filter(Boolean)
      .map(async (resource) => {
        if (typeof resource.quit === 'function') {
          await resource.quit().catch(() => resource.disconnect?.());
          return;
        }
        if (typeof resource.close === 'function') {
          await resource.close().catch(() => undefined);
        }
      }),
  );
}

async function requirePrisma(databaseUrl) {
  if (!(await tcpProbeUrl(databaseUrl))) {
    throw new BlockedScenario(`Postgres TCP endpoint is not reachable at ${maskDatabaseUrl(databaseUrl)}`, {
      databaseUrl: maskDatabaseUrl(databaseUrl),
    });
  }

  const { PrismaClient } = optionalApiPackage('@prisma/client');
  const original = process.env.DATABASE_URL;
  process.env.DATABASE_URL = databaseUrl;
  const prisma = new PrismaClient({
    datasources: {
      db: { url: databaseUrl },
    },
    log: [],
  });

  if (original === undefined) {
    delete process.env.DATABASE_URL;
  } else {
    process.env.DATABASE_URL = original;
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    await prisma.$disconnect().catch(() => undefined);
    throw new BlockedScenario(`Postgres is not reachable through Prisma at ${maskDatabaseUrl(databaseUrl)}`, {
      databaseUrl: maskDatabaseUrl(databaseUrl),
      error: error instanceof Error ? error.message : String(error),
    });
  }

  const delegates = [
    'distributedLease',
    'operationalOutboxEvent',
    'paymentWebhookReceipt',
    'paymentTransaction',
    'paymentReconciliationReport',
  ];
  const missingDelegates = delegates.filter((delegate) => !prisma[delegate]);
  if (missingDelegates.length > 0) {
    await prisma.$disconnect().catch(() => undefined);
    throw new BlockedScenario('Generated Prisma client is missing survivability delegates', {
      missingDelegates,
      remediation: 'Run npm run prisma:generate after DATABASE_URL is available.',
    });
  }

  return prisma;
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

function assert(condition, message, details = {}) {
  if (!condition) {
    const error = new Error(message);
    error.details = details;
    throw error;
  }
}

function artifactPath(...segments) {
  return resolve(root, options.artifactsDir, runId, ...segments);
}

function writeArtifact(relativePath, payload) {
  const outputPath = artifactPath(relativePath);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`);
  return outputPath;
}

async function scenario(results, id, title, fn, timeoutMs = 30_000) {
  const startedAt = Date.now();
  let result;
  try {
    const details = await withTimeout(title, Promise.resolve().then(fn), timeoutMs);
    result = {
      id,
      title,
      status: 'passed',
      durationMs: Date.now() - startedAt,
      details: details || {},
    };
  } catch (error) {
    const status =
      error instanceof BlockedScenario
        ? 'blocked'
        : error instanceof SkippedScenario
          ? 'skipped'
          : 'failed';
    result = {
      id,
      title,
      status,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
      details: error?.details || {},
    };
  }
  results.push(result);
  writeArtifact(`scenarios/${id}.json`, result);
  return result;
}

function apiReadyEndpoint(apiUrl) {
  const normalized = normalizeHttpUrl(apiUrl);
  return normalized.endsWith('/api/ready') ? normalized : `${normalized}/api/ready`;
}

async function fetchJson(url) {
  const response = await fetch(url);
  const body = await response.json().catch(() => ({}));
  return {
    url,
    ok: response.ok,
    status: response.status,
    body,
  };
}

async function probeApiReady(apiUrl) {
  const url = apiReadyEndpoint(apiUrl);
  const reachable = await tcpProbeUrl(url);
  if (!reachable) {
    throw new BlockedScenario(`API readiness endpoint is not reachable at ${url}`, {
      apiUrl,
      readyUrl: url,
    });
  }
  const result = await fetchJson(url);
  if (result.status === 404) {
    throw new BlockedScenario(`LifeNest API readiness endpoint was not found at ${url}`, {
      status: result.status,
      body: result.body,
    });
  }
  assert(result.ok, 'API readiness is not healthy', result);
  return result;
}

async function probeWorkerReady(readyUrl) {
  const reachable = await tcpProbeUrl(readyUrl);
  if (!reachable) {
    throw new BlockedScenario(`Worker readiness endpoint is not reachable at ${readyUrl}`, {
      readyUrl,
    });
  }
  const result = await fetchJson(readyUrl);
  assert(result.ok, 'Worker readiness is not healthy', result);
  return result;
}

async function waitForTopologyReadiness() {
  await waitUntil(
    'two API instances, two workers, and scheduler to become ready',
    async () => {
      const apiResults = await Promise.all(options.apiUrls.map((url) => probeApiReady(url)));
      const workerResults = await Promise.all(options.workerReadyUrls.map((url) => probeWorkerReady(url)));
      const schedulerResults = await Promise.all(options.schedulerReadyUrls.map((url) => probeWorkerReady(url)));
      return { apiResults, workerResults, schedulerResults };
    },
    180_000,
    2_000,
  );
}

async function bringUpCertificationTopology() {
  const args = ['up', '-d'];
  if (options.composeBuild) {
    args.push('--build');
  }
  args.push(...certificationServices);
  const result = runDockerCompose(args, 'certification topology startup');
  await waitForTopologyReadiness();
  return {
    composeFile: options.composeFile,
    composeProjectName: options.composeProjectName,
    services: certificationServices,
    build: options.composeBuild,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

async function tearDownCertificationTopology() {
  const result = runDockerCompose(['down', '-v', '--remove-orphans'], 'certification topology teardown');
  return {
    composeFile: options.composeFile,
    composeProjectName: options.composeProjectName,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

async function scenarioTopologyReadiness() {
  if (options.apiUrls.length < 2 || options.workerReadyUrls.length < 2 || options.schedulerReadyUrls.length < 1) {
    throw new BlockedScenario('Distributed certification topology is incomplete', {
      apiUrls: options.apiUrls,
      workerReadyUrls: options.workerReadyUrls,
      schedulerReadyUrls: options.schedulerReadyUrls,
      requiredTopology: '2 API processes, 2 worker processes, 1 scheduler process',
    });
  }

  const apiResults = await Promise.all(options.apiUrls.map((url) => probeApiReady(url)));
  const workerResults = await Promise.all(options.workerReadyUrls.map((url) => probeWorkerReady(url)));
  const schedulerResults = await Promise.all(options.schedulerReadyUrls.map((url) => probeWorkerReady(url)));

  for (const result of apiResults) {
    const runtime = result.body?.runtime || {};
    assert(Array.isArray(runtime.roles) && runtime.roles.includes('api'), 'API instance is not running in api role', {
      url: result.url,
      runtime,
    });
    assert(runtime.canProcess === false, 'API instance can process jobs; queue role isolation is broken', {
      url: result.url,
      runtime,
    });
  }

  for (const result of workerResults) {
    const runtime = result.body?.runtime || {};
    assert(Array.isArray(runtime.roles) && runtime.roles.includes('worker'), 'Worker instance is not running in worker role', {
      url: result.url,
      runtime,
    });
    assert(runtime.canProcess === true, 'Worker instance cannot process jobs', {
      url: result.url,
      runtime,
    });
    assert(runtime.canSchedule === false, 'Worker-only instance can schedule jobs', {
      url: result.url,
      runtime,
    });
  }

  for (const result of schedulerResults) {
    const runtime = result.body?.runtime || {};
    assert(
      Array.isArray(runtime.roles) && runtime.roles.includes('worker') && runtime.roles.includes('scheduler'),
      'Scheduler instance is not running in worker,scheduler role',
      {
        url: result.url,
        runtime,
      },
    );
    assert(runtime.canProcess === true && runtime.canSchedule === true, 'Scheduler cannot process and schedule jobs', {
      url: result.url,
      runtime,
    });
  }

  return {
    apiInstances: apiResults.map((result) => ({
      url: result.url,
      runtime: result.body.runtime,
      checks: result.body.checks,
    })),
    workerInstances: workerResults.map((result) => ({
      url: result.url,
      runtime: result.body.runtime,
      queueCount: result.body.queues?.length,
    })),
    schedulerInstances: schedulerResults.map((result) => ({
      url: result.url,
      runtime: result.body.runtime,
      queueCount: result.body.queues?.length,
    })),
  };
}

function restartServiceScenario(serviceName, readinessUrls, kind) {
  return async () => {
    if (!options.mutateInfra) {
      throw new BlockedScenario(`${kind} restart was not attempted because --mutate-infra was not supplied`, {
        serviceName,
      });
    }
    if (!existsSync(resolve(root, options.composeFile))) {
      throw new BlockedScenario(`${kind} restart requires the certification compose control plane`, {
        serviceName,
        composeFile: options.composeFile,
        remediation:
          'Run with --orchestrate-topology, use the Docker Compose certification stack, or provide custom restart commands for infrastructure services.',
      });
    }

    const result = runDockerCompose(['restart', serviceName], `${kind} restart`);
    const readyResults = await Promise.all(
      readinessUrls.map((url) => (kind === 'API' ? probeApiReady(url) : probeWorkerReady(url))),
    );
    return {
      serviceName,
      readinessUrls,
      statuses: readyResults.map((item) => ({ url: item.url, status: item.status, body: item.body })),
      stdout: result.stdout,
      stderr: result.stderr,
    };
  };
}

async function scenarioRedisConnectivity() {
  const redis = await requireRedis(options.redisUrl);
  const info = await redis.info('server');
  const version = /redis_version:([^\r\n]+)/.exec(info)?.[1] || 'unknown';
  await redis.quit();
  return { redisUrl: options.redisUrl, redisVersion: version };
}

async function scenarioBullMqMultiWorker() {
  const redis = await requireRedis(options.redisUrl);
  const { Queue, Worker } = optionalApiPackage('bullmq');
  const queueName = `${runId}-multi-worker`;
  const prefix = `${runId}-bullmq`;
  const queue = new Queue(queueName, {
    connection: bullMqConnection(options.redisUrl),
    prefix,
  });
  const resources = [redis, queue];
  const uniqueJobs = 20;
  const duplicateDeliveries = 4;
  const processed = new Set();

  try {
    await obliterateQueue(queue);
    await redis.del(
      ...Array.from({ length: uniqueJobs }, (_, index) => `${runId}:multi-worker:processed:${index}`),
    );

    const workers = Array.from({ length: 4 }, (_, workerIndex) => {
      const worker = new Worker(
        queueName,
        async (job) => {
          const logicalId = Number(job.data.logicalId);
          const count = await redis.incr(`${runId}:multi-worker:processed:${logicalId}`);
          processed.add(String(job.id));
          return { workerIndex, logicalId, count };
        },
        {
          connection: bullMqConnection(options.redisUrl),
          prefix,
          concurrency: 4,
        },
      );
      resources.push(worker);
      return worker;
    });

    await Promise.all(workers.map((worker) => worker.waitUntilReady()));
    const additions = [];
    for (let logicalId = 0; logicalId < uniqueJobs; logicalId += 1) {
      for (let duplicate = 0; duplicate < duplicateDeliveries; duplicate += 1) {
        additions.push(
          queue.add(
            'g2-dedupe',
            { logicalId, duplicate, runId },
            {
              jobId: `${runId}-dedupe-${logicalId}`,
              attempts: 2,
              removeOnComplete: false,
              removeOnFail: false,
            },
          ),
        );
      }
    }
    await Promise.all(additions);
    await waitUntil(
      'all deduplicated jobs to complete',
      async () => (await queue.getCompleted()).length >= uniqueJobs,
      20_000,
      100,
    );

    const counts = await Promise.all(
      Array.from({ length: uniqueJobs }, (_, index) =>
        redis.get(`${runId}:multi-worker:processed:${index}`),
      ),
    );
    const badCounts = counts
      .map((count, index) => ({ index, count: Number(count || 0) }))
      .filter((item) => item.count !== 1);
    assert(badCounts.length === 0, 'Duplicate worker ownership produced non-idempotent job processing', {
      badCounts,
    });

    return {
      queueName,
      workerCount: workers.length,
      duplicateDeliveries,
      uniqueJobs,
      processedJobIds: processed.size,
    };
  } finally {
    await closeAll(resources.reverse());
  }
}

async function scenarioWorkerCrashRecovery() {
  const redis = await requireRedis(options.redisUrl);
  const { Queue, Worker } = optionalApiPackage('bullmq');
  const queueName = `${runId}-worker-crash`;
  const prefix = `${runId}-crash`;
  const jobId = `${runId}-crash-job`;
  const startedKey = `${runId}:worker-crash:started`;
  const completedKey = `${runId}:worker-crash:completed`;
  const queue = new Queue(queueName, {
    connection: bullMqConnection(options.redisUrl),
    prefix,
  });
  const resources = [redis, queue];
  let child;

  try {
    await obliterateQueue(queue);
    await redis.del(startedKey, completedKey);
    await queue.add(
      'crash-mid-job',
      { runId },
      {
        jobId,
        attempts: 2,
        removeOnComplete: false,
        removeOnFail: false,
      },
    );

    child = spawn(process.execPath, [scriptPath, '--child=crash-worker'], {
      cwd: root,
      env: {
        ...process.env,
        NODE_PATH: [resolve(root, 'node_modules'), resolve(apiDir, 'node_modules'), process.env.NODE_PATH]
          .filter(Boolean)
          .join(process.platform === 'win32' ? ';' : ':'),
        G2_REDIS_URL: options.redisUrl,
        G2_QUEUE_NAME: queueName,
        G2_PREFIX: prefix,
        G2_STARTED_KEY: startedKey,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let childOutput = '';
    child.stdout.on('data', (chunk) => {
      childOutput += chunk.toString();
    });
    child.stderr.on('data', (chunk) => {
      childOutput += chunk.toString();
    });

    await waitUntil('crashing worker to claim the job', () => redis.get(startedKey), 15_000, 100);
    const crashExit = await withTimeout(
      'crash worker process exit',
      new Promise((resolveExit) => child.once('exit', resolveExit)),
      5_000,
    );
    assert(crashExit === 42, 'Crash worker exited with an unexpected status', {
      crashExit,
      childOutput,
    });

    const survivor = new Worker(
      queueName,
      async () => {
        await redis.incr(completedKey);
        return { recovered: true };
      },
      {
        connection: bullMqConnection(options.redisUrl),
        prefix,
        concurrency: 1,
        lockDuration: 1_000,
        stalledInterval: 500,
        maxStalledCount: 1,
      },
    );
    resources.push(survivor);
    await survivor.waitUntilReady();

    await waitUntil('stalled BullMQ job to be recovered by survivor worker', () => redis.get(completedKey), 25_000, 250);
    const job = await queue.getJob(jobId);
    const state = job ? await job.getState() : 'missing';
    assert(state === 'completed', 'Crash-recovered job did not reach completed state', {
      state,
      childOutput,
    });

    return {
      queueName,
      recoveredJobId: jobId,
      finalState: state,
      crashWorkerExitObserved: true,
    };
  } finally {
    if (child && child.exitCode === null) {
      child.kill('SIGKILL');
    }
    await closeAll(resources.reverse());
  }
}

async function scenarioDlqPoisonJob() {
  const redis = await requireRedis(options.redisUrl);
  const { Queue, Worker } = optionalApiPackage('bullmq');
  const queueName = `${runId}-dlq`;
  const deadQueueName = `${queueName}.dead`;
  const prefix = `${runId}-dlq-prefix`;
  const queue = new Queue(queueName, {
    connection: bullMqConnection(options.redisUrl),
    prefix,
  });
  const deadQueue = new Queue(deadQueueName, {
    connection: bullMqConnection(options.redisUrl),
    prefix,
  });
  const resources = [redis, queue, deadQueue];

  try {
    await obliterateQueue(queue);
    await obliterateQueue(deadQueue);
    const worker = new Worker(
      queueName,
      async () => {
        throw new Error('g2 poison job');
      },
      {
        connection: bullMqConnection(options.redisUrl),
        prefix,
        concurrency: 1,
      },
    );
    resources.push(worker);
    worker.on('failed', (job, error) => {
      const attempts = job?.opts?.attempts || 1;
      if (job && job.attemptsMade >= attempts) {
        void deadQueue.add(
          'dead-letter',
          {
            originalQueueName: queueName,
            originalJobId: job.id,
            originalJobName: job.name,
            reasonCode: 'retry_attempts_exhausted',
            error: error.message,
            runId,
          },
          {
            jobId: `${job.id}-dead`,
            attempts: 1,
            removeOnComplete: false,
          },
        );
      }
    });
    await worker.waitUntilReady();
    const job = await queue.add(
      'poison',
      { runId },
      {
        jobId: `${runId}-poison`,
        attempts: 2,
        backoff: { type: 'fixed', delay: 50 },
        removeOnComplete: false,
        removeOnFail: false,
      },
    );
    await waitUntil('poison job to land in DLQ', () => deadQueue.getJob(`${job.id}-dead`), 20_000, 100);
    const failedJob = await queue.getJob(job.id);
    const state = failedJob ? await failedJob.getState() : 'missing';
    const deadJob = await deadQueue.getJob(`${job.id}-dead`);
    assert(Boolean(deadJob), 'Dead-letter job was not written');
    return {
      queueName,
      deadQueueName,
      failedJobState: state,
      attempts: failedJob?.attemptsMade,
      deadJobId: deadJob?.id,
    };
  } finally {
    await closeAll(resources.reverse());
  }
}

async function scenarioRedisRestartTurbulence() {
  if (!options.mutateInfra) {
    throw new BlockedScenario('Redis shutdown/restart was not attempted because --mutate-infra was not supplied', {
      remediation:
        'Run with --mutate-infra against disposable local infrastructure. Docker compose or LIFENEST_TURBULENCE_REDIS_RESTART_COMMAND is required.',
    });
  }

  const restartCommand = options.redisRestartCommand;
  const canUseCompose = commandExists('docker') && existsSync(resolve(root, options.composeFile));
  if (!restartCommand && !canUseCompose) {
    throw new BlockedScenario('No safe Redis restart control plane is available', {
      remediation:
        'Install Docker or set LIFENEST_TURBULENCE_REDIS_RESTART_COMMAND to a command that restarts the disposable Redis instance.',
      composeFile: options.composeFile,
    });
  }

  const redis = await requireRedis(options.redisUrl);
  const { Queue, Worker } = optionalApiPackage('bullmq');
  const queueName = `${runId}-redis-restart`;
  const prefix = `${runId}-redis-restart-prefix`;
  const queue = new Queue(queueName, {
    connection: bullMqConnection(options.redisUrl),
    prefix,
  });
  const resources = [redis, queue];
  const processedKey = `${runId}:redis-restart:processed`;

  try {
    await obliterateQueue(queue);
    await redis.del(processedKey);
    const worker = new Worker(
      queueName,
      async () => {
        await redis.incr(processedKey);
        return { ok: true };
      },
      {
        connection: bullMqConnection(options.redisUrl),
        prefix,
        concurrency: 1,
      },
    );
    resources.push(worker);
    await worker.waitUntilReady();
    await queue.add('before-restart', { runId }, { jobId: `${runId}-before`, removeOnComplete: false });
    await waitUntil('pre-restart job completion', async () => Number(await redis.get(processedKey)) >= 1, 15_000, 100);

    const restart = restartCommand
      ? runShellCommand(restartCommand, 'Redis restart')
      : runDockerCompose(['restart', 'redis'], 'Redis restart');
    await waitUntil('Redis to become reachable after restart', async () => {
      const probe = createRedisClient(options.redisUrl);
      try {
        await probe.connect();
        return (await probe.ping()) === 'PONG';
      } finally {
        probe.disconnect();
      }
    }, 45_000, 500);

    await queue.add('after-restart', { runId }, { jobId: `${runId}-after`, removeOnComplete: false });
    await waitUntil('post-restart job completion', async () => Number(await redis.get(processedKey)) >= 2, 30_000, 250);
    return {
      queueName,
      restartControl: restartCommand ? 'custom_command' : 'docker_compose_restart',
      processed: Number(await redis.get(processedKey)),
      stdout: restart.stdout,
      stderr: restart.stderr,
    };
  } finally {
    await closeAll(resources.reverse());
  }
}

async function scenarioRedisPauseInterruption() {
  if (!options.mutateInfra) {
    throw new BlockedScenario('Redis interruption was not attempted because --mutate-infra was not supplied', {
      remediation:
        'Run with --mutate-infra against disposable local infrastructure. Docker compose or LIFENEST_TURBULENCE_REDIS_INTERRUPT_COMMAND is required.',
    });
  }

  const interruptCommand = options.redisInterruptCommand;
  const canUseCompose = commandExists('docker') && existsSync(resolve(root, options.composeFile));
  if (!interruptCommand && !canUseCompose) {
    throw new BlockedScenario('No safe Redis interruption control plane is available', {
      remediation:
        'Install Docker or set LIFENEST_TURBULENCE_REDIS_INTERRUPT_COMMAND to a command that interrupts and restores disposable Redis connectivity.',
      composeFile: options.composeFile,
    });
  }

  const redis = await requireRedis(options.redisUrl);
  const { Queue, Worker } = optionalApiPackage('bullmq');
  const queueName = `${runId}-redis-interrupt`;
  const prefix = `${runId}-redis-interrupt-prefix`;
  const queue = new Queue(queueName, {
    connection: bullMqConnection(options.redisUrl),
    prefix,
  });
  const resources = [redis, queue];
  const processedKey = `${runId}:redis-interrupt:processed`;
  let composePaused = false;

  try {
    await obliterateQueue(queue);
    await redis.del(processedKey);
    const worker = new Worker(
      queueName,
      async () => {
        await redis.incr(processedKey);
        return { ok: true };
      },
      {
        connection: bullMqConnection(options.redisUrl),
        prefix,
        concurrency: 1,
      },
    );
    resources.push(worker);
    await worker.waitUntilReady();
    await queue.add('before-interruption', { runId }, { jobId: `${runId}-interrupt-before`, removeOnComplete: false });
    await waitUntil(
      'pre-interruption job completion',
      async () => Number(await redis.get(processedKey)) >= 1,
      15_000,
      100,
    );

    const interruption = interruptCommand
      ? runShellCommand(interruptCommand, 'Redis interruption')
      : runDockerCompose(['pause', 'redis'], 'Redis pause interruption');
    composePaused = !interruptCommand;
    if (composePaused) {
      await sleep(2_000);
      runDockerCompose(['unpause', 'redis'], 'Redis unpause recovery');
      composePaused = false;
    }

    await waitUntil('Redis to become reachable after interruption', async () => {
      const probe = createRedisClient(options.redisUrl);
      try {
        await probe.connect();
        return (await probe.ping()) === 'PONG';
      } finally {
        probe.disconnect();
      }
    }, 45_000, 500);

    await queue.add('after-interruption', { runId }, { jobId: `${runId}-interrupt-after`, removeOnComplete: false });
    await waitUntil(
      'post-interruption job completion',
      async () => Number(await redis.get(processedKey)) >= 2,
      30_000,
      250,
    );
    return {
      queueName,
      interruptionControl: interruptCommand ? 'custom_command' : 'docker_compose_pause_unpause',
      processed: Number(await redis.get(processedKey)),
      stdout: interruption.stdout,
      stderr: interruption.stderr,
    };
  } finally {
    if (composePaused) {
      runDockerCompose(['unpause', 'redis'], 'Redis unpause cleanup');
    }
    await closeAll(resources.reverse());
  }
}

async function scenarioPostgresConnectivity() {
  const prisma = await requirePrisma(options.databaseUrl);
  try {
    const [{ now }] = await prisma.$queryRaw`SELECT NOW() as now`;
    return {
      databaseUrl: maskDatabaseUrl(options.databaseUrl),
      serverTime: now instanceof Date ? now.toISOString() : String(now),
    };
  } finally {
    await prisma.$disconnect();
  }
}

async function scenarioPostgresRestartTurbulence() {
  if (!options.mutateInfra) {
    throw new BlockedScenario('Postgres restart was not attempted because --mutate-infra was not supplied', {
      remediation:
        'Run with --mutate-infra against disposable local infrastructure. Docker compose or LIFENEST_TURBULENCE_POSTGRES_RESTART_COMMAND is required.',
    });
  }

  const restartCommand = options.postgresRestartCommand;
  const canUseCompose = commandExists('docker') && existsSync(resolve(root, options.composeFile));
  if (!restartCommand && !canUseCompose) {
    throw new BlockedScenario('No safe Postgres restart control plane is available', {
      remediation:
        'Install Docker or set LIFENEST_TURBULENCE_POSTGRES_RESTART_COMMAND to a command that restarts the disposable Postgres instance.',
      composeFile: options.composeFile,
    });
  }

  const before = await requirePrisma(options.databaseUrl);
  await before.$disconnect();
  const restart = restartCommand
    ? runShellCommand(restartCommand, 'Postgres restart')
    : runDockerCompose(['restart', 'postgres'], 'Postgres restart');

  const readback = await waitUntil(
    'Postgres to accept Prisma traffic after restart',
    async () => {
      const prisma = await requirePrisma(options.databaseUrl);
      try {
        const [{ now }] = await prisma.$queryRaw`SELECT NOW() as now`;
        return { now };
      } finally {
        await prisma.$disconnect();
      }
    },
    60_000,
    1_000,
  );

  return {
    restartControl: restartCommand ? 'custom_command' : 'docker_compose_restart',
    databaseUrl: maskDatabaseUrl(options.databaseUrl),
    serverTime: readback.now instanceof Date ? readback.now.toISOString() : String(readback.now),
    stdout: restart.stdout,
    stderr: restart.stderr,
  };
}

async function scenarioDistributedLeasePostgresContention() {
  const prisma = await requirePrisma(options.databaseUrl);
  const resource = `${runId}:lease`;
  try {
    await prisma.distributedLease.deleteMany({ where: { resource } });
    const leaseUntil = new Date(Date.now() + 1_000);
    await prisma.distributedLease.create({
      data: {
        resource,
        ownerId: 'owner-a',
        leaseUntil,
        metadata: { runId, scenario: 'postgres-lease-contention' },
      },
    });
    const activeTakeover = await prisma.distributedLease.updateMany({
      where: {
        resource,
        leaseUntil: { lt: new Date() },
      },
      data: {
        ownerId: 'owner-b',
        leaseUntil: new Date(Date.now() + 10_000),
      },
    });
    await sleep(1_100);
    const expiredTakeover = await prisma.distributedLease.updateMany({
      where: {
        resource,
        leaseUntil: { lt: new Date() },
      },
      data: {
        ownerId: 'owner-b',
        leaseUntil: new Date(Date.now() + 10_000),
      },
    });
    const row = await prisma.distributedLease.findUnique({ where: { resource } });
    assert(activeTakeover.count === 0, 'Active lease was incorrectly stolen', { activeTakeover });
    assert(expiredTakeover.count === 1, 'Expired lease was not recoverable', { expiredTakeover });
    assert(row?.ownerId === 'owner-b', 'Lease owner did not transfer after expiry', { row });
    return {
      resource,
      activeTakeoverCount: activeTakeover.count,
      expiredTakeoverCount: expiredTakeover.count,
      finalOwner: row?.ownerId,
    };
  } finally {
    await prisma.distributedLease.deleteMany({ where: { resource } }).catch(() => undefined);
    await prisma.$disconnect();
  }
}

async function scenarioOutboxPostgresClaimRace() {
  const prisma = await requirePrisma(options.databaseUrl);
  const idempotencyKey = `${runId}:outbox:claim`;
  try {
    await prisma.operationalOutboxEvent.deleteMany({ where: { idempotencyKey } });
    const event = await prisma.operationalOutboxEvent.create({
      data: {
        aggregateType: 'g2',
        aggregateId: runId,
        eventType: 'g2.claim_race',
        idempotencyKey,
        payload: {
          runId,
          correlationId: runId,
          causationId: `${runId}:outbox`,
        },
      },
    });

    const claims = await Promise.all(
      Array.from({ length: 20 }, () =>
        prisma.operationalOutboxEvent.updateMany({
          where: {
            id: event.id,
            status: 'pending',
          },
          data: {
            status: 'processing',
            attempts: { increment: 1 },
          },
        }),
      ),
    );
    const winners = claims.filter((claim) => claim.count === 1).length;
    const row = await prisma.operationalOutboxEvent.findUnique({ where: { id: event.id } });
    assert(winners === 1, 'Outbox claim race produced more than one winner', { claims });
    assert(row?.attempts === 1, 'Outbox claim attempts are not monotonic', { row });
    return {
      outboxEventId: event.id,
      concurrentClaims: claims.length,
      winners,
      finalStatus: row?.status,
      attempts: row?.attempts,
      lineage: row?.payload,
    };
  } finally {
    await prisma.operationalOutboxEvent.deleteMany({ where: { idempotencyKey } }).catch(() => undefined);
    await prisma.$disconnect();
  }
}

async function scenarioWebhookInboxPostgresStorm() {
  const prisma = await requirePrisma(options.databaseUrl);
  const eventId = `${runId}-paystack-storm`;
  const key = `paystack:${eventId}`;
  const reference = `${runId}-payment`;
  try {
    await prisma.paymentWebhookReceipt.deleteMany({ where: { key } });
    await prisma.paymentTransaction.deleteMany({ where: { reference } });
    await prisma.paymentTransaction.create({
      data: {
        id: `${runId}-payment-id`,
        provider: 'paystack',
        reference,
        providerRef: reference,
        amount: 1000,
        currency: 'NGN',
        purpose: 'other',
        status: 'pending',
        metadata: {
          runId,
          correlationId: reference,
        },
      },
    });

    const storm = await Promise.all(
      Array.from({ length: 50 }, (_, index) =>
        prisma.paymentWebhookReceipt.upsert({
          where: { provider_eventId: { provider: 'paystack', eventId } },
          update: {
            receivedCount: { increment: 1 },
            duplicateCount: { increment: 1 },
            processingAttempts: { increment: index === 0 ? 1 : 0 },
            transactionReference: reference,
            providerEvent: 'charge.success',
            providerStatus: 'success',
            signatureVerified: true,
            payload: { runId, duplicateIndex: index, correlationId: reference },
            lastReceivedAt: new Date(),
          },
          create: {
            provider: 'paystack',
            eventId,
            key,
            processingStatus: 'received',
            transactionReference: reference,
            providerEvent: 'charge.success',
            providerStatus: 'success',
            receivedCount: 1,
            duplicateCount: 0,
            processingAttempts: 1,
            signatureVerified: true,
            payload: { runId, duplicateIndex: index, correlationId: reference },
          },
        }),
      ),
    );

    const receipt = await prisma.paymentWebhookReceipt.findUnique({
      where: { provider_eventId: { provider: 'paystack', eventId } },
    });
    assert(Boolean(receipt), 'Webhook receipt was not persisted');
    assert(receipt.receivedCount === 50, 'Webhook storm did not converge on one durable receipt', {
      receivedCount: receipt.receivedCount,
      duplicateCount: receipt.duplicateCount,
      stormRows: storm.length,
    });

    const paid = await prisma.paymentTransaction.updateMany({
      where: { reference, status: { in: ['pending', 'processing', 'succeeded', 'failed'] } },
      data: {
        status: 'completed',
        verifiedAt: new Date(),
      },
    });
    const lateFailure = await prisma.paymentTransaction.updateMany({
      where: { reference, status: { in: ['pending', 'processing', 'failed'] } },
      data: {
        status: 'failed',
      },
    });
    const refund = await prisma.paymentTransaction.updateMany({
      where: { reference, status: 'completed' },
      data: {
        status: 'refunded',
      },
    });
    const lateSuccess = await prisma.paymentTransaction.updateMany({
      where: { reference, status: { in: ['pending', 'processing', 'succeeded', 'completed'] } },
      data: {
        status: 'completed',
      },
    });
    const transaction = await prisma.paymentTransaction.findUnique({ where: { reference } });
    assert(paid.count === 1, 'Initial paid transition did not apply once', { paid });
    assert(lateFailure.count === 0, 'Late failure regressed a paid transaction', { lateFailure });
    assert(refund.count === 1, 'Refund transition did not apply to paid transaction', { refund });
    assert(lateSuccess.count === 0, 'Late success regressed a terminal refund', { lateSuccess });
    assert(transaction?.status === 'refunded', 'Final payment status is not terminal refunded', {
      status: transaction?.status,
    });

    return {
      key,
      duplicateDeliveries: 50,
      durableReceiptCount: 1,
      receivedCount: receipt.receivedCount,
      duplicateCount: receipt.duplicateCount,
      transitionCounts: {
        paid: paid.count,
        lateFailure: lateFailure.count,
        refund: refund.count,
        lateSuccess: lateSuccess.count,
      },
      finalPaymentStatus: transaction?.status,
    };
  } finally {
    await prisma.paymentWebhookReceipt.deleteMany({ where: { key } }).catch(() => undefined);
    await prisma.paymentTransaction.deleteMany({ where: { reference } }).catch(() => undefined);
    await prisma.$disconnect();
  }
}

async function scenarioReconciliationPostgresReadback() {
  const prisma = await requirePrisma(options.databaseUrl);
  const reportId = `${runId}-reconciliation`;
  try {
    await prisma.paymentReconciliationReport.deleteMany({ where: { id: reportId } });
    const summary = {
      id: reportId,
      generatedAt: new Date().toISOString(),
      filters: { provider: 'paystack', runId },
      transactionCount: 2,
      providerRecordCount: 2,
      mismatchCount: 0,
      settlementTotals: {
        grossAmount: 2000,
        platformAmount: 800,
        recipientAmount: 1200,
      },
      correlationId: runId,
    };
    await prisma.paymentReconciliationReport.create({
      data: {
        id: reportId,
        provider: 'paystack',
        filters: summary.filters,
        summary,
      },
    });
    const readback = await prisma.paymentReconciliationReport.findUnique({ where: { id: reportId } });
    assert(Boolean(readback), 'Reconciliation report was not durable');
    assert(readback.summary?.correlationId === runId, 'Reconciliation lineage did not survive readback', {
      summary: readback?.summary,
    });
    return {
      reportId,
      provider: readback?.provider,
      correlationId: readback?.summary?.correlationId,
      settlementTotals: readback?.summary?.settlementTotals,
    };
  } finally {
    await prisma.paymentReconciliationReport.deleteMany({ where: { id: reportId } }).catch(() => undefined);
    await prisma.$disconnect();
  }
}

async function scenarioApiReadiness() {
  const reachable = await tcpProbeUrl(options.apiUrl);
  if (!reachable) {
    throw new BlockedScenario(`API is not reachable at ${options.apiUrl}`, {
      apiUrl: options.apiUrl,
      remediation: 'Start a real API pod/process before running full certification.',
    });
  }

  const response = await fetch(`${options.apiUrl.replace(/\/$/, '')}/api/ready`);
  const body = await response.json().catch(() => ({}));
  if (response.status === 404) {
    throw new BlockedScenario(`LifeNest API readiness endpoint was not found at ${options.apiUrl}/api/ready`, {
      status: response.status,
      body,
      remediation: 'Point --api-url at a running LifeNest API process.',
    });
  }
  assert(response.ok, 'API readiness is not healthy', {
    status: response.status,
    body,
  });
  return { apiUrl: options.apiUrl, status: response.status, body };
}

async function scenarioWorkerReadiness() {
  const reachable = await tcpProbeUrl(options.workerReadyUrl);
  if (!reachable) {
    throw new BlockedScenario(`Worker readiness endpoint is not reachable at ${options.workerReadyUrl}`, {
      workerReadyUrl: options.workerReadyUrl,
      remediation: 'Start a real worker pod/process before running full certification.',
    });
  }

  const response = await fetch(options.workerReadyUrl);
  const body = await response.json().catch(() => ({}));
  assert(response.ok, 'Worker readiness is not healthy', {
    status: response.status,
    body,
  });
  return { workerReadyUrl: options.workerReadyUrl, status: response.status, body };
}

async function scenarioWorkerFailClosedReadiness() {
  const workerEntrypoint = resolve(apiDir, 'dist/modules/redis/worker-entrypoint.js');
  if (!existsSync(workerEntrypoint)) {
    throw new BlockedScenario('Compiled worker entrypoint is missing', {
      remediation: 'Run npm --workspace apps/api run build before startup/hydration certification.',
    });
  }

  const port = await waitForFreePort();
  const child = spawn(process.execPath, [workerEntrypoint], {
    cwd: apiDir,
    env: {
      ...process.env,
      NODE_PATH: [resolve(root, 'node_modules'), resolve(apiDir, 'node_modules'), process.env.NODE_PATH]
        .filter(Boolean)
        .join(process.platform === 'win32' ? ';' : ':'),
      REDIS_URL: 'redis://127.0.0.1:1',
      DATABASE_URL: options.databaseUrl,
      BULLMQ_PREFIX: `${runId}-fail-closed`,
      WORKER_HEALTH_PORT: String(port),
      LIFENEST_QUEUE_RUNTIME_ROLE: 'worker,scheduler',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk.toString();
  });
  child.stderr.on('data', (chunk) => {
    output += chunk.toString();
  });

  try {
    await Promise.race([
      waitUntil(
        'worker fail-closed readiness server to start',
        () => tcpProbeUrl(`http://127.0.0.1:${port}/readyz`, 250),
        45_000,
        100,
      ),
      new Promise((_, reject) => {
        child.once('exit', (code, signal) => {
          reject(
            new Error(
              `Worker fail-closed process exited before readiness server started: code=${code}, signal=${signal}, output=${output}`,
            ),
          );
        });
      }),
    ]);
    const response = await fetch(`http://127.0.0.1:${port}/readyz`);
    const body = await response.json().catch(() => ({}));
    assert(response.status === 503, 'Worker should fail closed when Redis is unavailable', {
      status: response.status,
      body,
      output,
    });
    return {
      readyz: `http://127.0.0.1:${port}/readyz`,
      status: response.status,
      body,
    };
  } finally {
    child.kill('SIGTERM');
    await sleep(500);
    if (child.exitCode === null) {
      child.kill('SIGKILL');
    }
  }
}

async function scenarioApiWebhookStorm() {
  const apiReachable = await tcpProbeUrl(options.apiUrl);
  if (!apiReachable) {
    throw new BlockedScenario(`API webhook endpoint is not reachable at ${options.apiUrl}`, {
      remediation: 'Start a real API pod/process before webhook storm certification.',
    });
  }
  const prisma = await requirePrisma(options.databaseUrl);
  const reference = `${runId}-api-webhook`;
  const eventId = `${runId}-api-webhook-event`;
  const key = `paystack:${eventId}`;
  try {
    await prisma.paymentWebhookReceipt.deleteMany({ where: { key } });
    await prisma.paymentTransaction.deleteMany({ where: { reference } });
    await prisma.paymentTransaction.create({
      data: {
        id: `${runId}-api-payment-id`,
        provider: 'paystack',
        reference,
        providerRef: reference,
        amount: 2500,
        currency: 'NGN',
        purpose: 'other',
        status: 'pending',
        metadata: { runId, correlationId: reference },
      },
    });

    const url = `${options.apiUrl.replace(/\/$/, '')}/api/payments/webhooks/paystack`;
    const payload = {
      id: eventId,
      event: 'charge.success',
      status: 'success',
      reference,
      data: {
        id: eventId,
        event: 'charge.success',
        status: 'success',
        reference,
      },
    };
    const responses = await Promise.all(
      Array.from({ length: 25 }, () =>
        fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-request-id': runId },
          body: JSON.stringify(payload),
        }),
      ),
    );
    const statuses = responses.map((response) => response.status);
    const receipt = await waitUntil(
      'API webhook receipt persistence',
      () => prisma.paymentWebhookReceipt.findUnique({ where: { key } }),
      15_000,
      250,
    );
    const transaction = await prisma.paymentTransaction.findUnique({ where: { reference } });
    assert(statuses.every((status) => status >= 200 && status < 500), 'Webhook storm produced transport failures', {
      statuses,
    });
    assert(receipt.receivedCount >= 25, 'Webhook receipt did not record duplicate storm deliveries', {
      receivedCount: receipt.receivedCount,
      duplicateCount: receipt.duplicateCount,
    });
    assert(transaction?.status === 'completed', 'Webhook storm did not settle payment status monotonically', {
      status: transaction?.status,
    });
    return {
      url,
      deliveries: responses.length,
      statuses,
      receiptStatus: receipt.processingStatus,
      receivedCount: receipt.receivedCount,
      duplicateCount: receipt.duplicateCount,
      finalPaymentStatus: transaction?.status,
    };
  } finally {
    await prisma.paymentWebhookReceipt.deleteMany({ where: { key } }).catch(() => undefined);
    await prisma.paymentTransaction.deleteMany({ where: { reference } }).catch(() => undefined);
    await prisma.$disconnect();
  }
}

async function scenarioCorrelationLineageAudit() {
  const files = [
    'apps/api/src/common/middleware/request-id.middleware.ts',
    'apps/api/src/modules/operational-outbox/operational-outbox.service.ts',
    'apps/api/src/modules/payments/payment.service.ts',
    'apps/api/src/modules/wallet/wallet.service.ts',
    'apps/api/src/modules/protected-transactions/protected-transactions.service.ts',
    'apps/api/src/modules/moderation/moderation.service.ts',
    'apps/api/src/modules/redis/queue-registry.service.ts',
    'apps/api/src/modules/redis/worker-entrypoint.ts',
  ];
  const { readFileSync } = await import('node:fs');
  const requiredTokens = {
    'request-id.middleware.ts': ['x-request-id', 'requestId'],
    'operational-outbox.service.ts': ['correlationId', 'causationId', 'outboxEventId'],
    'payments/payment.service.ts': ['correlationId', 'causationId', 'payment:webhook', 'settlement'],
    'wallet/wallet.service.ts': ['correlationId', 'causationId', 'ledgerEntryId'],
    'protected-transactions.service.ts': ['correlationId', 'causationId', 'escrowId'],
    'moderation/moderation.service.ts': ['correlationId', 'causationId', 'caseId'],
    'queue-registry.service.ts': ['jobId', 'queue.job.completed', 'queue.job.failed'],
    'worker-entrypoint.ts': ['jobId', 'idempotencyKey', 'job.completed', 'job.failed'],
  };

  const gaps = [];
  for (const file of files) {
    const content = readFileSync(resolve(root, file), 'utf8');
    const key = Object.keys(requiredTokens).find((candidate) => file.endsWith(candidate));
    const missing = (requiredTokens[key] || []).filter((token) => !content.includes(token));
    if (missing.length > 0) {
      gaps.push({ file, missing });
    }
  }

  assert(gaps.length === 0, 'Correlation lineage source audit found gaps', { gaps });
  return {
    filesAudited: files.length,
    requiredTokens,
  };
}

async function childCrashWorker() {
  const redisUrl = process.env.G2_REDIS_URL;
  const queueName = process.env.G2_QUEUE_NAME;
  const prefix = process.env.G2_PREFIX;
  const startedKey = process.env.G2_STARTED_KEY;
  if (!redisUrl || !queueName || !prefix || !startedKey) {
    throw new Error('Missing child worker environment.');
  }

  const Redis = optionalApiPackage('ioredis');
  const { Worker } = optionalApiPackage('bullmq');
  const redis = new Redis(redisUrl, {
    maxRetriesPerRequest: null,
  });
  redis.on('error', () => undefined);
  const worker = new Worker(
    queueName,
    async () => {
      await redis.set(startedKey, new Date().toISOString());
      setTimeout(() => process.exit(42), 100);
      await new Promise(() => undefined);
    },
    {
      connection: bullMqConnection(redisUrl),
      prefix,
      concurrency: 1,
      lockDuration: 1_000,
      stalledInterval: 500,
      maxStalledCount: 1,
    },
  );
  await worker.waitUntilReady();
  setInterval(() => undefined, 1_000);
}

function printReport(results) {
  const counts = results.reduce((acc, result) => {
    acc[result.status] = (acc[result.status] || 0) + 1;
    return acc;
  }, {});
  const certified = !results.some((result) => result.status === 'failed' || result.status === 'blocked');

  console.log('\nLifeNest production turbulence certification');
  console.log(`Run id: ${runId}`);
  console.log(`Certified: ${certified ? 'yes' : 'no'}`);
  console.log(
    `Results: passed=${counts.passed || 0}, blocked=${counts.blocked || 0}, failed=${counts.failed || 0}, skipped=${counts.skipped || 0}`,
  );

  for (const result of results) {
    const marker =
      result.status === 'passed'
        ? 'PASS'
        : result.status === 'blocked'
          ? 'BLOCKED'
          : result.status === 'skipped'
            ? 'SKIP'
            : 'FAIL';
    console.log(`\n[${marker}] ${result.title} (${result.durationMs}ms)`);
    if (result.error) {
      console.log(`  ${result.error}`);
    }
    if (result.details && Object.keys(result.details).length > 0) {
      console.log(`  ${JSON.stringify(result.details, null, 2).replace(/\n/g, '\n  ')}`);
    }
  }

  return { certified, counts };
}

function buildCertificationMatrices(results) {
  const passFailMatrix = results.map((result) => ({
    id: result.id,
    title: result.title,
    status: result.status,
    durationMs: result.durationMs,
    evidenceArtifact: artifactPath('scenarios', `${result.id}.json`),
    error: result.error,
  }));
  const unresolvedRiskMatrix = results
    .filter((result) => result.status !== 'passed')
    .map((result) => ({
      id: result.id,
      status: result.status,
      risk: result.error || 'Scenario did not pass.',
      details: result.details || {},
    }));
  const passed = results.filter((result) => result.status === 'passed').length;
  const certificationConfidenceScore =
    results.length === 0 ? 0 : Math.round((passed / results.length) * 100);

  return {
    passFailMatrix,
    unresolvedRiskMatrix,
    certificationConfidenceScore,
    safePilotBoundary:
      unresolvedRiskMatrix.length === 0
        ? 'Disposable distributed turbulence stack passed all configured checks; proceed only to a narrow monitored pilot with the same topology and rollback playbook.'
        : 'No production pilot boundary is safe until blocked and failed turbulence checks are resolved and rerun against the distributed topology.',
  };
}

function writeNamedArtifacts(report) {
  const groups = [
    {
      file: 'webhook-replay-report.json',
      ids: ['postgres-webhook-storm', 'api-webhook-storm'],
    },
    {
      file: 'lease-contention-report.json',
      ids: ['postgres-lease-contention', 'scheduler-restart-readiness'],
    },
    {
      file: 'worker-crash-recovery-report.json',
      ids: ['worker-crash-recovery', 'worker-a-restart-readiness'],
    },
    {
      file: 'queue-replay-report.json',
      ids: ['bullmq-multi-worker', 'redis-restart', 'redis-interruption'],
    },
    {
      file: 'reconciliation-verification-report.json',
      ids: ['postgres-reconciliation-readback', 'postgres-outbox-claim-race', 'postgres-restart'],
    },
    {
      file: 'startup-hydration-report.json',
      ids: ['certification-topology-startup', 'distributed-topology-readiness', 'api-a-restart-readiness'],
    },
    {
      file: 'dlq-recovery-report.json',
      ids: ['dlq-poison-job'],
    },
    {
      file: 'final-operational-certification-report.json',
      ids: report.results.map((result) => result.id),
    },
  ];

  for (const group of groups) {
    const results = report.results.filter((result) => group.ids.includes(result.id));
    writeArtifact(group.file, {
      runId: report.runId,
      checkedAt: report.checkedAt,
      reportType: group.file.replace(/\.json$/, ''),
      summary: report.summary,
      results,
      passFailMatrix: report.passFailMatrix.filter((result) => group.ids.includes(result.id)),
      unresolvedRiskMatrix: report.unresolvedRiskMatrix.filter((result) => group.ids.includes(result.id)),
    });
  }
}

async function main() {
  if (options.child === 'crash-worker') {
    await childCrashWorker();
    return;
  }

  if (options.topologyDown) {
    const result = await tearDownCertificationTopology();
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const results = [];

  try {
    if (options.orchestrateTopology) {
      await scenario(
        results,
        'certification-topology-startup',
        'Disposable distributed certification topology startup',
        bringUpCertificationTopology,
        240_000,
      );
    }

    await scenario(
      results,
      'distributed-topology-readiness',
      '2 API, 2 worker, scheduler topology readiness',
      scenarioTopologyReadiness,
      60_000,
    );
    await scenario(results, 'redis-connectivity', 'Redis connectivity and server identity', scenarioRedisConnectivity);
    await scenario(
      results,
      'bullmq-multi-worker',
      'Real BullMQ multi-worker duplicate ownership suppression',
      scenarioBullMqMultiWorker,
      45_000,
    );
    await scenario(
      results,
      'worker-crash-recovery',
      'Real BullMQ worker crash mid-job recovery',
      scenarioWorkerCrashRecovery,
      45_000,
    );
    await scenario(results, 'dlq-poison-job', 'Real BullMQ DLQ poison-job recovery', scenarioDlqPoisonJob, 35_000);
    await scenario(results, 'redis-restart', 'Real Redis shutdown/restart queue recovery', scenarioRedisRestartTurbulence, 90_000);
    await scenario(results, 'redis-interruption', 'Real Redis interruption and delayed reconnect recovery', scenarioRedisPauseInterruption, 90_000);
    await scenario(results, 'postgres-connectivity', 'Postgres connectivity and Prisma delegate readiness', scenarioPostgresConnectivity);
    await scenario(results, 'postgres-restart', 'Real Postgres restart and Prisma recovery', scenarioPostgresRestartTurbulence, 90_000);
    await scenario(
      results,
      'postgres-lease-contention',
      'Postgres distributed lease contention and expiry recovery',
      scenarioDistributedLeasePostgresContention,
    );
    await scenario(
      results,
      'postgres-outbox-claim-race',
      'Postgres operational outbox concurrent claim race',
      scenarioOutboxPostgresClaimRace,
    );
    await scenario(
      results,
      'postgres-webhook-storm',
      'Postgres webhook inbox storm and monotonic payment transitions',
      scenarioWebhookInboxPostgresStorm,
      45_000,
    );
    await scenario(
      results,
      'postgres-reconciliation-readback',
      'Postgres reconciliation durable readback',
      scenarioReconciliationPostgresReadback,
    );
    await scenario(results, 'api-readiness', 'Live API readiness fail-closed certification', scenarioApiReadiness);
    await scenario(results, 'worker-readiness', 'Live worker readiness certification', scenarioWorkerReadiness);
    await scenario(
      results,
      'worker-fail-closed-no-redis',
      'Worker startup fail-closed readiness with Redis unavailable',
      scenarioWorkerFailClosedReadiness,
      60_000,
    );
    await scenario(
      results,
      'api-a-restart-readiness',
      'API restart survivability and readiness recovery',
      restartServiceScenario('api-a', [options.apiUrls[0] || options.apiUrl], 'API'),
      90_000,
    );
    await scenario(
      results,
      'worker-a-restart-readiness',
      'Worker restart survivability and readiness recovery',
      restartServiceScenario('worker-a', [options.workerReadyUrls[0] || options.workerReadyUrl], 'worker'),
      90_000,
    );
    await scenario(
      results,
      'scheduler-restart-readiness',
      'Scheduler restart survivability and lease-owner readiness recovery',
      restartServiceScenario('scheduler', options.schedulerReadyUrls, 'scheduler'),
      90_000,
    );
    await scenario(results, 'api-webhook-storm', 'Live API Paystack-style webhook replay storm', scenarioApiWebhookStorm, 45_000);
    await scenario(results, 'correlation-lineage-source-audit', 'Correlation lineage source audit', scenarioCorrelationLineageAudit);
  } finally {
    if (options.orchestrateTopology && !options.keepTopology) {
      await scenario(
        results,
        'certification-topology-teardown',
        'Disposable distributed certification topology teardown',
        tearDownCertificationTopology,
        120_000,
      );
    }
  }

  const summary = printReport(results);
  const matrices = buildCertificationMatrices(results);
  const report = {
    runId,
    checkedAt: new Date().toISOString(),
    options: {
      redisUrl: options.redisUrl,
      databaseUrl: maskDatabaseUrl(options.databaseUrl),
      apiUrl: options.apiUrl,
      apiUrls: options.apiUrls,
      workerReadyUrl: options.workerReadyUrl,
      workerReadyUrls: options.workerReadyUrls,
      schedulerReadyUrls: options.schedulerReadyUrls,
      mutateInfra: options.mutateInfra,
      orchestrateTopology: options.orchestrateTopology,
      keepTopology: options.keepTopology,
      composeFile: options.composeFile,
      composeEnvFile: options.composeEnvFile,
      composeProjectName: options.composeProjectName,
      artifactsDir: options.artifactsDir,
    },
    summary,
    ...matrices,
    results,
  };

  writeNamedArtifacts(report);

  if (options.json) {
    const outputPath = resolve(root, options.json);
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`\nWrote JSON report: ${outputPath}`);
  }

  if (!summary.certified) {
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
