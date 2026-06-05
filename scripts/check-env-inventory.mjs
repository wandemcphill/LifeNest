import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const notes = [];

const envExamplePath = '.env.example';
const composePath = 'docker-compose.yml';
const apiKubePath = 'infrastructure/kubernetes/api-deployment.yaml';
const workerKubePath = 'infrastructure/kubernetes/worker-deployment.yaml';
const ciDocsPath = 'docs/CI_INFRA_CHECKS.md';

const localOnlyVars = new Set([
  'API_PORT',
  'FLUTTER_BIN',
  'LIFENEST_CLAUDE_SCREENSHOT_DIR',
  'LIFENEST_DEPS_SKIP_FLUTTER_PROBE',
  'LIFENEST_FLUTTER_TEST_REPORTER',
  'LIFENEST_MOBILE_PREVIEW_HEIGHT',
  'LIFENEST_MOBILE_PREVIEW_HOST',
  'LIFENEST_MOBILE_PREVIEW_PORT',
  'LIFENEST_MOBILE_PREVIEW_URL',
  'LIFENEST_MOBILE_PREVIEW_WIDTH',
  'LIFENEST_SCREENSHOT_SOURCE_DIR',
  'NGINX_PORT',
  'OPENSEARCH_PERF_PORT',
  'OPENSEARCH_PORT',
  'POSTGRES_DB',
  'POSTGRES_PASSWORD',
  'POSTGRES_PORT',
  'POSTGRES_USER',
  'REDIS_PORT',
]);

const requiredSharedVars = new Set([
  'BULLMQ_PREFIX',
  'CORS_ORIGINS',
  'DATABASE_URL',
  'OPENSEARCH_NODE',
  'PORT',
  'REDIS_URL',
  'WORKER_HEALTH_PORT',
]);

const secretVars = new Set([
  'ENCRYPTION_KEY',
  'JWT_SECRET',
  'KORAPAY_SECRET_KEY',
  'KORAPAY_WEBHOOK_SECRET',
  'LIVEKIT_API_KEY',
  'LIVEKIT_API_SECRET',
  'LIVEKIT_WS_URL',
  'OBJECT_STORAGE_ACCESS_KEY_ID',
  'OBJECT_STORAGE_SECRET_ACCESS_KEY',
  'PAYSTACK_SECRET_KEY',
  'PAYSTACK_WEBHOOK_SECRET',
]);

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing required env inventory file: ${relativePath}`);
    return '';
  }

  return readFileSync(absolutePath, 'utf8');
}

function collectMatches(content, pattern, group = 1) {
  const values = new Set();
  for (const match of content.matchAll(pattern)) {
    values.add(match[group]);
  }
  return values;
}

function sorted(values) {
  return [...values].sort((a, b) => a.localeCompare(b));
}

function difference(values, allowed) {
  return sorted([...values].filter((value) => !allowed.has(value)));
}

function requireEmpty(label, values) {
  if (values.length > 0) {
    failures.push(`${label}: ${values.join(', ')}`);
  }
}

function requireToken(relativePath, content, token, message) {
  if (!content.includes(token)) {
    failures.push(`${relativePath}: ${message || `expected token "${token}"`}`);
  }
}

const envExample = read(envExamplePath);
const compose = read(composePath);
const apiKube = read(apiKubePath);
const workerKube = read(workerKubePath);
const ciDocs = read(ciDocsPath);

const envExampleVars = collectMatches(envExample, /^([A-Z][A-Z0-9_]*)=/gm);
const composeInterpolationVars = collectMatches(compose, /\$\{([A-Z][A-Z0-9_]*)(?::-[^}]*)?\}/g);
const composeEnvironmentVars = collectMatches(compose, /^\s{6}([A-Z][A-Z0-9_]+):/gm);
const kubernetesVars = new Set([
  ...collectMatches(apiKube, /^\s*- name: ([A-Z][A-Z0-9_]*)$/gm),
  ...collectMatches(workerKube, /^\s*- name: ([A-Z][A-Z0-9_]*)$/gm),
]);

const scriptProcessEnvVars = new Set();
for (const relativePath of [
  'scripts/check-dependency-health.mjs',
  'scripts/run-bullmq-worker.mjs',
  'scripts/run-checks.mjs',
  'scripts/run-docker-compose-check-if-available.mjs',
  'scripts/run-flutter-analyze-if-available.mjs',
  'scripts/run-mobile-ui-checks.mjs',
  'scripts/start-mobile-web-preview.mjs',
  'scripts/check-mobile-web-preview.mjs',
  'scripts/sync-claude-screenshots.mjs',
]) {
  const content = read(relativePath);
  for (const value of collectMatches(content, /process\.env\.([A-Z][A-Z0-9_]*)/g)) {
    scriptProcessEnvVars.add(value);
  }
  for (const value of collectMatches(content, /process\.env\[['"]([A-Z][A-Z0-9_]*)['"]\]/g)) {
    scriptProcessEnvVars.add(value);
  }
}

const allDocumentedVars = new Set([...envExampleVars, ...localOnlyVars]);
const deploymentVars = new Set([...composeEnvironmentVars, ...kubernetesVars]);
const sharedDeploymentVars = new Set([...deploymentVars].filter((value) => !localOnlyVars.has(value)));

requireEmpty(
  'Compose interpolation vars missing from .env.example or local-only allowlist',
  difference(composeInterpolationVars, allDocumentedVars),
);
requireEmpty(
  'Compose/Kubernetes env names missing from .env.example or local-only allowlist',
  difference(deploymentVars, allDocumentedVars),
);
requireEmpty(
  'Script process.env vars missing from .env.example or local-only allowlist',
  difference(scriptProcessEnvVars, allDocumentedVars),
);
requireEmpty(
  '.env.example required shared vars missing from Compose/Kubernetes env',
  difference(requiredSharedVars, new Set([...sharedDeploymentVars, 'PORT'])),
);

for (const variable of requiredSharedVars) {
  if (!envExampleVars.has(variable)) {
    failures.push(`${envExamplePath}: missing required shared variable ${variable}`);
  }
}

for (const variable of secretVars) {
  if (!envExampleVars.has(variable)) {
    failures.push(`${envExamplePath}: missing secret placeholder ${variable}`);
  }
}

for (const token of [
  'BULLMQ_PREFIX',
  'DATABASE_URL',
  'OPENSEARCH_NODE',
  'REDIS_URL',
  'WORKER_HEALTH_PORT',
  'Local-only variables',
  'Secret placeholders',
]) {
  requireToken(ciDocsPath, ciDocs, token, `expected env inventory doc token "${token}"`);
}

if (envExampleVars.size === 0) {
  failures.push(`${envExamplePath}: no KEY=value variables were parsed`);
}

notes.push(`Parsed ${envExampleVars.size} .env.example vars.`);
notes.push(`Parsed ${composeInterpolationVars.size} Compose interpolation vars and ${composeEnvironmentVars.size} Compose env names.`);
notes.push(`Parsed ${kubernetesVars.size} Kubernetes env names.`);
notes.push(`Parsed ${scriptProcessEnvVars.size} script process.env names.`);

if (failures.length > 0) {
  console.error('LifeNest env inventory check failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('LifeNest env inventory check passed.');
for (const note of notes) {
  console.log(note);
}
