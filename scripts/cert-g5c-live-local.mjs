import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { Socket } from 'node:net';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const defaultServices = ['postgres', 'redis', 'migrate', 'api-a', 'api-b', 'worker-a', 'worker-b', 'scheduler', 'nginx'];
const runId = `g5c-${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}-${Math.random()
  .toString(36)
  .slice(2, 7)}`;

class BlockedCheck extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'BlockedCheck';
    this.details = details;
  }
}

function csv(value, fallback = []) {
  if (!value) {
    return fallback;
  }
  const values = value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return values.length ? values : fallback;
}

function parseArgs(argv) {
  const parsed = {
    composeFile: process.env.LIFENEST_G5C_COMPOSE_FILE || 'docker-compose.certification.yml',
    composeEnvFile: process.env.LIFENEST_G5C_COMPOSE_ENV_FILE || '.env.certification.example',
    composeProjectName: process.env.LIFENEST_G5C_COMPOSE_PROJECT_NAME || 'lifenest-certification',
    jsonReport: process.env.LIFENEST_G5C_JSON_REPORT || 'docs/THREAD_G5C_LIVE_CERTIFICATION_REPORT.json',
    markdownReport: process.env.LIFENEST_G5C_MARKDOWN_REPORT || 'docs/THREAD_G5C_LIVE_CERTIFICATION_REPORT.md',
    runnerJson: process.env.LIFENEST_G5C_RUNNER_JSON || 'docs/g5c-live-artifacts/raw-runner-current.json',
    runnerArtifactsDir: process.env.LIFENEST_G5C_RUNNER_ARTIFACTS_DIR || 'docs/g5c-live-artifacts',
    databaseUrl:
      process.env.DATABASE_URL ||
      'postgresql://lifenest:lifenest@127.0.0.1:55432/lifenest_certification?schema=public',
    redisUrl: process.env.REDIS_URL || 'redis://127.0.0.1:56379',
    apiUrls: csv(process.env.LIFENEST_G5C_API_URLS, ['http://127.0.0.1:3401', 'http://127.0.0.1:3402']),
    workerReadyUrls: csv(process.env.LIFENEST_G5C_WORKER_READY_URLS, [
      'http://127.0.0.1:3501/readyz',
      'http://127.0.0.1:3502/readyz',
    ]),
    schedulerReadyUrls: csv(process.env.LIFENEST_G5C_SCHEDULER_READY_URLS, ['http://127.0.0.1:3503/readyz']),
    keepStack: process.env.LIFENEST_G5C_KEEP_STACK !== 'false',
    noBuild: process.env.LIFENEST_G5C_NO_BUILD === 'true',
    timeoutMs: Number(process.env.LIFENEST_G5C_TIMEOUT_MS || 900_000),
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = argv[index + 1];
    if (arg === '--compose-file' && next) {
      parsed.composeFile = next;
      index += 1;
    } else if (arg === '--compose-env-file' && next) {
      parsed.composeEnvFile = next;
      index += 1;
    } else if (arg === '--compose-project-name' && next) {
      parsed.composeProjectName = next;
      index += 1;
    } else if (arg === '--json' && next) {
      parsed.jsonReport = next;
      index += 1;
    } else if (arg === '--markdown' && next) {
      parsed.markdownReport = next;
      index += 1;
    } else if (arg === '--runner-json' && next) {
      parsed.runnerJson = next;
      index += 1;
    } else if (arg === '--runner-artifacts-dir' && next) {
      parsed.runnerArtifactsDir = next;
      index += 1;
    } else if (arg === '--database-url' && next) {
      parsed.databaseUrl = next;
      index += 1;
    } else if (arg === '--redis-url' && next) {
      parsed.redisUrl = next;
      index += 1;
    } else if (arg === '--api-urls' && next) {
      parsed.apiUrls = csv(next);
      index += 1;
    } else if (arg === '--worker-ready-urls' && next) {
      parsed.workerReadyUrls = csv(next);
      index += 1;
    } else if (arg === '--scheduler-ready-urls' && next) {
      parsed.schedulerReadyUrls = csv(next);
      index += 1;
    } else if (arg === '--keep-stack') {
      parsed.keepStack = true;
    } else if (arg === '--down-after') {
      parsed.keepStack = false;
    } else if (arg === '--no-build') {
      parsed.noBuild = true;
    } else if (arg === '--timeout-ms' && next) {
      parsed.timeoutMs = Number(next);
      index += 1;
    }
  }

  return parsed;
}

