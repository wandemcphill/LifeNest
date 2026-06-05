import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(root, 'apps/api');
const mobileDir = resolve(root, 'apps/mobile');
const strict = process.argv.includes('--strict');
const probeTimeoutMs = readTimeout('LIFENEST_DEPENDENCY_PROBE_TIMEOUT_MS', 30000);

const ok = [];
const warnings = [];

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

function readJson(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    return null;
  }

  return JSON.parse(readFileSync(absolutePath, 'utf8'));
}

function quoteForCmd(value) {
  if (value.length === 0) {
    return '""';
  }

  return /[\s&()^|<>"%]/.test(value)
    ? `"${value.replaceAll('"', '""')}"`
    : value;
}

function runQuiet(command, args, cwd = root, timeout = probeTimeoutMs) {
  if (command === 'npm' && process.env.npm_execpath) {
    return spawnSync(process.execPath, [process.env.npm_execpath, ...args], {
      cwd,
      encoding: 'utf8',
      stdio: 'pipe',
      timeout,
    });
  }

  if (command === 'npm' && process.platform === 'win32') {
    return spawnSync('cmd.exe', ['/d', '/s', '/c', ['npm', ...args].map(quoteForCmd).join(' ')], {
      cwd,
      encoding: 'utf8',
      stdio: 'pipe',
      timeout,
    });
  }

  return spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    stdio: 'pipe',
    timeout,
  });
}

function runFlutterQuiet(args, cwd = mobileDir) {
  const command = process.env.FLUTTER_BIN ?? 'flutter';
  if (process.platform === 'win32') {
    return spawnSync('cmd.exe', ['/d', '/s', '/c', [command, ...args].map(quoteForCmd).join(' ')], {
      cwd,
      encoding: 'utf8',
      stdio: 'pipe',
      timeout: probeTimeoutMs,
    });
  }

  return runQuiet(command, args, cwd);
}

function timedOut(result) {
  return result.error?.code === 'ETIMEDOUT';
}

function flutterUnavailable(result) {
  const combinedOutput = `${result.stdout ?? ''}\n${result.stderr ?? ''}`;
  return result.error?.code === 'ENOENT' ||
    /not recognized|not found|cannot find|no such file/i.test(combinedOutput);
}

function packageParts(packageName) {
  return packageName.split('/');
}

function packageState(packageName, bases) {
  for (const base of bases) {
    const directory = resolve(base, 'node_modules', ...packageParts(packageName));
    const metadata = resolve(directory, 'package.json');

    if (existsSync(metadata)) {
      return { state: 'ok', path: metadata };
    }

    if (existsSync(directory)) {
      return { state: 'incomplete', path: directory };
    }
  }

  return { state: 'missing', path: null };
}

function listPackageIssues(packageJson, bases) {
  const dependencies = {
    ...(packageJson?.dependencies ?? {}),
    ...(packageJson?.devDependencies ?? {}),
  };

  return Object.keys(dependencies)
    .map((name) => ({ name, ...packageState(name, bases) }))
    .filter((dependency) => dependency.state !== 'ok');
}

function formatPackageIssues(issues, limit = 12) {
  const shown = issues.slice(0, limit).map((issue) => `${issue.name} (${issue.state})`);
  if (issues.length > limit) {
    shown.push(`and ${issues.length - limit} more`);
  }

  return shown.join(', ');
}

function typeScriptCliState(bases) {
  for (const base of bases) {
    const packageDir = resolve(base, 'node_modules/typescript');
    const cliPath = resolve(packageDir, 'bin/tsc');
    const implementationPath = resolve(packageDir, 'lib/tsc.js');

    if (existsSync(cliPath) && existsSync(implementationPath)) {
      return { state: 'ok', path: cliPath };
    }

    if (existsSync(packageDir) || existsSync(cliPath) || existsSync(implementationPath)) {
      return { state: 'incomplete', path: packageDir };
    }
  }

  return { state: 'missing', path: null };
}

const nodeResult = runQuiet('node', ['--version']);
if (nodeResult.status === 0) {
  ok.push(`Node available: ${nodeResult.stdout.trim()}`);
} else {
  warnings.push('Node is not available on PATH; local Node checks cannot run.');
}

