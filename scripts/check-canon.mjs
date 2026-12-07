import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const word = (...parts) => parts.join('');
const forbiddenTerms = [
  word('Flutter', 'wave'),
  word('Her', 'Nest'),
  word('her', 'nest'),
  word('g', 'ift', 'ing'),
  word('g', 'ift'),
  word('g', 'ift', 's'),
  word('g', 'ift', 'ed'),
  word('jwt', '-token'),
  word('demo', '-token'),
  word('super', '-secret'),
  word('lifenest', '-secret'),
].map((term) => new RegExp(`\\b${term}\\b`, 'i'));
const scannedExtensions = new Set([
  '.ts',
  '.tsx',
  '.dart',
  '.md',
  '.json',
  '.yml',
  '.yaml',
  '.prisma',
  '.tf',
  '.js',
  '.mjs',
]);
const ignoredSegments = new Set(['.git', 'node_modules', 'dist', 'build', '.dart_tool']);

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);

  if (!existsSync(absolutePath)) {
    failures.push(`Missing required file: ${relativePath}`);
    return '';
  }

  return readFileSync(absolutePath, 'utf8');
}

function requireMatch(relativePath, content, pattern, message) {
  if (!pattern.test(content)) {
    failures.push(`${relativePath}: ${message}`);
  }
}

function requireNoMatch(relativePath, content, pattern, message) {
  if (pattern.test(content)) {
    failures.push(`${relativePath}: ${message}`);
  }
}

function extensionOf(path) {
  const dotIndex = path.lastIndexOf('.');
  return dotIndex >= 0 ? path.slice(dotIndex).toLowerCase() : '';
}

