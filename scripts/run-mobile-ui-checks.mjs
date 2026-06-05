import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mobileDir = resolve(root, 'apps/mobile');
const strict = process.argv.includes('--strict');
const updateGoldens = process.argv.includes('--update-goldens');
const probeTimeoutMs = readTimeout('LIFENEST_FLUTTER_PROBE_TIMEOUT_MS', 30000);
const pubGetTimeoutMs = readTimeout('LIFENEST_FLUTTER_PUB_GET_TIMEOUT_MS', 180000);
const analyzeTimeoutMs = readTimeout('LIFENEST_FLUTTER_ANALYZE_TIMEOUT_MS', 1200000);
const testTimeoutMs = readTimeout('LIFENEST_FLUTTER_TEST_TIMEOUT_MS', 900000);
const testReporter = process.env.LIFENEST_FLUTTER_TEST_REPORTER ?? 'expanded';
const outputTailLimit = 1024 * 32;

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

function quoteForCmd(value) {
  if (value.length === 0) {
    return '""';
  }

  return /[\s&()^|<>"%]/.test(value)
    ? `"${value.replaceAll('"', '""')}"`
    : value;
}

function appendTail(current, chunk) {
  const next = current + chunk;
  return next.length > outputTailLimit ? next.slice(-outputTailLimit) : next;
}

function formatDuration(timeoutMs) {
  return `${Math.round(timeoutMs / 1000)}s`;
}

function formatCommand(command, args) {
  return [command, ...args].map((value) =>
    /\s/.test(value) ? `"${value.replaceAll('"', '\\"')}"` : value,
  ).join(' ');
}

function printCapturedTail(result) {
  const stdout = result.stdout?.trim();
  const stderr = result.stderr?.trim();

  if (stdout) {
    console.error('\nCaptured stdout tail:');
    console.error(stdout);
  }

  if (stderr) {
    console.error('\nCaptured stderr tail:');
    console.error(stderr);
  }
}

function killProcessTree(child) {
  if (!child.pid) {
    return;
  }

  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], {
      stdio: 'ignore',
      windowsHide: true,
    });
    return;
  }

  child.kill('SIGTERM');
}

function runProcess(command, args, { label, quiet = false, timeoutMs }) {
  return new Promise((resolveResult) => {
    const child = spawn(command, args, {
      cwd: mobileDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let settled = false;
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let error = null;

    const finish = (status, signal) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timer);
      resolveResult({
        args,
        command,
        cwd: mobileDir,
        error,
        label,
        signal,
        status,
        stderr,
        stdout,
        timedOut,
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killProcessTree(child);
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      const text = chunk.toString();
      stdout = appendTail(stdout, text);
      if (!quiet) {
        process.stdout.write(text);
      }
    });

    child.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      stderr = appendTail(stderr, text);
      if (!quiet) {
        process.stderr.write(text);
      }
    });

    child.on('error', (spawnError) => {
      error = spawnError;
    });

    child.on('close', finish);
  });
}

function failed(result) {
  return result.timedOut || result.error || result.status !== 0;
}

function flutterUnavailable(result) {
  const combinedOutput = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  return result.error?.code === 'ENOENT' ||
    /not recognized|not found|cannot find|no such file/i.test(combinedOutput);
}

function analysisServerCrashed(result) {
  const combinedOutput = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  return result.status !== 0 &&
    /analysis server exited with code/i.test(combinedOutput) &&
    !/\n\s*(error|warning|info)\s+-\s+/i.test(combinedOutput);
}

function reportFailure(result, timeoutMs) {
  if (result.timedOut) {
    console.error(`\n${result.label} timed out after ${formatDuration(timeoutMs)}.`);
  } else if (result.error) {
    console.error(`\n${result.label} failed to start: ${result.error.message}`);
  } else {
    const detail = result.signal
      ? `signal ${result.signal}`
      : `exit code ${result.status ?? 1}`;
    console.error(`\n${result.label} failed with ${detail}.`);
  }

  console.error(`Command: ${formatCommand(result.command, result.args)}`);
  console.error(`Working directory: ${result.cwd}`);
  console.error(
    'Timeout knobs: LIFENEST_FLUTTER_PROBE_TIMEOUT_MS, LIFENEST_FLUTTER_PUB_GET_TIMEOUT_MS, LIFENEST_FLUTTER_ANALYZE_TIMEOUT_MS, LIFENEST_FLUTTER_TEST_TIMEOUT_MS.',
  );
  printCapturedTail(result);
}

async function runFlutter(label, args, {
  allowFailure = false,
  retryAnalyzerCrash = false,
  timeoutMs,
}) {
  const invocation = flutterInvocation(args);
  console.log(`\n> ${label}`);

  let result = await runProcess(invocation.command, invocation.args, {
    label,
    timeoutMs,
  });

  if (retryAnalyzerCrash && analysisServerCrashed(result)) {
    console.warn(
      'Flutter analysis server exited unexpectedly without analyzer findings; retrying once.',
    );
    result = await runProcess(invocation.command, invocation.args, {
      label: `${label} retry`,
      timeoutMs,
    });
  }

  if (failed(result)) {
    reportFailure(result, timeoutMs);
    if (!allowFailure) {
      process.exit(result.status ?? 1);
    }
  }

  return result;
}

if (!existsSync(mobileDir)) {
  finishUnavailable('apps/mobile not found; skipping mobile UI checks.');
}

if (!existsSync(resolve(mobileDir, 'pubspec.yaml'))) {
  finishUnavailable(
    'apps/mobile/pubspec.yaml not found; skipping mobile UI checks.',
  );
}

const versionInvocation = flutterInvocation(['--version']);
const versionProbe = await runProcess(versionInvocation.command, versionInvocation.args, {
  label: 'flutter --version',
  quiet: true,
  timeoutMs: probeTimeoutMs,
});

if (versionProbe.timedOut) {
  reportFailure(versionProbe, probeTimeoutMs);
  console.warn(
    `Flutter CLI probe timed out after ${formatDuration(probeTimeoutMs)}; continuing because the probe can be slow on Windows.`,
  );
}

if (flutterUnavailable(versionProbe)) {
  reportFailure(versionProbe, probeTimeoutMs);
  finishUnavailable('Flutter CLI is not available; skipping mobile UI checks.');
}

if (!versionProbe.timedOut && failed(versionProbe)) {
  reportFailure(versionProbe, probeTimeoutMs);
  console.warn('Continuing to mobile UI checks because the CLI probe produced no unavailable-tool signal.');
}

const pubGetResult = await runFlutter('flutter pub get', ['pub', 'get'], {
  allowFailure: !strict,
  timeoutMs: pubGetTimeoutMs,
});
if (failed(pubGetResult)) {
  const packageConfigPath = resolve(mobileDir, '.dart_tool/package_config.json');
  if (!existsSync(packageConfigPath)) {
    console.error(
      `Existing package configuration was not found at ${packageConfigPath}; cannot continue after pub get failure.`,
    );
    process.exit(pubGetResult.status ?? 1);
  }

  console.warn(
    `Continuing with existing Flutter package configuration at ${packageConfigPath}.`,
  );
}
await runFlutter('flutter analyze --no-pub', ['analyze', '--no-pub'], {
  retryAnalyzerCrash: true,
  timeoutMs: analyzeTimeoutMs,
});

const testArgs = ['test', '--no-pub', '--reporter', testReporter];
if (updateGoldens) {
  testArgs.push('--update-goldens');
}

await runFlutter(`flutter ${testArgs.join(' ')}`, testArgs, {
  timeoutMs: testTimeoutMs,
});

console.log('\nLifeNest mobile UI checks passed.');