const options = parseArgs(process.argv.slice(2));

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

function commandExists(command) {
  const probe = spawnSync(process.platform === 'win32' ? 'where.exe' : 'which', [command], {
    cwd: root,
    encoding: 'utf8',
    timeout: 30_000,
    stdio: 'pipe',
  });
  return {
    ok: probe.status === 0,
    stdout: probe.stdout || '',
    stderr: probe.stderr || '',
    timedOut: probe.error?.code === 'ETIMEDOUT',
  };
}

function run(command, args, { timeoutMs = 120_000, env = {} } = {}) {
  return spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    timeout: timeoutMs,
    env: { ...process.env, ...env },
    stdio: 'pipe',
  });
}

function composeArgs(args) {
  const result = ['compose'];
  if (options.composeEnvFile && existsSync(resolve(root, options.composeEnvFile))) {
    result.push('--env-file', options.composeEnvFile);
  }
  result.push('-f', options.composeFile, '-p', options.composeProjectName, ...args);
  return result;
}

function runCompose(args, label, timeoutMs = 180_000) {
  const result = run('docker', composeArgs(args), { timeoutMs });
  if (result.status !== 0) {
    const output = `${result.stdout || ''}\n${result.stderr || ''}`.trim();
    const appCodeHint = /apps[\\/]+api|error TS\d+|npm run build|tsc -p tsconfig\.json/i.test(output);
    throw new BlockedCheck(`Docker Compose command failed during ${label}`, {
      command: ['docker', ...composeArgs(args)].join(' '),
      status: result.status,
      stdout: trimForReport(result.stdout),
      stderr: trimForReport(result.stderr),
      appCodeChangeRequired: appCodeHint,
      note: appCodeHint
        ? 'The disposable stack cannot certify until the app build/runtime error in the captured output is fixed outside this infra-only thread.'
        : undefined,
    });
  }
  return result;
}

function trimForReport(value, max = 6000) {
  const text = `${value || ''}`.trim();
  if (text.length <= max) {
    return text;
  }
  return `${text.slice(0, max)}\n...<truncated>`;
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

async function sleep(ms) {
  await new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
}

async function waitUntil(label, predicate, timeoutMs = 180_000, intervalMs = 2_000) {
  const startedAt = Date.now();
  let lastError;
  while (Date.now() - startedAt < timeoutMs) {
    try {
      const value = await predicate();
      if (value) {
        return value;
      }
    } catch (error) {
      lastError = error;
    }
    await sleep(intervalMs);
  }
  throw new BlockedCheck(`Timed out waiting for ${label}`, {
    lastError: lastError instanceof Error ? lastError.message : String(lastError || ''),
  });
}

async function fetchJson(url, { method = 'GET', body, expectedStatuses = [200] } = {}) {
  if (!(await tcpProbeUrl(url))) {
    throw new BlockedCheck(`HTTP endpoint is not reachable at ${url}`, { url });
  }
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const text = await response.text();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { raw: text };
  }
  if (!expectedStatuses.includes(response.status)) {
    throw new Error(`Expected ${expectedStatuses.join('/')} from ${url}, got ${response.status}: ${trimForReport(text, 1200)}`);
  }
  return { status: response.status, body: parsed };
}

function apiReadyUrl(baseUrl) {
  return `${baseUrl.replace(/\/$/, '')}/api/ready`;
}

async function waitForStackReadiness() {
  return waitUntil('API, worker, and scheduler health endpoints', async () => {
    const api = await Promise.all(options.apiUrls.map((url) => fetchJson(apiReadyUrl(url))));
    const workers = await Promise.all(options.workerReadyUrls.map((url) => fetchJson(url)));
    const scheduler = await Promise.all(options.schedulerReadyUrls.map((url) => fetchJson(url)));
    return { api, workers, scheduler };
  });
}

