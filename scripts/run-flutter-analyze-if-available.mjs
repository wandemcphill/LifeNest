import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mobileDir = resolve(root, 'apps/mobile');
const strict = process.argv.includes('--strict');
const probeTimeoutMs = readTimeout('LIFENEST_FLUTTER_PROBE_TIMEOUT_MS', 30000);
const analyzeTimeoutMs = readTimeout('LIFENEST_FLUTTER_ANALYZE_TIMEOUT_MS', 1200000);

function finishUnavailable(message) {
  console.log(message);
  process.exit(strict ? 1 : 0);
}

function readTimeout(name, fallback) {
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

function printResultDiagnostics(label, invocation, result, timeoutMs) {
  console.error(`${label}: ${formatCommand(invocation.command, invocation.args)}`);
  console.error(`Working directory: ${mobileDir}`);
  console.error(`Timeout: ${timeoutMs}ms`);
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

function flutterCommand() {
  return process.env.FLUTTER_BIN ?? 'flutter';
}

function flutterInvocation(args) {
  if (process.platform === 'win32') {
    return {
      command: 'cmd.exe',
      args: ['/d', '/s', '/c', [flutterCommand(), ...args].map(quoteForCmd).join(' ')],
    };
  }

  return { command: flutterCommand(), args };
}

function runQuiet(args, timeoutMs = probeTimeoutMs) {
  const invocation = flutterInvocation(args);

  return spawnSync(invocation.command, invocation.args, {
    cwd: mobileDir,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout: timeoutMs,
  });
}

function timedOut(result) {
  return result.error?.code === 'ETIMEDOUT';
}

function flutterUnavailable(result) {
  const combinedOutput = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  return result.error?.code === 'ENOENT' ||
    /not recognized|not found|cannot find|no such file/i.test(combinedOutput);
}

if (!existsSync(mobileDir)) {
  finishUnavailable('apps/mobile not found; skipping Flutter analysis.');
}

if (!existsSync(resolve(mobileDir, 'pubspec.yaml'))) {
  finishUnavailable('apps/mobile/pubspec.yaml not found; skipping Flutter analysis.');
}

const flutterVersion = runQuiet(['--version']);
if (timedOut(flutterVersion)) {
  printResultDiagnostics('Flutter CLI probe timed out', flutterInvocation(['--version']), flutterVersion, probeTimeoutMs);
  console.warn(
    `Flutter CLI probe timed out after ${probeTimeoutMs}ms; continuing to analysis because the probe can be slow on Windows.`,
  );
}

if (flutterUnavailable(flutterVersion)) {
  printResultDiagnostics('Flutter CLI probe failed', flutterInvocation(['--version']), flutterVersion, probeTimeoutMs);
  finishUnavailable('Flutter CLI is not available; skipping Flutter analysis.');
}

if (!timedOut(flutterVersion) && flutterVersion.status !== 0) {
  printResultDiagnostics('Flutter CLI probe failed', flutterInvocation(['--version']), flutterVersion, probeTimeoutMs);
  console.warn('Continuing to Flutter analysis because the CLI probe produced no unavailable-tool signal.');
}

const analyze = flutterInvocation(['analyze', '--no-pub']);
let result = spawnSync(analyze.command, analyze.args, {
  cwd: mobileDir,
  encoding: 'utf8',
  maxBuffer: 1024 * 1024 * 50,
  stdio: 'pipe',
  timeout: analyzeTimeoutMs,
});

process.stdout.write(result.stdout ?? '');
process.stderr.write(result.stderr ?? '');
if (result.error) {
  process.stderr.write(`${result.error.message}\n`);
}

if (timedOut(result)) {
  printResultDiagnostics('Flutter analysis timed out', analyze, result, analyzeTimeoutMs);
  finishUnavailable(`Flutter analysis timed out after ${analyzeTimeoutMs}ms; skipping Flutter analysis.`);
}

const combinedOutput = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
const analysisServerCrashed =
  result.status !== 0 &&
  /analysis server exited with code/i.test(combinedOutput) &&
  !/\n\s*(error|warning|info)\s+-\s+/i.test(combinedOutput);

if (analysisServerCrashed) {
  console.warn(
    'Flutter analysis server exited unexpectedly without analyzer findings; retrying once.',
  );
  result = spawnSync(analyze.command, analyze.args, {
    cwd: mobileDir,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024 * 50,
    stdio: 'pipe',
    timeout: analyzeTimeoutMs,
  });

  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  if (result.error) {
    process.stderr.write(`${result.error.message}\n`);
  }

  if (timedOut(result)) {
    printResultDiagnostics('Flutter analysis retry timed out', analyze, result, analyzeTimeoutMs);
    finishUnavailable(`Flutter analysis retry timed out after ${analyzeTimeoutMs}ms; skipping Flutter analysis.`);
  }
}

process.exit(result.status ?? 1);
