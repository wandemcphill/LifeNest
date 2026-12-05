import { existsSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mobileDir = resolve(root, 'apps/mobile');
const args = process.argv.slice(2);

function readOption(name) {
  const index = args.indexOf(name);
  if (index < 0) {
    return null;
  }

  const value = args[index + 1];
  if (!value || value.startsWith('--')) {
    console.error(`${name} requires a value.`);
    process.exit(1);
  }

  return value;
}

if (args.includes('--help')) {
  console.log(`
Usage: node scripts/start-mobile-web-preview.mjs [--host HOST] [--port PORT]

Defaults:
  host: 127.0.0.1
  port: 8094

Environment:
  LIFENEST_MOBILE_PREVIEW_HOST
  LIFENEST_MOBILE_PREVIEW_PORT
  FLUTTER_BIN
`.trim());
  process.exit(0);
}

const host = readOption('--host') ?? process.env.LIFENEST_MOBILE_PREVIEW_HOST ?? '127.0.0.1';
const port = readOption('--port') ?? process.env.LIFENEST_MOBILE_PREVIEW_PORT ?? '8094';
const probeTimeoutMs = readIntegerEnv('LIFENEST_FLUTTER_PROBE_TIMEOUT_MS', 30000);

if (!/^\d+$/.test(port) || Number.parseInt(port, 10) < 1 || Number.parseInt(port, 10) > 65535) {
  console.error('--port must be an integer between 1 and 65535.');
  process.exit(1);
}

function flutterCommand() {
  if (process.env.FLUTTER_BIN) {
    return process.env.FLUTTER_BIN;
  }

  if (process.platform === 'win32' && existsSync('C:/flutter/bin/flutter.bat')) {
    return 'C:/flutter/bin/flutter.bat';
  }

  return 'flutter';
}

function readIntegerEnv(name, fallback) {
  const value = process.env[name];
  if (value == null) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1000) {
    console.error(`${name} must be an integer greater than or equal to 1000.`);
    process.exit(1);
  }

  return parsed;
}

function quoteForCmd(value) {
  if (value.length === 0) {
    return '""';
  }

  return /[\s&()^|<>"%]/.test(value)
    ? `"${value.replaceAll('"', '""')}"`
    : value;
}

function formatCommand(command, args) {
  return [command, ...args].map((value) =>
    /\s/.test(value) ? `"${value.replaceAll('"', '\\"')}"` : value,
  ).join(' ');
}

function printProbeDiagnostics(invocation, result) {
  console.error(`Command: ${formatCommand(invocation.command, invocation.args)}`);
  console.error(`Working directory: ${mobileDir}`);
  console.error(`Timeout: ${probeTimeoutMs}ms`);
  if (result.error) {
    console.error(`Process error: ${result.error.message}`);
  }
  if (result.stdout?.trim()) {
    console.error('\nCaptured stdout:');
    console.error(result.stdout.trim());
  }
  if (result.stderr?.trim()) {
    console.error('\nCaptured stderr:');
    console.error(result.stderr.trim());
  }
}

function flutterInvocation(flutterArgs) {
  const command = flutterCommand();
  if (process.platform !== 'win32') {
    return { command, args: flutterArgs };
  }

  return {
    command: 'cmd.exe',
    args: ['/d', '/s', '/c', [command, ...flutterArgs].map(quoteForCmd).join(' ')],
  };
}

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!existsSync(mobileDir)) {
  fail('apps/mobile not found; cannot start the mobile web preview.');
}

if (!existsSync(resolve(mobileDir, 'pubspec.yaml'))) {
  fail('apps/mobile/pubspec.yaml not found; cannot start the mobile web preview.');
}

const versionInvocation = flutterInvocation(['--version']);
const versionProbe = spawnSync(versionInvocation.command, versionInvocation.args, {
  cwd: mobileDir,
  encoding: 'utf8',
  stdio: 'pipe',
  timeout: probeTimeoutMs,
});

if (versionProbe.error?.code === 'ETIMEDOUT') {
  printProbeDiagnostics(versionInvocation, versionProbe);
  fail(`Flutter CLI probe timed out after ${probeTimeoutMs}ms; cannot start the mobile web preview.`);
}

if (versionProbe.status !== 0) {
  printProbeDiagnostics(versionInvocation, versionProbe);
  fail('Flutter CLI is not available; cannot start the mobile web preview.');
}

const previewUrl = `http://${host}:${port}/`;
const flutterArgs = [
  'run',
  '-d',
  'web-server',
  '--web-hostname',
  host,
  '--web-port',
  port,
];

if (process.env.LIFENEST_PREVIEW_SIGNED_IN === 'true') {
  flutterArgs.push('--dart-define=LIFENEST_PREVIEW_SIGNED_IN=true');
}

for (const name of ['LIFENEST_API_BASE_URL', 'LIFENEST_REALTIME_URL']) {
  const value = process.env[name]?.trim();
  if (value) {
    flutterArgs.push(`--dart-define=${name}=${value}`);
  }
}
const invocation = flutterInvocation(flutterArgs);

console.log(`Starting LifeNest mobile web preview at ${previewUrl}`);
console.log(`Command: ${formatCommand(invocation.command, invocation.args)}`);
console.log('In another terminal, verify it with `npm run check:mobile-web:strict`.');

const child = spawn(invocation.command, invocation.args, {
  cwd: mobileDir,
  stdio: 'inherit',
});

child.on('error', (error) => {
  console.error(error.message);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) {
    console.log(`Flutter web preview stopped by ${signal}.`);
    process.exit(1);
  }

  process.exit(code ?? 0);
});
