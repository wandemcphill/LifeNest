import { spawnSync } from 'node:child_process';

const strict = process.argv.includes('--strict');

const checks = [
  { name: 'check:canon' },
  { name: 'check:baseline' },
  { name: 'check:nestreel-static-guard' },
  { name: 'check:nestreel-spec-conformance' },
  { name: 'check:smoke' },
  { name: 'check:hardening' },
  { name: 'check:mobile-contract-parity' },
  { name: 'check:phase1' },
  { name: 'check:infra' },
  { name: 'check:env' },
  { name: 'check:prisma:dev' },
  {
    name: 'check:deps',
    strictName: 'check:deps:strict',
    env: { LIFENEST_DEPS_SKIP_FLUTTER_PROBE: '1' },
  },
  { name: 'check:compose', strictName: 'check:compose:strict' },
  { name: 'check:contracts', strictName: 'check:contracts:strict' },
  { name: 'check:api', strictName: 'check:api:strict' },
  { name: 'check:api:direct' },
  { name: 'check:mobile-web-release-env' },
  { name: 'check:flutter', strictName: 'check:mobile-ui:strict' },
  { name: 'check:claude-screenshots' },
];

function quoteForCmd(value) {
  if (value.length === 0) {
    return '""';
  }

  return /[\s&()^|<>"%]/.test(value)
    ? `"${value.replaceAll('"', '""')}"`
    : value;
}

function npmInvocation(args) {
  if (process.env.npm_execpath) {
    return {
      command: process.execPath,
      args: [process.env.npm_execpath, ...args],
    };
  }

  if (process.platform !== 'win32') {
    return { command: 'npm', args };
  }

  return {
    command: 'cmd.exe',
    args: ['/d', '/s', '/c', ['npm', ...args].map(quoteForCmd).join(' ')],
  };
}

if (process.argv.includes('--help')) {
  console.log(`
Usage: node scripts/run-checks.mjs [--strict]

Runs the repository check suite without shell chaining so it works consistently
from PowerShell, cmd.exe, Bash, and npm.
`.trim());
  process.exit(0);
}

for (const check of checks) {
  const script = strict && check.strictName ? check.strictName : check.name;
  console.log(`\n> npm run ${script}`);
  const invocation = npmInvocation(['run', script]);

  const result = spawnSync(invocation.command, invocation.args, {
    env: { ...process.env, ...(check.env ?? {}) },
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(`Check ${script} failed to start: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    const detail = result.signal
      ? `signal ${result.signal}`
      : `exit code ${result.status ?? 1}`;
    console.error(`Check ${script} failed with ${detail}.`);
    process.exit(result.status ?? 1);
  }
}

console.log('\nLifeNest repository checks passed.');
