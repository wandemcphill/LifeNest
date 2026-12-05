import { spawnSync } from 'node:child_process';
import { dirname, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mobileDir = resolve(root, 'apps/mobile');
const requiredReleaseEnv = ['LIFENEST_API_BASE_URL', 'LIFENEST_REALTIME_URL', 'LIFENEST_ENV'];
const loopbackHosts = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

export const mobileWebReleaseLimitNote =
  'Known limit: wasm readiness is not green. apps/mobile/lib/core/network/api_transport_web.dart uses dart:html, and socket_io_client blocks a wasm build. An env check, a skipped Flutter CLI, or a JS dry-run probe is not a wasm or socket certification.';

export function collectMobileWebReleaseDefines(env = process.env) {
  const failures = [];
  const defines = [];

  for (const name of requiredReleaseEnv) {
    const value = readEnv(env, name);
    if (!value) {
      failures.push(`${name} is required for a mobile web release build`);
      continue;
    }
    if (name !== 'LIFENEST_ENV') {
      const reason = rejectReleaseUrl(name, value);
      if (reason) {
        failures.push(reason);
        continue;
      }
    }
    defines.push(dartDefine(name, value));
  }

  const adminName = 'LIFENEST_ADMIN_CONSOLE_URL';
  const adminUrl = readEnv(env, adminName);
  if (adminUrl) {
    const reason = rejectReleaseUrl(adminName, adminUrl);
    if (reason) {
      failures.push(reason);
    } else {
      defines.push(dartDefine(adminName, adminUrl));
    }
  }

  return { failures, defines };
}

function readEnv(env, name) {
  const value = env[name];
  return typeof value === 'string' ? value.trim() : '';
}

function dartDefine(name, value) {
  return `--dart-define=${name}=${value}`;
}

function rejectReleaseUrl(name, value) {
  if (/\s/.test(value)) {
    return `${name} must be an absolute http(s) URL without whitespace`;
  }

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return `${name} must be an absolute http(s) URL`;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return `${name} must use http or https`;
  }

  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || loopbackHosts.has(host) || host.endsWith('.localhost')) {
    return `${name} must not use a loopback host for a release build`;
  }

  return '';
}

function runEnvSelfCheck() {
  const publicEnv = {
    LIFENEST_API_BASE_URL: 'https://api.lifenest.invalid/api',
    LIFENEST_REALTIME_URL: 'https://api.lifenest.invalid',
    LIFENEST_ENV: 'staging',
  };
  const cases = [
    {
      name: 'missing release env',
      env: {},
      failureIncludes: requiredReleaseEnv,
    },
    {
      name: 'blank release env',
      env: {
        LIFENEST_API_BASE_URL: ' ',
        LIFENEST_REALTIME_URL: '\n',
        LIFENEST_ENV: '\t',
      },
      failureIncludes: requiredReleaseEnv,
    },
    {
      name: 'loopback api',
      env: { ...publicEnv, LIFENEST_API_BASE_URL: 'http://127.0.0.1:3000/api' },
      failureIncludes: ['LIFENEST_API_BASE_URL must not use a loopback host'],
    },
    {
      name: 'loopback realtime',
      env: { ...publicEnv, LIFENEST_REALTIME_URL: 'http://localhost:3000' },
      failureIncludes: ['LIFENEST_REALTIME_URL must not use a loopback host'],
    },
    {
      name: 'loopback admin console',
      env: { ...publicEnv, LIFENEST_ADMIN_CONSOLE_URL: 'http://[::1]:3010' },
      failureIncludes: ['LIFENEST_ADMIN_CONSOLE_URL must not use a loopback host'],
    },
    {
      name: 'public release defines',
      env: publicEnv,
      defineIncludes: [
        '--dart-define=LIFENEST_API_BASE_URL=https://api.lifenest.invalid/api',
        '--dart-define=LIFENEST_REALTIME_URL=https://api.lifenest.invalid',
        '--dart-define=LIFENEST_ENV=staging',
      ],
      defineExcludes: ['LIFENEST_ADMIN_CONSOLE_URL'],
    },
    {
      name: 'admin console define when set',
      env: { ...publicEnv, LIFENEST_ADMIN_CONSOLE_URL: 'https://admin.lifenest.invalid' },
      defineIncludes: ['--dart-define=LIFENEST_ADMIN_CONSOLE_URL=https://admin.lifenest.invalid'],
    },
  ];

  const problems = [];
  for (const testCase of cases) {
    const result = collectMobileWebReleaseDefines(testCase.env);
    if (testCase.failureIncludes) {
      if (result.failures.length === 0) {
        problems.push(`${testCase.name}: expected failure`);
      }
      for (const fragment of testCase.failureIncludes) {
        if (!result.failures.some((failure) => failure.includes(fragment))) {
          problems.push(`${testCase.name}: missing failure fragment ${fragment}`);
        }
      }
    } else if (result.failures.length > 0) {
      problems.push(`${testCase.name}: ${result.failures.join('; ')}`);
    }

    for (const fragment of testCase.defineIncludes ?? []) {
      if (!result.defines.includes(fragment)) {
        problems.push(`${testCase.name}: missing define ${fragment}`);
      }
    }
    for (const fragment of testCase.defineExcludes ?? []) {
      if (result.defines.some((define) => define.includes(fragment))) {
        problems.push(`${testCase.name}: unexpected define ${fragment}`);
      }
    }
  }

  if (problems.length > 0) {
    console.error('Mobile web release env check failed:');
    for (const problem of problems) {
      console.error(`- ${problem}`);
    }
    process.exit(1);
  }

  console.log('Mobile web release env check passed.');
  console.log(mobileWebReleaseLimitNote);
  console.log('RESULT: env-check-only. Wasm: not run. Socket certification: not run. JS release artifact: not produced.');
}

function invokedDirectly() {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  const expected = normalize(fileURLToPath(import.meta.url));
  const actual = normalize(resolve(entry));
  return process.platform === 'win32'
    ? expected.toLowerCase() === actual.toLowerCase()
    : expected === actual;
}

function buildRelease() {
  const { failures, defines } = collectMobileWebReleaseDefines(process.env);
  if (failures.length > 0) {
    console.error('Mobile web release build refused:');
    for (const failure of failures) {
      console.error(`- ${failure}`);
    }
    process.exit(1);
  }

  const flutterBin = process.env.FLUTTER_BIN || 'flutter';
  const result = spawnSync(
    flutterBin,
    ['build', 'web', '--release', ...defines],
    {
      cwd: mobileDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    },
  );

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }

  process.exit(result.status ?? 1);
}

if (invokedDirectly()) {
  if (process.argv.includes('--check-env')) {
    runEnvSelfCheck();
  } else {
    buildRelease();
  }
}