function createCheck(id, title, status, startedAt, details = {}, error) {
  return {
    id,
    title,
    status,
    durationMs: Date.now() - startedAt,
    ...(error ? { error } : {}),
    ...(details && Object.keys(details).length ? { details } : {}),
  };
}

async function check(id, title, fn) {
  const startedAt = Date.now();
  try {
    const details = await fn();
    return createCheck(id, title, 'passed', startedAt, details || {});
  } catch (error) {
    return createCheck(
      id,
      title,
      error instanceof BlockedCheck ? 'blocked' : 'failed',
      startedAt,
      error?.details || {},
      error instanceof Error ? error.message : String(error),
    );
  }
}

async function preflightChecks() {
  const checks = [];

  checks.push(
    await check('docker-cli', 'Docker CLI available', async () => {
      const docker = commandExists('docker');
      if (!docker.ok) {
        throw new BlockedCheck('Docker CLI is not available on PATH', {
          remediation: 'Install Docker Desktop or put docker.exe and the Compose plugin on PATH, then rerun this script.',
          whereStdout: trimForReport(docker.stdout),
          whereStderr: trimForReport(docker.stderr),
          timedOut: docker.timedOut,
        });
      }
      return { path: docker.stdout.trim() };
    }),
  );

  if (checks.some((result) => result.status !== 'passed')) {
    return checks;
  }

  checks.push(
    await check('docker-daemon', 'Docker daemon reachable', async () => {
      const result = run('docker', ['info', '--format', '{{json .ServerVersion}}'], { timeoutMs: 60_000 });
      if (result.status !== 0) {
        throw new BlockedCheck('Docker daemon is not reachable', {
          stdout: trimForReport(result.stdout),
          stderr: trimForReport(result.stderr),
        });
      }
      return { serverVersion: result.stdout.trim().replace(/^"|"$/g, '') };
    }),
  );

  checks.push(
    await check('docker-compose-plugin', 'Docker Compose plugin available', async () => {
      const result = run('docker', ['compose', 'version'], { timeoutMs: 60_000 });
      if (result.status !== 0) {
        throw new BlockedCheck('Docker Compose plugin is not available', {
          stdout: trimForReport(result.stdout),
          stderr: trimForReport(result.stderr),
        });
      }
      return { version: result.stdout.trim() };
    }),
  );

  checks.push(
    await check('compose-config', 'Certification Compose config validates', async () => {
      if (!existsSync(resolve(root, options.composeFile))) {
        throw new BlockedCheck('Certification Compose file is missing', { composeFile: options.composeFile });
      }
      if (options.composeEnvFile && !existsSync(resolve(root, options.composeEnvFile))) {
        throw new BlockedCheck('Certification env example is missing', { composeEnvFile: options.composeEnvFile });
      }
      const result = runCompose(['config', '--quiet'], 'compose config validation', 120_000);
      return {
        composeFile: options.composeFile,
        composeEnvFile: options.composeEnvFile,
        composeProjectName: options.composeProjectName,
        stdout: trimForReport(result.stdout),
        stderr: trimForReport(result.stderr),
      };
    }),
  );

  return checks;
}

async function bringUpStack() {
  const args = ['up', '-d'];
  if (!options.noBuild) {
    args.push('--build');
  }
  args.push(...defaultServices);
  const result = runCompose(args, 'G5-C certification topology startup', options.timeoutMs);
  const readiness = await waitForStackReadiness();
  return {
    services: defaultServices,
    build: !options.noBuild,
    stdout: trimForReport(result.stdout),
    stderr: trimForReport(result.stderr),
    readiness,
  };
}

async function restartService(serviceName, readinessUrls) {
  const result = runCompose(['restart', serviceName], `${serviceName} restart`, 120_000);
  await waitUntil(`${serviceName} readiness after restart`, async () => {
    const probes = await Promise.all(readinessUrls.map((url) => fetchJson(url)));
    return { probes };
  });
  return {
    serviceName,
    readinessUrls,
    stdout: trimForReport(result.stdout),
    stderr: trimForReport(result.stderr),
  };
}

