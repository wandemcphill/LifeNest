import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const strict = process.argv.includes('--strict');
const composeTargets = [
  {
    file: 'docker-compose.yml',
    envFile: undefined,
  },
  {
    file: 'docker-compose.staging.yml',
    envFile: '.env.staging.example',
  },
  {
    file: 'docker-compose.certification.yml',
    envFile: '.env.certification.example',
  },
];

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

for (const target of composeTargets) {
  if (!existsSync(resolve(root, target.file))) {
    console.error(`${target.file} not found; Compose validation cannot run.`);
    process.exit(1);
  }
  if (target.envFile && !existsSync(resolve(root, target.envFile))) {
    console.error(`${target.envFile} not found; Compose validation cannot run.`);
    process.exit(1);
  }
}

const dockerVersion = runQuiet('docker', ['--version']);
if (dockerVersion.status !== 0) {
  finishUnavailable('Docker CLI is not available; skipping docker compose config validation.');
}

const composePlugin = runQuiet('docker', ['compose', 'version']);
let command = 'docker';
let baseArgs = ['compose'];

if (composePlugin.status !== 0) {
  const legacyCompose = runQuiet('docker-compose', ['--version']);
  if (legacyCompose.status !== 0) {
    finishUnavailable('Docker Compose is not available; skipping compose config validation.');
  }

  command = 'docker-compose';
  baseArgs = [];
}

for (const target of composeTargets) {
  const args = [
    ...baseArgs,
    ...(target.envFile ? ['--env-file', target.envFile] : []),
    '-f',
    target.file,
    'config',
    '--quiet',
  ];

  const result = spawnSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: 'pipe',
  });

  if (result.status !== 0) {
    console.error(`Docker Compose config validation failed for ${target.file}:`);
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
    if (output) {
      console.error(output);
    }
    process.exit(result.status ?? 1);
  }

  console.log(`Docker Compose config validation passed for ${target.file}.`);
}
