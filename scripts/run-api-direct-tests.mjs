import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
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

// Two spec dialects coexist in this suite:
//   * "native" strip-types specs use explicit `.ts` relative import specifiers
//     (required by Node's native type stripping) and run directly under
//     `node --test`. They may use non-erasable-free syntax only.
//   * "compiled" specs use `import x = require(...)` + Module._load stubs to
//     import decorator-bearing Nest providers, and must be compiled by tsc
//     first (the `.ts` specifiers above are a hard tsc error: TS5097).
// Routing each dialect to the runner that can execute it keeps a single
// `check:api:direct` command green across both.
const NATIVE_TS_IMPORT = /(?:from|import|require)\s*\(?\s*['"]\.[^'"]*\.ts['"]/;

function isNativeStripTypesSpec(file) {
  try {
    return NATIVE_TS_IMPORT.test(readFileSync(file, 'utf8'));
  } catch {
    return false;
  }
}

const baseTestEnv = (extraNodePath) => {
  const apiNodeModules = resolve(apiDir, 'node_modules');
  const nodePath = [apiNodeModules, extraNodePath, process.env.NODE_PATH]
    .filter(Boolean)
    .join(delimiter);
  return {
    ...process.env,
    JWT_SECRET: process.env.JWT_SECRET ?? 'api-direct-test-jwt-secret',
    NODE_PATH: nodePath,
  };
};

const allTestFiles = collectTestFiles(testDir);

if (allTestFiles.length === 0) {
  console.log('No API direct specs found; skipping.');
  process.exit(0);
}

const nativeTests = allTestFiles.filter(isNativeStripTypesSpec);
const compiledTestSources = allTestFiles.filter((file) => !isNativeStripTypesSpec(file));

let failureStatus = 0;

// ---- compiled (tsc) specs --------------------------------------------------
if (compiledTestSources.length > 0) {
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
      '--ignoreDeprecations',
      '6.0',
      '--noImplicitAny',
      'false',
      '--strictNullChecks',
      'false',
      '--strictPropertyInitialization',
      'false',
      '--types',
      'node',
      '--rootDir',
      apiDir,
      '--outDir',
      outDir,
      ...compiledTestSources,
    ],
    {
      cwd: root,
      stdio: 'inherit',
    },
  );

  if (compile.status !== 0) {
    process.exit(compile.status ?? 1);
  }

  const compiledTests = compiledTestSources.map(compiledPath);
  const missingCompiledTests = compiledTests.filter((file) => !existsSync(file));

  if (missingCompiledTests.length > 0) {
    finish(`Compiled API direct specs were not found: ${missingCompiledTests.join(', ')}`);
  }

  console.log(`\n[api-direct] running ${compiledTests.length} compiled spec(s)...`);
  const result = spawnSync(process.execPath, ['--test', ...compiledTests], {
    cwd: root,
    env: baseTestEnv(),
    stdio: 'inherit',
  });
  failureStatus = failureStatus || (result.status ?? 1);
}

// ---- native strip-types specs ----------------------------------------------
if (nativeTests.length > 0) {
  console.log(`\n[api-direct] running ${nativeTests.length} native strip-types spec(s)...`);
  const result = spawnSync(process.execPath, ['--test', ...nativeTests], {
    cwd: root,
    env: baseTestEnv(),
    stdio: 'inherit',
  });
  failureStatus = failureStatus || (result.status ?? 1);
}

process.exit(failureStatus);