function scanTree(relativeDirectory) {
  const absoluteDirectory = resolve(root, relativeDirectory);

  if (!existsSync(absoluteDirectory)) {
    return;
  }

  for (const item of readdirSync(absoluteDirectory)) {
    if (ignoredSegments.has(item)) {
      continue;
    }

    const relativePath = `${relativeDirectory}/${item}`.replace(/^\.\//, '');
    if (relativePath === 'scripts/check-canon.mjs') {
      continue;
    }

    const absolutePath = resolve(root, relativePath);
    const stats = statSync(absolutePath);

    if (stats.isDirectory()) {
      scanTree(relativePath);
      continue;
    }

    if (!stats.isFile() || !scannedExtensions.has(extensionOf(item))) {
      continue;
    }

    const content = readFileSync(absolutePath, 'utf8');
    for (const pattern of forbiddenTerms) {
      if (pattern.test(content)) {
        failures.push(`${relativePath}: forbidden canon term matched ${pattern}`);
      }
    }
  }
}

const compose = read('docker-compose.yml');
const nginx = read('infrastructure/nginx/lifenest.local.conf');
const bullmq = read('infrastructure/bullmq/topology.yml');
const workflow = read('.github/workflows/local-baseline.yml');

for (const service of ['postgres', 'redis', 'opensearch', 'api', 'worker', 'nginx']) {
  requireMatch('docker-compose.yml', compose, new RegExp(`\\n  ${service}:\\n`), `expected ${service} service`);
}

for (const token of [
  'lifenest-postgres-data',
  'lifenest-redis-data',
  'lifenest-opensearch-data',
  'REDIS_URL: redis://redis:6379',
  'OPENSEARCH_NODE: http://opensearch:9200',
  'BULLMQ_PREFIX: lifenest',
]) {
  requireMatch('docker-compose.yml', compose, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `expected local token "${token}"`);
}

requireMatch('infrastructure/nginx/lifenest.local.conf', nginx, /map \$http_upgrade \$connection_upgrade/, 'expected websocket upgrade map');
requireMatch('infrastructure/nginx/lifenest.local.conf', nginx, /location \/socket\.io\//, 'expected Socket.IO realtime route');
requireMatch('infrastructure/nginx/lifenest.local.conf', nginx, /proxy_pass http:\/\/lifenest_api;/, 'expected API upstream proxying');

for (const queue of ['replay-processing', 'media-transcoding', 'push-notifications', 'moderation-events']) {
  requireMatch('infrastructure/bullmq/topology.yml', bullmq, new RegExp(`name: ${queue}`), `expected ${queue} queue`);
}

requireMatch('infrastructure/bullmq/topology.yml', bullmq, /default_url: redis:\/\/redis:6379/, 'expected local Redis URL');
requireMatch('infrastructure/bullmq/topology.yml', bullmq, /compose_service: worker/, 'expected worker compose binding');

requireMatch('.github/workflows/local-baseline.yml', workflow, /node scripts\/check-canon\.mjs/, 'expected canon check step');
requireMatch('.github/workflows/local-baseline.yml', workflow, /node scripts\/check-dependency-health\.mjs/, 'expected dependency health step');
requireMatch('.github/workflows/local-baseline.yml', workflow, /node scripts\/run-docker-compose-check-if-available\.mjs/, 'expected optional Compose validation step');
requireMatch('.github/workflows/local-baseline.yml', workflow, /npm --workspace packages\/contracts run check/, 'expected mandatory contracts typecheck step');
requireMatch('.github/workflows/local-baseline.yml', workflow, /npm --workspace apps\/api run typecheck/, 'expected mandatory API typecheck step');
requireMatch('.github/workflows/local-baseline.yml', workflow, /npm --workspace apps\/admin run build/, 'expected mandatory admin production build');
requireMatch('.github/workflows/local-baseline.yml', workflow, /subosito\/flutter-action@v2/, 'expected Flutter SDK installation step');
requireMatch('.github/workflows/local-baseline.yml', workflow, /flutter analyze/, 'expected mandatory Flutter analysis step');
requireMatch('.github/workflows/local-baseline.yml', workflow, /flutter test/, 'expected mandatory Flutter test step');
requireMatch('.github/workflows/local-baseline.yml', workflow, /node scripts\/build-mobile-web-release\.mjs/, 'expected mandatory mobile web JS release build step');
requireMatch('.github/workflows/local-baseline.yml', workflow, /API_DIRECT_TEST_FILTER: commerce-pharmacy-honesty\.spec\.ts/, 'expected commerce pharmacy honesty API tests');
requireMatch('.github/workflows/local-baseline.yml', workflow, /API_DIRECT_TEST_FILTER: payment-webhook-inbox\.spec\.ts/, 'expected payment webhook inbox API tests');
requireMatch('.github/workflows/local-baseline.yml', workflow, /API_DIRECT_TEST_FILTER: wave20-payments-honesty\.spec\.ts/, 'expected wave20 payments honesty API tests');
requireMatch('.github/workflows/local-baseline.yml', workflow, /API_DIRECT_TEST_FILTER: consultation-access\.spec\.ts/, 'expected consultation access API tests');
requireMatch('.github/workflows/local-baseline.yml', workflow, /API_DIRECT_TEST_FILTER: search-honesty\.spec\.ts/, 'expected search honesty API tests');
requireMatch('.github/workflows/local-baseline.yml', workflow, /API_DIRECT_TEST_FILTER: user-profile-honesty\.spec\.ts/, 'expected user profile honesty API tests');
requireMatch('.github/workflows/local-baseline.yml', workflow, /API_DIRECT_TEST_FILTER: user-profile-postgres\.integration\.spec\.ts/, 'expected user profile PostgreSQL tests');
requireMatch('.github/workflows/local-baseline.yml', workflow, /API_DIRECT_TEST_FILTER: replay-detail-honesty\.spec\.ts/, 'expected replay detail honesty API tests');
requireMatch('.github/workflows/local-baseline.yml', workflow, /API_DIRECT_TEST_FILTER: creator-economy-authz\.spec\.ts/, 'expected creator economy authorization API tests');

const schema = read('apps/api/src/database/prisma/schema.prisma');
requireMatch('apps/api/src/database/prisma/schema.prisma', schema, /Consultation_professional_active_slot_key/, 'expected consultation partial unique index to stay recorded');
requireMatch('apps/api/src/database/prisma/schema.prisma', schema, /PrescriptionDispenseReservation_active_prescription_key/, 'expected dispense partial unique index to stay recorded');

const migrationsDir = resolve(root, 'apps/api/src/database/prisma/migrations');
if (existsSync(migrationsDir)) {
  for (const entry of readdirSync(migrationsDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }
    const sqlPath = resolve(migrationsDir, entry.name, 'migration.sql');
    if (!existsSync(sqlPath)) {
      continue;
    }
    const sql = readFileSync(sqlPath, 'utf8');
    if (/drop\s+index[^;]*Consultation_professional_active_slot_key/i.test(sql) || /drop\s+index[^;]*PrescriptionDispenseReservation_active_prescription_key/i.test(sql)) {
      failures.push(`${entry.name}: migration drops a partial unique index`);
    }
  }
}
requireNoMatch('.github/workflows/local-baseline.yml', workflow, /\b(?:kubectl|terraform\s+apply|docker\s+push|aws)\b/, 'workflow must stay local/static and avoid deployment commands');
requireNoMatch('.github/workflows/local-baseline.yml', workflow, /run-flutter-analyze-if-available\.mjs/, 'mandatory CI must not soft-skip Flutter analysis');
requireNoMatch('.github/workflows/local-baseline.yml', workflow, /run-mobile-ui-checks\.mjs/, 'mandatory CI must not soft-skip mobile UI checks');
requireNoMatch('.github/workflows/local-baseline.yml', workflow, /run-mobile-web-release-dry-run-if-available\.mjs/, 'mandatory CI must not soft-skip the web release build');
requireNoMatch('.github/workflows/local-baseline.yml', workflow, /run-api-typecheck-if-available\.mjs/, 'mandatory CI must not soft-skip API typecheck');
requireNoMatch('.github/workflows/local-baseline.yml', workflow, /run-contracts-check-if-available\.mjs/, 'mandatory CI must not soft-skip contracts typecheck');
scanTree('.');

if (failures.length > 0) {
  console.error('LifeNest local canon check failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('LifeNest local canon check passed.');
