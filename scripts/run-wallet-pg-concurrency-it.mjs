/**
 * Repeatable CI entrypoint for the REAL-Postgres wallet concurrency integration
 * test (apps/api/test/wallet-durable-balance-postgres-concurrency.it.spec.ts).
 *
 * It will:
 *   1. Resolve a Postgres DSN — either from WALLET_IT_DATABASE_URL (use an
 *      already-running database) or by provisioning a throwaway Postgres
 *      container via docker.
 *   2. `prisma generate` + `prisma migrate deploy` against that database.
 *   3. Compile ONLY the integration spec with the same tsc flags the rest of the
 *      API direct-test harness uses.
 *   4. Run it with `node --test`, exporting WALLET_IT_DATABASE_URL so the spec
 *      actually executes (instead of skipping).
 *   5. Tear down the container it created (only if it created one).
 *
 * Exit codes: 0 = passed (or cleanly skipped when neither a DSN nor docker is
 * available and --strict was not passed); non-zero = a real failure.
 *
 * Usage:
 *   node scripts/run-wallet-pg-concurrency-it.mjs            # provision + run, soft-skip if impossible
 *   node scripts/run-wallet-pg-concurrency-it.mjs --strict   # fail if it cannot run
 *   WALLET_IT_DATABASE_URL=postgresql://... node scripts/run-wallet-pg-concurrency-it.mjs
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(root, 'apps/api');
const schemaPath = resolve(apiDir, 'src/database/prisma/schema.prisma');
const specSrc = resolve(apiDir, 'test/wallet-durable-balance-postgres-concurrency.it.spec.ts');
const outDir = resolve(root, '.tmp/wallet-pg-it');

const strict = process.argv.includes('--strict');

const CONTAINER = 'lifenest-wallet-pg-it';
const PG_PORT = process.env.WALLET_IT_PG_PORT ?? '55433';
const PG_USER = 'lifenest';
const PG_PASS = 'lifenest';
const PG_DB = 'lifenest_wallet_it';

function run(command, args, opts = {}) {
  return spawnSync(command, args, { cwd: root, encoding: 'utf8', stdio: 'pipe', ...opts });
}

function softExit(message) {
  console.log(message);
  process.exit(strict ? 1 : 0);
}

function hardFail(message, code = 1) {
  console.error(message);
  process.exit(code);
}

function dockerAvailable() {
  return run('docker', ['--version']).status === 0;
}

let provisionedContainer = false;

function provisionPostgres() {
  // Remove any stale container from a previous aborted run.
  run('docker', ['rm', '-f', CONTAINER]);
  const up = run('docker', [
    'run', '-d', '--name', CONTAINER,
    '-e', `POSTGRES_USER=${PG_USER}`,
    '-e', `POSTGRES_PASSWORD=${PG_PASS}`,
    '-e', `POSTGRES_DB=${PG_DB}`,
    '-p', `${PG_PORT}:5432`,
    'postgres:16-alpine',
  ]);
  if (up.status !== 0) {
    hardFail(`Failed to start Postgres container:\n${up.stderr ?? ''}`);
  }
  provisionedContainer = true;

  // Wait for readiness (pg_isready), up to ~30s.
  for (let i = 0; i < 30; i += 1) {
    const ready = run('docker', ['exec', CONTAINER, 'pg_isready', '-U', PG_USER, '-d', PG_DB]);
    if (ready.status === 0) {
      return `postgresql://${PG_USER}:${PG_PASS}@127.0.0.1:${PG_PORT}/${PG_DB}?schema=public`;
    }
    // Busy-wait without timers: spawn a blocking sleep via docker is overkill;
    // use a synchronous sleep through Atomics.
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
  hardFail('Postgres container did not become ready within 30s.');
  return undefined;
}

function teardown() {
  if (provisionedContainer) {
    run('docker', ['rm', '-f', CONTAINER]);
  }
}

function findTsc() {
  for (const base of [apiDir, root]) {
    const cli = resolve(base, 'node_modules/typescript/bin/tsc');
    if (existsSync(cli)) return cli;
  }
  return undefined;
}

// ---- 1. Resolve a DSN -------------------------------------------------------
let dsn = process.env.WALLET_IT_DATABASE_URL;
if (!dsn) {
  if (!dockerAvailable()) {
    softExit(
      'Neither WALLET_IT_DATABASE_URL nor docker is available; skipping the real-Postgres wallet concurrency test.',
    );
  }
  console.log('Provisioning throwaway Postgres via docker...');
  dsn = provisionPostgres();
}

try {
  // ---- 2. prisma generate + migrate deploy ----------------------------------
  const prismaEnv = { ...process.env, DATABASE_URL: dsn };

  const generate = run('npm', ['exec', '--workspace', 'apps/api', '--', 'prisma', 'generate', '--schema', schemaPath], {
    stdio: 'inherit',
    env: prismaEnv,
  });
  if (generate.status !== 0) hardFail('prisma generate failed.');

  const migrate = run('npm', ['exec', '--workspace', 'apps/api', '--', 'prisma', 'migrate', 'deploy', '--schema', schemaPath], {
    stdio: 'inherit',
    env: prismaEnv,
  });
  if (migrate.status !== 0) hardFail('prisma migrate deploy failed.');

  // ---- 3. Compile the spec --------------------------------------------------
  const tsc = findTsc();
  if (!tsc) hardFail('Local TypeScript CLI is missing; cannot compile the integration spec.');

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const compile = spawnSync(
    process.execPath,
    [
      tsc, '--pretty', 'false', '--target', 'ES2022', '--module', 'CommonJS',
      '--moduleResolution', 'Node', '--experimentalDecorators', 'true',
      '--emitDecoratorMetadata', 'true', '--esModuleInterop', 'true',
      '--skipLibCheck', 'true', '--types', 'node', '--rootDir', apiDir,
      '--outDir', outDir, specSrc,
    ],
    { cwd: root, stdio: 'inherit' },
  );
  if (compile.status !== 0) hardFail('Integration spec failed to compile.');

  const compiledSpec = resolve(
    outDir,
    'test/wallet-durable-balance-postgres-concurrency.it.spec.js',
  );
  if (!existsSync(compiledSpec)) hardFail(`Compiled spec not found at ${compiledSpec}`);

  // ---- 4. Run it ------------------------------------------------------------
  const apiNodeModules = resolve(apiDir, 'node_modules');
  const result = spawnSync(process.execPath, ['--test', compiledSpec], {
    cwd: root,
    env: {
      ...process.env,
      WALLET_IT_DATABASE_URL: dsn,
      NODE_PATH: [apiNodeModules, process.env.NODE_PATH].filter(Boolean).join(process.platform === 'win32' ? ';' : ':'),
    },
    stdio: 'inherit',
  });

  if (result.status !== 0) hardFail('Wallet Postgres concurrency integration test FAILED.', result.status ?? 1);
  console.log('Wallet Postgres concurrency integration test PASSED.');
} finally {
  // ---- 5. Teardown ----------------------------------------------------------
  teardown();
}
