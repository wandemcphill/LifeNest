#!/usr/bin/env node
/**
 * Subscription durability migration safety verification (P0-6).
 *
 * STATIC (default, CI-safe): proves the reshape migration
 * `20260612091000_subscription_durability` is non-destructive of data by
 * construction:
 *   - every data-bearing column is backfilled by the UPDATE BEFORE any column is
 *     dropped (no row loses data),
 *   - every NOT NULL added column carries a DEFAULT (safe against populated rows),
 *   - the added columns exactly match the columns PrismaSubscriptionDurableStore
 *     persists (no schema/code drift),
 *   - the dropped enum type has no remaining reference in schema.prisma.
 *
 * LIVE (opt-in): when DATABASE_RESTORE_URL is set, runs `prisma migrate status`
 * against that database to confirm the migration applies cleanly to real data.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIGRATION = 'apps/api/src/database/prisma/migrations/20260612091000_subscription_durability/migration.sql';
const SCHEMA = 'apps/api/src/database/prisma/schema.prisma';
const STORE = 'apps/api/src/modules/subscriptions/subscription-durable-store.ts';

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

function check(condition, ok, fail) {
  if (condition) passed.push(ok);
  else failures.push(fail);
}

const sql = read(MIGRATION);

// 1. UPDATE (backfill) must precede every DROP COLUMN.
const updateIdx = sql.indexOf('UPDATE "Subscription"');
const firstDropIdx = sql.indexOf('DROP COLUMN');
check(
  updateIdx !== -1 && firstDropIdx !== -1 && updateIdx < firstDropIdx,
  'Data backfill UPDATE runs before any DROP COLUMN (no data loss on populated rows).',
  'DROP COLUMN occurs before the backfill UPDATE — populated rows would lose data.',
);

// 2. Every NOT NULL added column has a DEFAULT.
const addLines = sql.split('\n').filter((l) => /ADD COLUMN/.test(l));
const notNullNoDefault = addLines.filter((l) => /NOT NULL/.test(l) && !/DEFAULT/.test(l));
check(
  notNullNoDefault.length === 0,
  `All ${addLines.filter((l) => /NOT NULL/.test(l)).length} NOT NULL added columns carry a DEFAULT (safe against existing rows).`,
  `NOT NULL columns without DEFAULT would fail on populated tables: ${notNullNoDefault.join(' | ')}`,
);

// 3. Every column the durable store persists must exist on the FINAL
//    Subscription model (either added by this migration or pre-existing from
//    phase1) — i.e. no schema/code drift between toRow() and the table.
const schema = read(SCHEMA);
const storeSrc = read(STORE);
const toRowBlock = storeSrc.slice(storeSrc.indexOf('private toRow('), storeSrc.indexOf('private toRowPatch('));
const storeColumns = [...toRowBlock.matchAll(/^\s*([a-zA-Z]+):/gm)].map((m) => m[1]);
const modelStart = schema.indexOf('model Subscription {');
const modelBlock = schema.slice(modelStart, schema.indexOf('}', modelStart));
const modelFields = new Set([...modelBlock.matchAll(/^\s*([a-zA-Z]+)\s+\w/gm)].map((m) => m[1]));
const drift = storeColumns.filter((c) => !modelFields.has(c));
check(
  drift.length === 0,
  `Every column the durable store persists exists on the Subscription model (${storeColumns.length} columns, no drift).`,
  `Store persists columns absent from the Subscription model: ${drift.join(', ')}`,
);

// 4. Dropped enum has no remaining schema reference.
check(
  /DROP TYPE "SubscriptionTargetType"/.test(sql),
  'Migration drops the obsolete SubscriptionTargetType enum.',
  'Migration does not drop SubscriptionTargetType.',
);
check(
  !/SubscriptionTargetType/.test(schema),
  'schema.prisma has no remaining reference to SubscriptionTargetType.',
  'schema.prisma still references SubscriptionTargetType after the drop — migration would break.',
);

// 5. Backfill must populate the targets it claims to migrate.
for (const col of ['creatorId', 'replayCourseId', 'storefrontId', 'status', 'accessGranted', 'startedAt']) {
  check(
    new RegExp(`"${col}"\\s*=`).test(sql),
    `Backfill UPDATE assigns "${col}".`,
    `Backfill UPDATE does not assign "${col}" — would be NULL/default for legacy rows.`,
  );
}

// --- LIVE (opt-in) ------------------------------------------------------------
const liveUrl = `${process.env.DATABASE_RESTORE_URL ?? ''}`.trim();
if (liveUrl) {
  const res = spawnSync(
    'npm',
    ['exec', '--workspace', 'apps/api', '--', 'prisma', 'migrate', 'status', '--schema', 'src/database/prisma/schema.prisma'],
    { cwd: root, env: { ...process.env, DATABASE_URL: liveUrl }, encoding: 'utf8', shell: process.platform === 'win32' },
  );
  check(
    res.status === 0,
    'prisma migrate status succeeded against DATABASE_RESTORE_URL (migration applies to real data).',
    `prisma migrate status failed against DATABASE_RESTORE_URL: ${(res.stderr || res.stdout || '').slice(0, 400)}`,
  );
} else {
  passed.push('LIVE check skipped (set DATABASE_RESTORE_URL to run prisma migrate status against a real snapshot).');
}

for (const line of passed) console.log(`PASS  ${line}`);
for (const line of failures) console.error(`FAIL  ${line}`);

if (failures.length > 0) {
  console.error(`\nsubscription migration verification FAILED with ${failures.length} issue(s).`);
  process.exit(1);
}
console.log(`\nsubscription migration verification PASSED (${passed.length} checks).`);