function runnerArgs() {
  return [
    'scripts/run-production-turbulence-certification.mjs',
    '--mutate-infra',
    '--compose-file',
    options.composeFile,
    '--compose-env-file',
    options.composeEnvFile,
    '--compose-project-name',
    options.composeProjectName,
    '--redis-url',
    options.redisUrl,
    '--database-url',
    options.databaseUrl,
    '--api-url',
    options.apiUrls[0],
    '--api-urls',
    options.apiUrls.join(','),
    '--worker-ready-url',
    options.workerReadyUrls[0],
    '--worker-ready-urls',
    options.workerReadyUrls.join(','),
    '--scheduler-ready-urls',
    options.schedulerReadyUrls.join(','),
    '--json',
    options.runnerJson,
    '--artifacts-dir',
    options.runnerArtifactsDir,
  ];
}

async function runTurbulenceHarness() {
  const args = runnerArgs();
  const result = run('node', args, { timeoutMs: options.timeoutMs });
  const runnerJsonPath = resolve(root, options.runnerJson);
  if (!existsSync(runnerJsonPath)) {
    throw new BlockedCheck('Turbulence harness did not write a machine-readable report', {
      command: ['node', ...args].join(' '),
      status: result.status,
      stdout: trimForReport(result.stdout),
      stderr: trimForReport(result.stderr),
    });
  }
  const rawReport = JSON.parse(readFileSync(runnerJsonPath, 'utf8'));
  return {
    report: rawReport,
    process: {
      status: result.status,
      stdout: trimForReport(result.stdout),
      stderr: trimForReport(result.stderr),
    },
  };
}

function countResultItems(body) {
  if (Array.isArray(body)) {
    return body.length;
  }
  if (Array.isArray(body?.results)) {
    return body.results.length;
  }
  if (Array.isArray(body?.documents)) {
    return body.documents.length;
  }
  if (Array.isArray(body?.search?.results)) {
    return body.search.results.length;
  }
  return undefined;
}

function findForbiddenPublicKeys(value, path = '$', findings = []) {
  const forbidden = new Set([
    'licenseNumber',
    'evidence',
    'reviewNotes',
    'rejectionReason',
    'suspensionReason',
    'verifiedBy',
    'suspendedBy',
    'trustLineage',
    'premisesLicense',
    'superintendentPharmacistLicense',
    'nafdacRegistrationNumbers',
    'regulatorEvidence',
    'verificationEvidence',
    'submittedBy',
    'revokedBy',
    'notes',
  ]);
  if (!value || typeof value !== 'object') {
    return findings;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => findForbiddenPublicKeys(item, `${path}[${index}]`, findings));
    return findings;
  }
  for (const [key, child] of Object.entries(value)) {
    const nextPath = `${path}.${key}`;
    if (forbidden.has(key)) {
      findings.push(nextPath);
    }
    findForbiddenPublicKeys(child, nextPath, findings);
  }
  return findings;
}

async function trustDiscoveryDrill() {
  const apiA = options.apiUrls[0].replace(/\/$/, '');
  const apiB = (options.apiUrls[1] || options.apiUrls[0]).replace(/\/$/, '');
  const [taxonomy, docsBefore, searchBefore, professionalsBefore, discoveryHome] = await Promise.all([
    fetchJson(`${apiA}/api/medical/provider-taxonomy`),
    fetchJson(`${apiA}/api/medical/search-documents`),
    fetchJson(`${apiA}/api/medical/search-documents/search?type=professional&q=care`),
    fetchJson(`${apiA}/api/medical/professionals`),
    fetchJson(`${apiA}/api/discovery?district=g5c-certification`),
  ]);

  const forbiddenBefore = [
    ...findForbiddenPublicKeys(docsBefore.body, 'searchDocuments'),
    ...findForbiddenPublicKeys(searchBefore.body, 'searchResults'),
    ...findForbiddenPublicKeys(professionalsBefore.body, 'professionals'),
  ];
  if (forbiddenBefore.length > 0) {
    throw new Error(`Public discovery responses exposed private trust fields: ${forbiddenBefore.join(', ')}`);
  }

  await restartService('api-b', [apiReadyUrl(apiB)]);
  const searchAfter = await fetchJson(`${apiB}/api/medical/search-documents/search?type=professional&q=care`);
  const professionalsAfter = await fetchJson(`${apiB}/api/medical/professionals`);
  const forbiddenAfter = [
    ...findForbiddenPublicKeys(searchAfter.body, 'searchResultsAfterRestart'),
    ...findForbiddenPublicKeys(professionalsAfter.body, 'professionalsAfterRestart'),
  ];
  if (forbiddenAfter.length > 0) {
    throw new Error(`Public discovery responses exposed private trust fields after restart: ${forbiddenAfter.join(', ')}`);
  }

  return {
    taxonomyKeys: Object.keys(taxonomy.body || {}),
    discoveryRouteGroups: discoveryHome.body?.routeGroups,
    searchDocumentsBefore: countResultItems(docsBefore.body),
    searchResultsBefore: countResultItems(searchBefore.body),
    searchResultsAfterRestart: countResultItems(searchAfter.body),
    professionalsBefore: countResultItems(professionalsBefore.body),
    professionalsAfterRestart: countResultItems(professionalsAfter.body),
    privateTrustFieldLeakCount: 0,
  };
}

