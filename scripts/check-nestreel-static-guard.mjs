#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const guardPath = resolve(repoRoot, 'scripts/nestreel-static-guard.mjs');
const failures = [];
const passed = [];

function writeFixture(root, relativePath, content) {
  const absolutePath = resolve(root, relativePath);
  mkdirSync(dirname(absolutePath), { recursive: true });
  writeFileSync(absolutePath, content, 'utf8');
}

function runGuard(root) {
  const reportPath = resolve(root, 'artifacts/nestreel/spec-conformance-current.json');
  const result = spawnSync(
    process.execPath,
    [guardPath, '--root', root, '--json', 'artifacts/nestreel/spec-conformance-current.json'],
    {
      cwd: repoRoot,
      encoding: 'utf8',
    },
  );

  if (!existsSync(reportPath)) {
    return { result, report: undefined };
  }

  return {
    result,
    report: JSON.parse(readFileSync(reportPath, 'utf8')),
  };
}

function requireCondition(caseName, condition, message) {
  if (!condition) {
    failures.push(`[${caseName}] ${message}`);
  }
}

function requireRules(caseName, report, expectedRules) {
  const rules = new Set((report?.findings || []).map((finding) => finding.rule));

  for (const rule of expectedRules) {
    requireCondition(caseName, rules.has(rule), `missing expected rule ${rule}`);
  }
}

function requireTargets(caseName, report, expectedTargets) {
  const targets = new Set(report?.targets || []);

  for (const target of expectedTargets) {
    requireCondition(caseName, targets.has(target), `missing scan target ${target}`);
  }
}

function requireOwnerThreads(caseName, report, expectedOwners) {
  const owners = new Set((report?.findings || []).map((finding) => finding.ownerThread));

  for (const owner of expectedOwners) {
    requireCondition(caseName, owners.has(owner), `missing owner thread ${owner}`);
  }
}

function group(name, callback) {
  const before = failures.length;
  const root = mkdtempSync(resolve(tmpdir(), 'lifenest-nestreel-guard-'));

  try {
    callback(name, root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }

  if (failures.length === before) {
    passed.push(name);
  }
}

group('runtime conformance leaks hard-fail', (name, root) => {
  writeFixture(
    root,
    'apps/mobile/lib/features/feed/ui/fyp_reels_shell.dart',
    [
      "Text('AI confidence visible');",
      "Text('Tip creator');",
      "Text('Vively');",
    ].join('\n'),
  );
  writeFixture(
    root,
    'apps/mobile/lib/features/live/screens/live_room_screen.dart',
    "Text('42 viewers');\n",
  );
  writeFixture(
    root,
    'packages/contracts/src/nestreel.ts',
    "export const leakedFields = ['boostCoins', 'ranker'];\n",
  );

  const { result, report } = runGuard(root);

  requireCondition(name, result.status === 1, `expected exit 1, got ${result.status}`);
  requireCondition(name, report?.hardFailures >= 5, 'expected runtime hard failures');
  requireTargets(name, report, [
    'apps/api/src/modules',
    'apps/mobile/lib',
    'packages/contracts/src',
  ]);
  requireRules(name, report, [
    'EXACT_FORBIDDEN_RUNTIME_LANGUAGE',
    'USER_FACING_RAW_RANKER_LANGUAGE',
    'NESTREEL_TIP_COPY_REQUIRES_APPRECIATE',
    'VIVELY_RUNTIME_COPY_LEAK',
    'ROOMS_LIVE_VIEWER_LANGUAGE',
    'PUBLIC_NESTREEL_RANKER_FIELD_LEAK',
  ]);
  requireOwnerThreads(name, report, [
    'THREAD NestReel Mobile - patient-facing feed UX',
    'THREAD Rooms/Live - rooms and live UX',
    'THREAD Contracts/NestReel API - public payloads',
  ]);
});

group('artifacts remain warning-only', (name, root) => {
  writeFixture(
    root,
    'artifacts/nestreel/reuse-candidates/extracted-candidates.md',
    'viral ranker score checkout cart Vively Tip viewers\n',
  );

  const { result, report } = runGuard(root);

  requireCondition(name, result.status === 0, `expected exit 0, got ${result.status}`);
  requireCondition(name, report?.hardFailures === 0, 'expected no hard failures');
  requireRules(name, report, ['ARTIFACT_CANDIDATE_EXTRACTION_REVIEW']);
  requireOwnerThreads(name, report, ['THREAD G - guard/audit review']);
});

group('backend ledger tipping internals are allowed', (name, root) => {
  writeFixture(
    root,
    'apps/api/src/modules/tipping/tipping.service.ts',
    [
      'export function recordTipLedger(input) {',
      '  const tipSplit = buildTipSplit(input.amountCoins);',
      "  return { wallet: 'ok', ledger: 'ok', receipt: true, tipSplit };",
      '}',
    ].join('\n'),
  );

  const { result, report } = runGuard(root);

  requireCondition(name, result.status === 0, `expected exit 0, got ${result.status}`);
  requireCondition(name, report?.hardFailures === 0, 'expected no hard failures');
});

if (failures.length > 0) {
  console.error('NestReel static guard self-test failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('NestReel static guard self-test passed.');
console.log(`Verified ${passed.length} guard groups: ${passed.join(', ')}.`);
