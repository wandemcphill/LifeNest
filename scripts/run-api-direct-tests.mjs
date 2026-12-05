import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { delimiter, dirname, extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(root, 'apps/api');
const testDir = resolve(apiDir, 'test');
const outDir = resolve(root, '.tmp/api-direct-tests');

function finish(message, status = 1) {
  console.error(message);
  process.exit(status);
}

function findTypeScriptCli() {
  for (const base of [apiDir, root]) {
    const cliPath = resolve(base, 'node_modules/typescript/bin/tsc');
    const implementationPath = resolve(base, 'node_modules/typescript/lib/tsc.js');

    if (existsSync(cliPath) && existsSync(implementationPath)) {
      return cliPath;
    }
  }

  return undefined;
}

function collectTestFiles(directory) {
  if (!existsSync(directory)) {
    return [];
  }

  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = resolve(directory, entry.name);

    if (entry.isDirectory()) {
      return collectTestFiles(fullPath);
    }

    if (entry.isFile() && entry.name.endsWith('.spec.ts')) {
      return [fullPath];
    }

    return [];
  });
}

function compiledPath(sourceFile) {
  const relativePath = relative(apiDir, sourceFile);
  return resolve(outDir, relativePath.slice(0, -extname(relativePath).length) + '.js');
}

const requestedFilter = process.env.API_DIRECT_TEST_FILTER?.trim();
const allTestFiles = collectTestFiles(testDir);
const testFiles = requestedFilter
  ? allTestFiles.filter((file) => file.endsWith(requestedFilter))
  : allTestFiles;

if (requestedFilter && testFiles.length === 0) {
  finish(`No API direct spec matched API_DIRECT_TEST_FILTER=${requestedFilter}`);
}

if (testFiles.length === 0) {
  console.log('No API direct specs found; skipping.');
  process.exit(0);
}

const tscPath = findTypeScriptCli();

if (!tscPath) {
  finish('Local TypeScript CLI is missing; cannot run API direct specs.');
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const compile = spawnSync(
  process.execPath,
  [
    tscPath,
    '--pretty',
    'false',
    '--target',
    'ES2022',
    '--module',
    'CommonJS',
    '--moduleResolution',
    'Node',
    '--experimentalDecorators',
    'true',
    '--emitDecoratorMetadata',
    'true',
    '--esModuleInterop',
    'true',
    '--skipLibCheck',
    'true',
    '--types',
    'node',
    '--rootDir',
    apiDir,
    '--outDir',
    outDir,
    ...testFiles,
  ],
  {
    cwd: root,
    stdio: 'inherit',
  },
);

if (compile.status !== 0) {
  process.exit(compile.status ?? 1);
}

const compiledTests = testFiles.map(compiledPath);
const missingCompiledTests = compiledTests.filter((file) => !existsSync(file));

if (missingCompiledTests.length > 0) {
  finish(`Compiled API direct specs were not found: ${missingCompiledTests.join(', ')}`);
}

const apiNodeModules = resolve(apiDir, 'node_modules');
const nodePath = [apiNodeModules, process.env.NODE_PATH].filter(Boolean).join(delimiter);

const result = spawnSync(process.execPath, ['--test', ...compiledTests], {
  cwd: root,
  env: {
    ...process.env,
    NODE_PATH: nodePath,
  },
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