async function clinicalContinuityDrill() {
  const apiA = options.apiUrls[0].replace(/\/$/, '');
  const apiB = (options.apiUrls[1] || options.apiUrls[0]).replace(/\/$/, '');
  const patientId = `${runId}:patient`;
  const professionalId = 'professional:demo';
  const scheduledFor = new Date(Date.now() + 86_400_000).toISOString();

  const availability = await fetchJson(
    `${apiA}/api/consultations/availability?professionalId=${encodeURIComponent(
      professionalId,
    )}&sameDay=true&remote=true&durationMinutes=30`,
  );
  const booking = await fetchJson(`${apiA}/api/consultations`, {
    method: 'POST',
    body: {
      patientId,
      professionalId,
      scheduledFor,
      durationMinutes: 30,
      mode: 'video',
      deliveryType: 'remote',
      urgency: 'routine',
      reason: 'G5-C clinical continuity certification',
      amount: 0,
      currency: 'NGN',
    },
  });
  if (!booking.body?.id) {
    throw new Error('Consultation booking response did not include an id');
  }

  const readFromPeer = await fetchJson(`${apiB}/api/consultations/${encodeURIComponent(booking.body.id)}`);
  if (readFromPeer.body?.id !== booking.body.id || readFromPeer.body?.patientId !== patientId) {
    throw new Error('Clinical consultation was not readable from the peer API before restart');
  }

  await restartService('api-a', [apiReadyUrl(apiA)]);
  const readAfterRestart = await fetchJson(`${apiA}/api/consultations/${encodeURIComponent(booking.body.id)}`);
  if (readAfterRestart.body?.id !== booking.body.id || readAfterRestart.body?.patientId !== patientId) {
    throw new Error('Clinical consultation was not durable after API restart');
  }

  const deniedContinuity = await fetchJson(
    `${apiA}/api/consultations/patients/${encodeURIComponent(patientId)}/continuity?professionalId=${encodeURIComponent(
      professionalId,
    )}&accessReason=g5c-certification`,
    { expectedStatuses: [403] },
  );

  return {
    availabilityAcceptsUnscheduledBookings: availability.body?.acceptsUnscheduledBookings,
    consultationId: booking.body.id,
    peerReadApi: apiB,
    restartedApi: apiA,
    privacyGateStatus: deniedContinuity.status,
    privacyGateMessage: deniedContinuity.body?.message,
  };
}

async function tearDownStack() {
  const result = runCompose(['down', '-v', '--remove-orphans'], 'G5-C certification topology teardown', 180_000);
  return {
    composeProjectName: options.composeProjectName,
    stdout: trimForReport(result.stdout),
    stderr: trimForReport(result.stderr),
  };
}

function resultById(results) {
  return new Map(results.map((result) => [result.id, result]));
}

function statusFromIds(map, ids) {
  const selected = ids.map((id) => map.get(id)).filter(Boolean);
  if (selected.length !== ids.length) {
    const missing = ids.filter((id) => !map.has(id));
    return {
      status: 'blocked',
      notes: [`Missing evidence: ${missing.join(', ')}`],
      evidence: selected,
    };
  }
  if (selected.some((result) => result.status === 'failed')) {
    return {
      status: 'failed',
      notes: selected.filter((result) => result.status === 'failed').map((result) => `${result.id}: ${result.error}`),
      evidence: selected,
    };
  }
  if (selected.some((result) => result.status === 'blocked')) {
    return {
      status: 'blocked',
      notes: selected.filter((result) => result.status === 'blocked').map((result) => `${result.id}: ${result.error}`),
      evidence: selected,
    };
  }
  return { status: 'passed', notes: [], evidence: selected };
}

