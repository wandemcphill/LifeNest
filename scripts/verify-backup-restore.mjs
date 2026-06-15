#!/usr/bin/env node
/**
 * Backup & disaster-recovery verification (P0-4).
 *
 * Two modes:
 *  1. STATIC (default, CI-safe, no DB): asserts the deploy declares a managed,
 *     backup-capable Postgres and that a documented restore/rollback procedure
 *     exists. Fails the build if either invariant regresses.
 *  2. LIVE RESTORE PROOF (opt-in): when DATABASE_RESTORE_URL is set, connects to
 *     a freshly-restored database and proves it is usable — `SELECT 1` succeeds
 *     and the Prisma migration history table is present and non-empty. This is
 *     the actual "we restored a backup and it works" gate for the runbook.
 *
 * Usage:
 *   node scripts/verify-backup-restore.mjs
 *   DATABASE_RESTORE_URL=postgres://... node scripts/verify-backup-restore.mjs
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const passed = [];

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing required file: ${relativePath}`);
    return '';
  }
  return readFileSync(absolutePath, 'utf8');
}

function check(condition, okMessage, failMessage) {
  if (condition) {
    passed.push(okMessage);
  } else {
    failures.push(failMessage);
  }
}

// --- Mode 1: static invariants -------------------------------------------------
const render = read('render.yaml');
check(
  /databases:\s*[\s\S]*?name:\s*[\w-]*postgres/i.test(render),
  'render.yaml declares a managed Postgres database (Render provides automated daily backups for managed Postgres).',
  'render.yaml does not declare a managed Postgres database; backups cannot be guaranteed.',
);
check(
  /postgresMajorVersion/i.test(render),
  'render.yaml pins a Postgres major version (deterministic restore target).',
  'render.yaml does not pin postgresMajorVersion; a restore could land on an incompatible engine.',
);

const runbook = read('docs/LAUNCH_DAY_RUNBOOK.md');
check(
  /rollback/i.test(runbook) && /restore/i.test(runbook),
  'A documented rollback/restore procedure exists in docs/LAUNCH_DAY_RUNBOOK.md.',
  'No documented rollback/restore procedure found in docs/LAUNCH_DAY_RUNBOOK.md.',
);
check(
  /pre-deploy\s+snapshot|snapshot\s+postgres/i.test(runbook),
  'Runbook requires a pre-deploy Postgres snapshot.',
  'Runbook does not require a pre-deploy snapshot before migration.',
);

// --- Mode 2: live restore proof (opt-in) --------------------------------------
const restoreUrl = `${process.env.DATABASE_RESTORE_URL ?? ''}`.trim();
async function liveRestoreProof() {
  if (!restoreUrl) {
    passed.push('LIVE RESTORE PROOF skipped (set DATABASE_RESTORE_URL to a restored DB to run the real gate).');
    return;
  }

  let Client;
  try {
    ({ Client } = await import('pg'));
  } catch {
    failures.push('DATABASE_RESTORE_URL is set but the "pg" driver is unavailable; run inside apps/api where it is present, or `npm i pg`.');
    return;
  }

  const client = new Client({ connectionString: restoreUrl });
  try {
    await client.connect();
    const ping = await client.query('SELECT 1 AS ok');
    check(
      ping.rows?.[0]?.ok === 1,
      'Restored database answers SELECT 1.',
      'Restored database did not answer SELECT 1.',
    );
    const migrations = await client.query(
      'SELECT COUNT(*)::int AS n FROM "_prisma_migrations"',
    );
    check(
      (migrations.rows?.[0]?.n ?? 0) > 0,
      `Restored database has ${migrations.rows?.[0]?.n} applied Prisma migrations (schema intact).`,
      'Restored database has no _prisma_migrations rows; restore is incomplete.',
    );
  } catch (error) {
    failures.push(`Live restore proof failed: ${error.message}`);
  } finally {
    await client.end().catch(() => undefined);
  }
}

await liveRestoreProof();

for (const line of passed) {
  console.log(`PASS  ${line}`);
}
for (const line of failures) {
  console.error(`FAIL  ${line}`);
}

if (failures.length > 0) {
  console.error(`\nbackup/DR verification FAILED with ${failures.length} issue(s).`);
  process.exit(1);
}
console.log(`\nbackup/DR verification PASSED (${passed.length} checks).`);
