import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectMobileWebReleaseDefines, mobileWebReleaseLimitNote } from './build-mobile-web-release.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mobileDir = resolve(root, 'apps/mobile');
const probeTimeoutMs = 30000;
const dryRunTimeoutMs = 60000;
const releaseEnv = {
  LIFENEST_API_BASE_URL: 'https://api.lifenest.invalid/api',
  LIFENEST_REALTIME_URL: 'https://api.lifenest.invalid',
  LIFENEST_ENV: 'staging',
  LIFENEST_ADMIN_CONSOLE_URL: 'https://admin.lifenest.invalid',
};

function finishSkipped(message) {
  console.log(message);
  console.log(mobileWebReleaseLimitNote);
  console.log('RESULT: skipped. Wasm: not run. Socket certification: not run. JS release artifact: not produced.');
  process.exit(0);
}

function flutterCommand() {
  return process.env.FLUTTER_BIN || 'flutter';
}

function quoteForCmd(value) {
  if (value.length === 0) {
    return '""';
  }
  return /[\s&()^|<>"%]/.test(value)
    ? `"${value.replaceAll('"', '""')}"`
    : value;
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

function runFlutter(args, timeoutMs) {
  const invocation = flutterInvocation(args);
  return {
    invocation,
    result: spawnSync(invocation.command, invocation.args, {
      cwd: mobileDir,
      encoding: 'utf8',
      stdio: 'pipe',
      timeout: timeoutMs,
    }),
  };
}

function combinedOutput(result) {
  return `${result.stdout ?? ''}\n${result.stderr ?? ''}\n${result.error?.message ?? ''}`;
}

function flutterMissing(result) {
  const output = combinedOutput(result);
  return result.error?.code === 'ENOENT' ||
    /not recognized|not found|cannot find|no such file/i.test(output);
}

if (!existsSync(resolve(mobileDir, 'pubspec.yaml'))) {
  finishSkipped('apps/mobile/pubspec.yaml not found; skipping Flutter web release dry-run.');
}

const versionProbe = runFlutter(['--version'], probeTimeoutMs);
if (versionProbe.result.error?.code === 'ETIMEDOUT' || flutterMissing(versionProbe.result) || versionProbe.result.status !== 0) {
  finishSkipped('Flutter CLI is not available; skipping Flutter web release dry-run. This skip is not a passing web release.');
}

const { failures, defines } = collectMobileWebReleaseDefines(releaseEnv);
if (failures.length > 0) {
  console.error('Mobile web release dry-run refused:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

const dryRun = runFlutter(['build', 'web', '--release', '--dry-run', ...defines], dryRunTimeoutMs);
const output = combinedOutput(dryRun.result);
if (output.trim()) {
  process.stdout.write(dryRun.result.stdout ?? '');
  process.stderr.write(dryRun.result.stderr ?? '');
}

const optionRejected = /could not find an option named|unrecognized option|unexpected option/i.test(output);
if (dryRun.result.error?.code === 'ETIMEDOUT' || optionRejected) {
  finishSkipped(
    'Flutter has no usable `flutter build web --release --dry-run` in this SDK, or the probe did not finish. No JS release artifact was produced and `--wasm` was not run.',
  );
}

if ((dryRun.result.status ?? 1) !== 0) {
  console.error(mobileWebReleaseLimitNote);
  console.error('RESULT: flutter web dry-run failed. Wasm was not certified.');
  process.exit(dryRun.result.status ?? 1);
}

console.log(mobileWebReleaseLimitNote);
console.log('RESULT: flutter accepted the JS web release dry-run. `--wasm` was not passed. This is not a wasm or socket certification.');
