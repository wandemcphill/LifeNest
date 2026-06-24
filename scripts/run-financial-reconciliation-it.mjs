/**
 * R6 — repeatable entrypoint for the REAL-Postgres reconciliation + earnings
 * release integration test (apps/api/test/financial-reconciliation.it.spec.ts and
 * its two-process worker creator-earnings-release-mp-worker.ts).
 *
 *   1. Resolve a Postgres DSN — FIN_RECON_IT_DATABASE_URL or a throwaway docker PG.
 *   2. prisma generate + prisma migrate deploy (applies the R4/R5 migrations).
 *   3. Compile the spec AND the worker with the API direct-test tsc flags.
 *   4. Run the spec with `node --test`, exporting FIN_RECON_IT_DATABASE_URL.
 *   5. Tear down the container it created (only if it created one).
 *
 * Usage:
 *   node scripts/run-financial-reconciliation-it.mjs            # provision + run, soft-skip if impossible
 *   node scripts/run-financial-reconciliation-it.mjs --strict   # fail if it cannot run
 *   FIN_RECON_IT_DATABASE_URL=postgresql://... node scripts/run-financial-reconciliation-it.mjs
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(root, 'apps/api');
const schemaPath = resolve(apiDir, 'src/database/prisma/schema.prisma');
const specSrc = resolve(apiDir, 'test/financial-reconciliation.it.spec.ts');
const workerSrc = resolve(apiDir, 'test/creator-earnings-release-mp-worker.ts');
const outDir = resolve(root, '.tmp/fin-recon-it');

const strict = process.argv.includes('--strict');

const CONTAINER = 'lifenest-fin-recon-it';
const PG_PORT = process.env.FIN_RECON_IT_PG_PORT ?? '55445';
const PG_USER = 'lifenest';
const PG_PASS = 'lifenest';
const PG_DB = 'lifenest_fin_recon_it';

function run(command, args, opts = {}) {
  return spawnSync(command, args, { cwd: root, encoding: 'utf8', stdio: 'pipe', ...opts });
}
function softExit(message) { console.log(message); process.exit(strict ? 1 : 0); }
function hardFail(message, code = 1) { console.error(message); process.exit(code); }
function dockerAvailable() { return run('docker', ['--version']).status === 0; }

let provisionedContainer = false;

function provisionPostgres() {
  run('docker', ['rm', '-f', CONTAINER]);
  const up = run('docker', [
    'run', '-d', '--name', CONTAINER,
    '-e', `POSTGRES_USER=${PG_USER}`,
    '-e', `POSTGRES_PASSWORD=${PG_PASS}`,
    '-e', `POSTGRES_DB=${PG_DB}`,
    '-p', `${PG_PORT}:5432`,
    'postgres:16-alpine',
  ]);
  if (up.status !== 0) hardFail(`Failed to start Postgres container:\n${up.stderr ?? ''}`);
  provisionedContainer = true;
  for (let i = 0; i < 30; i += 1) {
    const ready = run('docker', ['exec', CONTAINER, 'pg_isready', '-U', PG_USER, '-d', PG_DB]);
    if (ready.status === 0) {
      return `postgresql://${PG_USER}:${PG_PASS}@127.0.0.1:${PG_PORT}/${PG_DB}?schema=public`;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
  hardFail('Postgres container did not become ready within 30s.');
  return undefined;
}

function teardown() {
  if (provisionedContainer) run('docker', ['rm', '-f', CONTAINER]);
}

function findTsc() {
  for (const base of [apiDir, root]) {
    const cli = resolve(base, 'node_modules/typescript/bin/tsc');
    if (existsSync(cli)) return cli;
  }
  return undefined;
}

let dsn = process.env.FIN_RECON_IT_DATABASE_URL;
if (!dsn) {
  if (!dockerAvailable()) {
    softExit('Neither FIN_RECON_IT_DATABASE_URL nor docker is available; skipping the real-Postgres reconciliation test.');
  }
  console.log('Provisioning throwaway Postgres via docker...');
  dsn = provisionPostgres();
}

try {
  const prismaEnv = { ...process.env, DATABASE_URL: dsn, DIRECT_URL: dsn };

  const npmShell = process.platform === 'win32';
  const generate = run('npm', ['exec', '--workspace', 'apps/api', '--', 'prisma', 'generate', '--schema', schemaPath], { stdio: 'inherit', env: prismaEnv, shell: npmShell });
  if (generate.status !== 0) hardFail('prisma generate failed.');

  const migrate = run('npm', ['exec', '--workspace', 'apps/api', '--', 'prisma', 'migrate', 'deploy', '--schema', schemaPath], { stdio: 'inherit', env: prismaEnv, shell: npmShell });
  if (migrate.status !== 0) hardFail('prisma migrate deploy failed.');

  const tsc = findTsc();
  if (!tsc) hardFail('Local TypeScript CLI is missing; cannot compile the integration spec.');

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const compile = spawnSync(process.execPath, [
    tsc, '--pretty', 'false', '--target', 'ES2022', '--module', 'CommonJS',
    '--moduleResolution', 'Node', '--experimentalDecorators', 'true',
    '--emitDecoratorMetadata', 'true', '--esModuleInterop', 'true',
    '--skipLibCheck', 'true', '--ignoreDeprecations', '6.0',
    '--strictNullChecks', 'false', '--noImplicitAny', 'false',
    '--strictPropertyInitialization', 'false',
    '--types', 'node', '--rootDir', apiDir, '--outDir', outDir, specSrc, workerSrc,
  ], { cwd: root, stdio: 'inherit' });
  if (compile.status !== 0) hardFail('Integration spec/worker failed to compile.');

  const compiledSpec = resolve(outDir, 'test/financial-reconciliation.it.spec.js');
  if (!existsSync(compiledSpec)) hardFail(`Compiled spec not found at ${compiledSpec}`);

  const apiNodeModules = resolve(apiDir, 'node_modules');
  const result = spawnSync(process.execPath, ['--test', compiledSpec], {
    cwd: root,
    env: {
      ...process.env,
      FIN_RECON_IT_DATABASE_URL: dsn,
      NODE_PATH: [apiNodeModules, process.env.NODE_PATH].filter(Boolean).join(process.platform === 'win32' ? ';' : ':'),
    },
    stdio: 'inherit',
  });
  if (result.status !== 0) hardFail('Financial reconciliation integration test FAILED.', result.status ?? 1);
  console.log('Financial reconciliation integration test PASSED.');
} finally {
  teardown();
}
