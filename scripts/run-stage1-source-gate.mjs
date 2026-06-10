import { spawnSync } from 'node:child_process';

const checks = [
  { name: 'prisma:generate' },
  { name: 'check:contracts' },
  { name: 'check:mobile-contract-parity' },
  { name: 'check:phase1' },
  { name: 'check:hardening' },
  { name: 'check:smoke' },
  { name: 'check:prisma:dev' },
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
Usage: node scripts/run-stage1-source-gate.mjs

Runs the Stage 1 source-level acceptance gate. This includes Prisma Client
generation before Prisma dev readiness and excludes external-service checks such
as Docker, Render, dependency probes, and Flutter CLI probes.
`.trim());
  process.exit(0);
}

const unknownArgs = process.argv.slice(2).filter((arg) => arg !== '--help');
if (unknownArgs.length > 0) {
  console.error(`Unknown argument: ${unknownArgs[0]}`);
  process.exit(1);
}

for (const check of checks) {
  console.log(`\n> npm run ${check.name}`);
  const invocation = npmInvocation(['run', check.name]);
  const result = spawnSync(invocation.command, invocation.args, {
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(`Check ${check.name} failed to start: ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    const detail = result.signal
      ? `terminated by signal ${result.signal}`
      : `exited with status ${result.status}`;
    console.error(`Check ${check.name} failed: ${detail}`);
    process.exit(result.status ?? 1);
  }
}

console.log('\nStage 1 source-level gate passed.');
