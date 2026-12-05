import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const mobileDir = resolve(root, 'apps/mobile');
const flutterBin = process.env.FLUTTER_BIN || 'flutter';

const defines = [];
for (const name of ['LIFENEST_API_BASE_URL', 'LIFENEST_REALTIME_URL', 'LIFENEST_ENV']) {
  const value = process.env[name];
  if (value && value.trim()) {
    defines.push(`--dart-define=${name}=${value.trim()}`);
  }
}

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
