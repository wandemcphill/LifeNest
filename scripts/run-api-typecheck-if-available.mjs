import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(root, 'apps/api');
const packagePath = resolve(apiDir, 'package.json');
const strict = process.argv.includes('--strict');

function quoteForCmd(value) {
  if (value.length === 0) {
    return '""';
  }

  return /[\s&()^|<>"%]/.test(value)
    ? `"${value.replaceAll('"', '""')}"`
    : value;
}

function npmInvocation(args) {
  if (process.platform !== 'win32') {
    return { command: 'npm', args };
  }

  return {
    command: 'cmd.exe',
    args: ['/d', '/s', '/c', ['npm', ...args].map(quoteForCmd).join(' ')],
  };
}

function finishUnavailable(message) {
  console.log(message);
  process.exit(strict ? 1 : 0);
}

if (!existsSync(packagePath)) {
  finishUnavailable('apps/api/package.json not found; skipping API typecheck.');
}

const apiPackage = JSON.parse(readFileSync(packagePath, 'utf8'));
const typecheckScript = apiPackage.scripts?.typecheck;

if (!typecheckScript) {
  finishUnavailable('apps/api has no typecheck script; skipping API typecheck.');
}

function packageParts(packageName) {
  return packageName.split('/');
}

function packageState(packageName) {
  for (const base of [apiDir, root]) {
    const directory = resolve(base, 'node_modules', ...packageParts(packageName));
    const metadata = resolve(directory, 'package.json');

    if (existsSync(metadata)) {
      return 'ok';
    }

    if (existsSync(directory)) {
      return 'incomplete';
    }
  }

  return 'missing';
}

function packageIssues() {
  const dependencies = {
    ...(apiPackage.dependencies ?? {}),
    ...(apiPackage.devDependencies ?? {}),
  };

  return Object.keys(dependencies)
    .map((name) => ({ name, state: packageState(name) }))
    .filter((dependency) => dependency.state !== 'ok');
}

function formatIssues(issues, limit = 12) {
  const shown = issues.slice(0, limit).map((issue) => `${issue.name} (${issue.state})`);
  if (issues.length > limit) {
    shown.push(`and ${issues.length - limit} more`);
  }

  return shown.join(', ');
}

function splitCommand(command) {
  const parts = [];
  const pattern = /"([^"]*)"|'([^']*)'|[^\s]+/g;
  let match;

  while ((match = pattern.exec(command)) !== null) {
    parts.push(match[1] ?? match[2] ?? match[0]);
  }

  return parts;
}

function findTypeScriptCli() {
  for (const base of [apiDir, root]) {
    const cliPath = resolve(base, 'node_modules/typescript/bin/tsc');
    const implementationPath = resolve(base, 'node_modules/typescript/lib/tsc.js');

    if (existsSync(cliPath) && existsSync(implementationPath)) {
      return cliPath;
    }

    if (existsSync(resolve(base, 'node_modules/typescript'))) {
      return null;
    }
  }

  return null;
}

const issues = packageIssues();
if (issues.length > 0) {
  finishUnavailable(`apps/api dependencies are incomplete; skipping API typecheck. Missing package metadata: ${formatIssues(issues)}.`);
}

if (/\btsc\b/.test(typecheckScript)) {
  const tscPath = findTypeScriptCli();

  if (!tscPath) {
    finishUnavailable('Local TypeScript CLI is missing or incomplete; skipping API typecheck.');
  }

  const scriptParts = splitCommand(typecheckScript);
  const tscIndex = scriptParts.findIndex((part) => part === 'tsc' || part.endsWith('/tsc') || part.endsWith('\\tsc'));
  const tscArgs = tscIndex >= 0 ? scriptParts.slice(tscIndex + 1) : ['-p', 'tsconfig.json', '--noEmit'];

  const result = spawnSync(process.execPath, [tscPath, ...tscArgs], {
    cwd: apiDir,
    stdio: 'inherit',
  });

  process.exit(result.status ?? 1);
}

const npmTypecheck = npmInvocation(['run', 'typecheck']);
const result = spawnSync(npmTypecheck.command, npmTypecheck.args, {
  cwd: apiDir,
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
