import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const passed = [];

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing required infra file: ${relativePath}`);
    return '';
  }

  return readFileSync(absolutePath, 'utf8');
}

function requireToken(group, relativePath, content, token, message) {
  if (!content.includes(token)) {
    failures.push(`[${group}] ${relativePath}: ${message || `expected token "${token}"`}`);
  }
}

function requireMatch(group, relativePath, content, pattern, message) {
  if (!pattern.test(content)) {
    failures.push(`[${group}] ${relativePath}: ${message}`);
  }
}

function requireNoMatch(group, relativePath, content, pattern, message) {
  if (pattern.test(content)) {
    failures.push(`[${group}] ${relativePath}: ${message}`);
  }
}

function group(name, callback) {
  const before = failures.length;
  callback(name);
  if (failures.length === before) {
    passed.push(name);
  }
}

group('dockerfile source contract', (name) => {
  const path = 'infrastructure/docker/api.Dockerfile';
  const dockerfile = read(path);

  for (const token of [
    '# syntax=docker/dockerfile:',
    'FROM node:20-alpine AS deps',
    'FROM deps AS build',
    'FROM node:20-alpine AS runtime',
    'FROM runtime AS api',
    'FROM runtime AS worker',
    'RUN npm ci --workspace lifenest-api --include-workspace-root',
    'RUN npx prisma generate --schema src/database/prisma/schema.prisma',
    'RUN npm run build',
    'USER node',
    'node dist/runtime/prisma-runtime-check.js --service api',
    'node dist/runtime/prisma-runtime-check.js --service worker',
  ]) {
    requireToken(name, path, dockerfile, token, `expected Dockerfile build/runtime token "${token}"`);
  }

  requireNoMatch(name, path, dockerfile, /\bUSER\s+root\b/, 'runtime image must not switch back to root');
  requireNoMatch(name, path, dockerfile, /npm\s+install\b/, 'Dockerfile must use locked npm ci installs');
});

group('compose static contract', (name) => {
  const path = 'docker-compose.yml';
  const compose = read(path);

  for (const service of ['postgres', 'redis', 'opensearch', 'api', 'worker', 'nginx']) {
    requireMatch(name, path, compose, new RegExp(`\\n  ${service}:\\n`), `expected ${service} service`);
  }

  for (const token of [
    'name: lifenest-local',
    'target: api',
    'target: worker',
    'image: lifenest-api:local',
    'image: lifenest-worker:local',
    'condition: service_healthy',
    'http://localhost:3000/api/health',
    'http://localhost:3001/readyz',
    './infrastructure/nginx/lifenest.local.conf:/etc/nginx/conf.d/default.conf:ro',
    'lifenest-postgres-data:',
    'lifenest-redis-data:',
    'lifenest-opensearch-data:',
  ]) {
    requireToken(name, path, compose, token, `expected Compose source token "${token}"`);
  }

  requireNoMatch(name, path, compose, /:latest\b/, 'Compose images must avoid floating :latest tags');
  requireNoMatch(name, path, compose, /LifeNest (API|worker) placeholder|mode:'placeholder'|mode:"placeholder"/, 'Compose must not use placeholder API/worker processes');
});

group('disposable staging compose contract', (name) => {
  const path = 'docker-compose.staging.yml';
  const nginxPath = 'infrastructure/nginx/lifenest.staging.conf';
  const envPath = '.env.staging.example';
  const productionEnvPath = '.env.production.example';
  const packagePath = 'package.json';
  const compose = read(path);
  const nginx = read(nginxPath);
  const env = read(envPath);
  const productionEnv = read(productionEnvPath);
  const packageJson = read(packagePath);

  for (const service of ['postgres', 'redis', 'migrate', 'api-a', 'api-b', 'worker-a', 'worker-b', 'scheduler', 'nginx']) {
    requireMatch(name, path, compose, new RegExp(`\\n  ${service}:\\n`), `expected ${service} service`);
  }

  for (const token of [
    'name: lifenest-staging-disposable',
    'dist/runtime/prisma-runtime-check.js',
    'LIFENEST_QUEUE_RUNTIME_ROLE: api',
    'LIFENEST_QUEUE_RUNTIME_ROLE: worker',
    'LIFENEST_QUEUE_RUNTIME_ROLE: worker,scheduler',
    'condition: service_completed_successfully',
    'http://localhost:3000/api/ready',
    'http://localhost:3001/readyz',
    'STAGING_API_A_PORT',
    'STAGING_API_B_PORT',
    'STAGING_WORKER_A_PORT',
    'STAGING_WORKER_B_PORT',
    'STAGING_SCHEDULER_PORT',
  ]) {
    requireToken(name, path, compose, token, `expected staging Compose token "${token}"`);
  }

  for (const token of [
    'server api-a:3000',
    'server api-b:3000',
    'location /api/',
  ]) {
    requireToken(name, nginxPath, nginx, token, `expected staging nginx token "${token}"`);
  }

  for (const token of [
    'DATABASE_URL=',
    'REDIS_URL=',
    'JWT_SECRET=',
    'ENCRYPTION_KEY=',
    'PAYSTACK_WEBHOOK_SECRET=',
    'KORAPAY_WEBHOOK_SECRET=',
    'LIFENEST_RUNTIME_ENV_VALIDATION=strict',
    'LIFENEST_PRISMA_READINESS_CHECK=true',
    'LIFENEST_STAGING_API_URLS=',
    'LIFENEST_STAGING_WORKER_READY_URLS=',
    'LIFENEST_STAGING_SCHEDULER_READY_URLS=',
  ]) {
    requireToken(name, envPath, env, token, `expected staging env token "${token}"`);
  }

  for (const token of [
    'NODE_ENV=production',
    'DATABASE_URL=',
    'REDIS_URL=',
    'JWT_SECRET=',
    'ENCRYPTION_KEY=',
    'PAYSTACK_SECRET_KEY=',
    'PAYSTACK_WEBHOOK_SECRET=',
    'KORAPAY_SECRET_KEY=',
    'KORAPAY_WEBHOOK_SECRET=',
    'LIFENEST_RUNTIME_ENV_VALIDATION=strict',
  ]) {
    requireToken(name, productionEnvPath, productionEnv, token, `expected production env token "${token}"`);
  }

  for (const token of [
    '"staging:up"',
    '"staging:down"',
    '"staging:config"',
    '"certify:staging:runtime"',
    '"check:runtime-env"',
    '"check:docker-build"',
  ]) {
    requireToken(name, packagePath, packageJson, token, `expected package script ${token}`);
  }

  requireNoMatch(name, path, compose, /:latest\b/, 'staging Compose images must avoid floating :latest tags');
});

group('kubernetes static contract', (name) => {
  const apiPath = 'infrastructure/kubernetes/api-deployment.yaml';
  const workerPath = 'infrastructure/kubernetes/worker-deployment.yaml';
  const api = read(apiPath);
  const worker = read(workerPath);

  for (const token of [
    'kind: Deployment',
    'name: lifenest-api',
    'replicas: 3',
    'image: lifenest-api:phase1',
    'containerPort: 3000',
    'secretKeyRef:',
    'configMapKeyRef:',
    'readinessProbe:',
    'path: /api/ready',
    'livenessProbe:',
    'path: /api/health',
  ]) {
    requireToken(name, apiPath, api, token, `expected API Kubernetes token "${token}"`);
  }

  for (const token of [
    'kind: Deployment',
    'name: lifenest-worker',
    'replicas: 1',
    'image: lifenest-worker:phase1',
    'runAsNonRoot: true',
    'seccompProfile:',
    'containerPort: 3001',
    'name: health',
    'path: /readyz',
    'path: /healthz',
    'resources:',
    'allowPrivilegeEscalation: false',
    'readOnlyRootFilesystem: true',
    'drop:',
    '- ALL',
  ]) {
    requireToken(name, workerPath, worker, token, `expected worker Kubernetes token "${token}"`);
  }

  requireNoMatch(name, apiPath, api, /:latest\b|imagePullPolicy:\s*Always\b/, 'API deployment must avoid floating production images');
  requireNoMatch(name, workerPath, worker, /:latest\b|imagePullPolicy:\s*Always\b/, 'worker deployment must avoid floating production images');
});

group('ci evidence wiring', (name) => {
  const workflowPath = '.github/workflows/local-baseline.yml';
  const packagePath = 'package.json';
  const docsPath = 'docs/CI_INFRA_CHECKS.md';
  const workflow = read(workflowPath);
  const packageJson = read(packagePath);
  const docs = read(docsPath);

  for (const token of [
    'node scripts/check-infra-config.mjs',
    'node scripts/check-env-inventory.mjs',
    'node scripts/check-runtime-env-examples.mjs',
    'node scripts/run-docker-compose-check-if-available.mjs',
    'node scripts/run-docker-build-check-if-available.mjs',
  ]) {
    requireToken(name, workflowPath, workflow, token, `expected workflow step "${token}"`);
  }

  for (const token of ['"check:infra"', '"check:env"', '"check:runtime-env"', '"check:compose"', '"check:docker-build"']) {
    requireToken(name, packagePath, packageJson, token, `expected npm script ${token}`);
  }

  for (const token of ['Source-only gates', 'Docker optional gate', 'CI execution']) {
    requireToken(name, docsPath, docs, token, `expected CI docs token "${token}"`);
  }

  requireNoMatch(name, workflowPath, workflow, /\b(?:kubectl|terraform\s+apply|docker\s+push|aws)\b/, 'local baseline workflow must avoid deployment commands');
});

if (failures.length > 0) {
  console.error('LifeNest infra config check failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('LifeNest infra config check passed.');
console.log(`Verified ${passed.length} infra groups: ${passed.join(', ')}.`);