function buildDrillMatrix(rawRunnerReport, domainResults, orchestrationResults, globalBlocker) {
  const rawResults = rawRunnerReport?.results || [];
  const combined = [...orchestrationResults, ...rawResults, ...domainResults];
  const map = resultById(combined);

  const drills = [
    {
      drill: 'Redis Restart Turbulence',
      ids: ['redis-connectivity', 'bullmq-multi-worker', 'redis-restart', 'redis-interruption'],
    },
    {
      drill: 'Worker Crash Turbulence',
      ids: ['worker-crash-recovery', 'worker-a-restart-readiness'],
    },
    {
      drill: 'API Crash Turbulence',
      ids: ['api-readiness', 'api-a-restart-readiness'],
    },
    {
      drill: 'Scheduler Contention',
      ids: ['postgres-lease-contention', 'scheduler-restart-readiness'],
    },
    {
      drill: 'Webhook Storm',
      ids: ['postgres-webhook-storm', 'api-webhook-storm'],
    },
    {
      drill: 'Trust/Discovery Turbulence',
      ids: ['g5c-trust-discovery-live'],
    },
    {
      drill: 'Clinical Continuity Recovery',
      ids: ['g5c-clinical-continuity-live'],
    },
    {
      drill: 'Reconciliation Verification',
      ids: ['postgres-reconciliation-readback'],
    },
    {
      drill: 'Queue Replay',
      ids: ['bullmq-multi-worker', 'redis-restart', 'redis-interruption'],
    },
    {
      drill: 'DLQ Recovery',
      ids: ['dlq-poison-job'],
    },
    {
      drill: 'Outbox Contention',
      ids: ['postgres-outbox-claim-race'],
    },
  ];

  return drills.map((entry) => {
    if (globalBlocker) {
      return {
        drill: entry.drill,
        status: 'blocked',
        evidenceIds: entry.ids,
        notes: [globalBlocker],
      };
    }
    const status = statusFromIds(map, entry.ids);
    return {
      drill: entry.drill,
      status: status.status,
      evidenceIds: entry.ids,
      notes: status.notes,
    };
  });
}

function summarizeCounts(items) {
  return items.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, {});
}

