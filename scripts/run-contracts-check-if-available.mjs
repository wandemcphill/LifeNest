import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contractsDir = resolve(root, 'packages/contracts');
const strict = process.argv.includes('--strict');

function finishUnavailable(message) {
  console.log(message);
  process.exit(strict ? 1 : 0);
}

function findTypeScriptCli() {
  for (const base of [contractsDir, root]) {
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

if (!existsSync(resolve(contractsDir, 'package.json'))) {
  finishUnavailable('packages/contracts/package.json not found; skipping contracts typecheck.');
}

if (!existsSync(resolve(contractsDir, 'tsconfig.json'))) {
  finishUnavailable('packages/contracts/tsconfig.json not found; skipping contracts typecheck.');
}

const tscPath = findTypeScriptCli();
if (!tscPath) {
  finishUnavailable('Local TypeScript CLI is missing or incomplete; skipping contracts typecheck.');
}

const result = spawnSync(process.execPath, [tscPath, '-p', 'tsconfig.json', '--noEmit'], {
  cwd: contractsDir,
  stdio: 'inherit',
});

process.exit(result.status ?? 1);