const npmResult = runQuiet('npm', ['--version']);
if (npmResult.status === 0) {
  ok.push(`npm available: ${npmResult.stdout.trim()}`);
} else {
  warnings.push('npm is not available on PATH; workspace scripts cannot run.');
}

if (existsSync(resolve(root, 'node_modules/.bin'))) {
  ok.push('node_modules/.bin is present.');
} else {
  warnings.push('node_modules/.bin is missing; wrappers avoid relying on package manager shims.');
}

const rootPackage = readJson('package.json');
const rootIssues = listPackageIssues(rootPackage, [root]);
if (rootIssues.length === 0) {
  ok.push('Root package metadata is present for declared dependencies.');
} else {
  warnings.push(`Root dependencies are incomplete: ${formatPackageIssues(rootIssues)}.`);
}

const apiPackage = readJson('apps/api/package.json');
if (!apiPackage) {
  warnings.push('apps/api/package.json is missing; API dependency checks are skipped.');
} else {
  const apiIssues = listPackageIssues(apiPackage, [apiDir, root]);
  if (apiIssues.length === 0) {
    ok.push('API package metadata is present for declared dependencies.');
  } else {
    warnings.push(`API dependencies are incomplete: ${formatPackageIssues(apiIssues)}.`);
  }
}

const tsState = typeScriptCliState([apiDir, root]);
if (tsState.state === 'ok') {
  ok.push(`TypeScript CLI is usable at ${tsState.path}.`);
} else {
  warnings.push(`TypeScript CLI is ${tsState.state}; contract/API type checks will skip until it is restored.`);
}

const dockerResult = runQuiet('docker', ['--version']);
if (dockerResult.status === 0) {
  ok.push(`Docker CLI available: ${dockerResult.stdout.trim()}`);

  const composePlugin = runQuiet('docker', ['compose', 'version']);
  const legacyCompose = composePlugin.status === 0 ? null : runQuiet('docker-compose', ['--version']);
  if (composePlugin.status === 0) {
    ok.push(`Docker Compose plugin available: ${composePlugin.stdout.trim()}`);
  } else if (legacyCompose?.status === 0) {
    ok.push(`Legacy docker-compose available: ${legacyCompose.stdout.trim()}`);
  } else {
    warnings.push('Docker is installed, but Docker Compose was not found; Compose validation will skip.');
  }
} else {
  warnings.push('Docker CLI is not available; Compose validation and local service startup are skipped.');
}

if (process.env.LIFENEST_DEPS_SKIP_FLUTTER_PROBE === '1') {
  ok.push('Flutter CLI probe skipped; Flutter wrappers perform their own advisory probe before analyzer/tests.');
} else if (existsSync(resolve(mobileDir, 'pubspec.yaml'))) {
  const flutterResult = runFlutterQuiet(['--version'], mobileDir);
  if (timedOut(flutterResult)) {
    warnings.push(
      `Flutter CLI probe timed out after ${probeTimeoutMs}ms; Flutter wrappers continue to analyzer/tests when package configuration exists.`,
    );
  } else if (flutterResult.status === 0) {
    ok.push('Flutter CLI is available for apps/mobile.');
  } else if (flutterUnavailable(flutterResult)) {
    warnings.push('apps/mobile/pubspec.yaml exists, but Flutter CLI is not available; Flutter wrapper checks will skip or fail in strict mode.');
  } else {
    warnings.push('Flutter CLI probe returned a non-zero status without an unavailable-tool signal; wrapper checks will attempt analyzer/tests directly.');
  }
} else {
  warnings.push('apps/mobile/pubspec.yaml is missing; Flutter analysis is skipped until the manifest exists.');
}

console.log('LifeNest dependency health');
for (const line of ok) {
  console.log(`OK  - ${line}`);
}

if (warnings.length > 0) {
  console.log('WARN');
  for (const warning of warnings) {
    console.log(`WARN - ${warning}`);
  }
} else {
  console.log('OK  - No dependency health warnings.');
}

if (strict && warnings.length > 0) {
  process.exit(1);
}