function writeJsonReport(report) {
  const outputPath = resolve(root, options.jsonReport);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`);
}

function tableRow(cells) {
  return `| ${cells.map((cell) => `${cell ?? ''}`.replace(/\n/g, '<br>')).join(' | ')} |`;
}

function writeMarkdownReport(report) {
  const lines = [];
  lines.push('# THREAD G5-C Live Certification Report');
  lines.push('');
  lines.push(`Generated: ${report.checkedAt}`);
  lines.push(`Run id: \`${report.runId}\``);
  lines.push(`Machine-readable report: \`${options.jsonReport}\``);
  if (report.rawRunnerReportPath) {
    lines.push(`Raw turbulence report: \`${report.rawRunnerReportPath}\``);
  }
  lines.push('');
  lines.push('## Certification Decision');
  lines.push('');
  lines.push(report.summary.certified ? '**CERTIFIED.**' : '**NOT CERTIFIED.**');
  lines.push('');
  lines.push(
    report.summary.certified
      ? 'The local G5-C certification stack completed with zero blocked checks and zero failed checks.'
      : 'This execution did not complete with zero blocked and zero failed checks. It must not be used as launch evidence.',
  );
  lines.push('');
  lines.push('## Environment Probe');
  lines.push('');
  lines.push(tableRow(['Check', 'Status', 'Notes']));
  lines.push(tableRow(['---', '---', '---']));
  for (const probe of report.preflight) {
    lines.push(tableRow([probe.title, probe.status.toUpperCase(), probe.error || JSON.stringify(probe.details || {})]));
  }
  for (const probe of report.orchestration) {
    lines.push(tableRow([probe.title, probe.status.toUpperCase(), probe.error || JSON.stringify(probe.details || {})]));
  }
  lines.push('');
  lines.push('## Pass/Fail Matrix');
  lines.push('');
  lines.push(tableRow(['Drill', 'Status', 'Evidence', 'Notes']));
  lines.push(tableRow(['---', '---', '---', '---']));
  for (const drill of report.drills) {
    lines.push(tableRow([drill.drill, drill.status.toUpperCase(), drill.evidenceIds.join(', '), drill.notes.join('<br>')]));
  }
  lines.push('');
  lines.push('## Domain Drill Evidence');
  lines.push('');
  lines.push(tableRow(['Check', 'Status', 'Notes']));
  lines.push(tableRow(['---', '---', '---']));
  for (const result of report.domainResults) {
    lines.push(tableRow([result.title, result.status.toUpperCase(), result.error || JSON.stringify(result.details || {})]));
  }
  lines.push('');
  lines.push('## Runner Summary');
  lines.push('');
  if (report.runner) {
    lines.push(`- Runner process status: \`${report.runner.process.status}\``);
    lines.push(`- Raw runner certified: \`${Boolean(report.runner.report?.summary?.certified)}\``);
    lines.push(`- Raw runner counts: \`${JSON.stringify(report.runner.report?.summary?.counts || {})}\``);
  } else {
    lines.push('- Runner did not execute because a preflight or topology blocker occurred first.');
  }
  lines.push('');
  lines.push('## NOTES');
  lines.push('');
  if (report.notes.length === 0) {
    lines.push('- No unresolved notes.');
  } else {
    for (const note of report.notes) {
      lines.push(`- ${note}`);
    }
  }
  lines.push('');
  lines.push('## Production Verdict');
  lines.push('');
  lines.push(
    report.summary.certified
      ? 'G5-C is certified only for the local disposable certification stack and should be repeated in staging before launch sign-off.'
      : 'NO GO for G5-C launch evidence until this suite runs against the local certification Docker stack with every drill passing.',
  );
  lines.push('');
  lines.push(`Final certified value: \`${report.summary.certified}\``);

  const outputPath = resolve(root, options.markdownReport);
  mkdirSync(dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${lines.join('\n')}\n`);
}

function printSummary(report) {
  console.log('\nLifeNest G5-C local live certification');
  console.log(`Run id: ${report.runId}`);
  console.log(`Certified: ${report.summary.certified ? 'yes' : 'no'}`);
  console.log(`Drill counts: ${JSON.stringify(report.summary.drillCounts)}`);
  console.log(`Check counts: ${JSON.stringify(report.summary.checkCounts)}`);
  console.log(`Markdown report: ${resolve(root, options.markdownReport)}`);
  console.log(`JSON report: ${resolve(root, options.jsonReport)}`);
  for (const drill of report.drills) {
    console.log(`[${drill.status.toUpperCase()}] ${drill.drill}`);
    for (const note of drill.notes) {
      console.log(`  ${note}`);
    }
  }
}

async function main() {
  const checkedAt = new Date().toISOString();
  const preflight = await preflightChecks();
  const notes = [];
  const orchestration = [];
  const domainResults = [];
  let runner;
  let globalBlocker;

  const preflightBlocker = preflight.find((result) => result.status !== 'passed');
  if (preflightBlocker) {
    globalBlocker = preflightBlocker.error;
    notes.push(
      `${preflightBlocker.title}: ${preflightBlocker.error}. ${
        preflightBlocker.details?.remediation || 'Resolve this preflight blocker and rerun the G5-C orchestrator.'
      }`,
    );
  } else {
    orchestration.push(
      await check('certification-topology-startup', 'Disposable G5-C topology startup', bringUpStack),
    );
    const startupBlocker = orchestration.find((result) => result.status !== 'passed');
    if (startupBlocker) {
      globalBlocker = startupBlocker.error;
      notes.push(`${startupBlocker.title}: ${startupBlocker.error}`);
      if (startupBlocker.details?.appCodeChangeRequired) {
        notes.push(
          'Required app-code change: fix the app build/runtime error shown in the Compose startup stderr/stdout before this infra-only certification thread can produce a passing run.',
        );
      }
    } else {
      runner = await runTurbulenceHarness().catch((error) => ({
        report: undefined,
        status: error instanceof BlockedCheck ? 'blocked' : 'failed',
        process: {
          status: 1,
          stdout: '',
          stderr: error instanceof Error ? error.message : String(error),
        },
        error: error instanceof Error ? error.message : String(error),
      }));
      if (!runner.report) {
        notes.push(`Turbulence harness failed before writing a raw report: ${runner.error || runner.process.stderr}`);
        orchestration.push({
          id: 'turbulence-harness-report',
          title: 'Turbulence harness machine-readable report',
          status: runner.status || 'failed',
          durationMs: 0,
          error: runner.error || runner.process.stderr || 'Turbulence harness report was not produced.',
          details: runner.process,
        });
      }
      domainResults.push(await check('g5c-trust-discovery-live', 'Trust/discovery live restart turbulence', trustDiscoveryDrill));
      domainResults.push(await check('g5c-clinical-continuity-live', 'Clinical continuity live API restart recovery', clinicalContinuityDrill));
      if (!options.keepStack && orchestration.some((result) => result.id === 'certification-topology-startup' && result.status === 'passed')) {
        orchestration.push(await check('certification-topology-teardown', 'Disposable G5-C topology teardown', tearDownStack));
      }
    }
  }

  const drills = buildDrillMatrix(runner?.report, domainResults, orchestration, globalBlocker);
  const allChecks = [...preflight, ...orchestration, ...(runner?.report?.results || []), ...domainResults];
  const drillCounts = summarizeCounts(drills);
  const checkCounts = summarizeCounts(allChecks);
  const certified =
    drills.length > 0 &&
    drills.every((drill) => drill.status === 'passed') &&
    allChecks.length > 0 &&
    allChecks.every((result) => result.status === 'passed') &&
    Boolean(runner?.report?.summary?.certified);

  const report = {
    runId,
    checkedAt,
    options: {
      composeFile: options.composeFile,
      composeEnvFile: options.composeEnvFile,
      composeProjectName: options.composeProjectName,
      databaseUrl: maskDatabaseUrl(options.databaseUrl),
      redisUrl: options.redisUrl,
      apiUrls: options.apiUrls,
      workerReadyUrls: options.workerReadyUrls,
      schedulerReadyUrls: options.schedulerReadyUrls,
      keepStack: options.keepStack,
      noBuild: options.noBuild,
    },
    summary: {
      certified,
      drillCounts,
      checkCounts,
      blocked: (drillCounts.blocked || 0) + (checkCounts.blocked || 0),
      failed: (drillCounts.failed || 0) + (checkCounts.failed || 0),
    },
    preflight,
    orchestration,
    runner,
    rawRunnerReportPath: runner?.report ? options.runnerJson : undefined,
    domainResults,
    drills,
    notes,
  };

  writeJsonReport(report);
  writeMarkdownReport(report);
  printSummary(report);

  if (options.keepStack && !globalBlocker && orchestration.every((result) => result.status === 'passed')) {
    console.log('\nCertification stack left running for inspection. Use docker compose down when finished.');
  }

  process.exit(certified ? 0 : 1);
}

main().catch((error) => {
  const report = {
    runId,
    checkedAt: new Date().toISOString(),
    options: {
      composeFile: options.composeFile,
      composeEnvFile: options.composeEnvFile,
      composeProjectName: options.composeProjectName,
      databaseUrl: maskDatabaseUrl(options.databaseUrl),
      redisUrl: options.redisUrl,
      apiUrls: options.apiUrls,
      workerReadyUrls: options.workerReadyUrls,
      schedulerReadyUrls: options.schedulerReadyUrls,
    },
    summary: { certified: false, drillCounts: { blocked: 11 }, checkCounts: { failed: 1 }, blocked: 11, failed: 1 },
    preflight: [],
    orchestration: [],
    runner: undefined,
    domainResults: [],
    drills: buildDrillMatrix(undefined, [], [], error instanceof Error ? error.message : String(error)),
    notes: [error instanceof Error ? error.message : String(error)],
  };
  writeJsonReport(report);
  writeMarkdownReport(report);
  printSummary(report);
  process.exit(1);
});
