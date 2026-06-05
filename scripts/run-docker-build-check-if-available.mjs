import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const strict = process.argv.includes('--strict');
const targets = process.argv.includes('--all')
  ? ['api', 'worker', 'turbulence-runner']
  : ['api', 'worker'];

function runQuiet(command, args) {
  return spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: 'pipe',
  });
}

function finishUnavailable(message) {
  console.log(message);
  process.exit(strict ? 1 : 0);
}

const dockerVersion = runQuiet('docker', ['--version']);
if (dockerVersion.status !== 0) {
  finishUnavailable('Docker CLI is not available; skipping Docker build validation.');
}

for (const target of targets) {
  const result = spawnSync(
    'docker',
    [
      'build',
      '-f',
      'infrastructure/docker/api.Dockerfile',
      '--target',
      target,
      '-t',
      `lifenest-${target}:ci-check`,
      '.',
    ],
    {
      cwd: root,
      encoding: 'utf8',
      stdio: 'pipe',
    },
  );

  if (result.status !== 0) {
    console.error(`Docker build validation failed for target ${target}:`);
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
    if (output) {
      console.error(output);
    }
    process.exit(result.status ?? 1);
  }

  console.log(`Docker build validation passed for target ${target}.`);
}
