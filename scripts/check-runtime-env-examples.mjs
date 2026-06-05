import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

const requiredByFile = {
  '.env.staging.example': [
    'NODE_ENV',
    'DATABASE_URL',
    'REDIS_URL',
    'BULLMQ_PREFIX',
    'CORS_ORIGINS',
    'JWT_SECRET',
    'ENCRYPTION_KEY',
    'PAYSTACK_SECRET_KEY',
    'PAYSTACK_WEBHOOK_SECRET',
    'KORAPAY_SECRET_KEY',
    'KORAPAY_WEBHOOK_SECRET',
    'LIFENEST_RUNTIME_ENV_VALIDATION',
    'LIFENEST_PRISMA_READINESS_CHECK',
    'LIFENEST_LOG_FORMAT',
  ],
  '.env.certification.example': [
    'NODE_ENV',
    'DATABASE_URL',
    'REDIS_URL',
    'BULLMQ_PREFIX',
    'JWT_SECRET',
    'ENCRYPTION_KEY',
    'PAYSTACK_SECRET_KEY',
    'PAYSTACK_WEBHOOK_SECRET',
    'KORAPAY_SECRET_KEY',
    'KORAPAY_WEBHOOK_SECRET',
    'LIFENEST_RUNTIME_ENV_VALIDATION',
    'LIFENEST_PRISMA_READINESS_CHECK',
    'LIFENEST_LOG_FORMAT',
    'LIFENEST_TURBULENCE_API_URLS',
    'LIFENEST_TURBULENCE_WORKER_READY_URLS',
    'LIFENEST_TURBULENCE_SCHEDULER_READY_URLS',
  ],
  '.env.production.example': [
    'NODE_ENV',
    'PORT',
    'WORKER_HEALTH_PORT',
    'DATABASE_URL',
    'REDIS_URL',
    'BULLMQ_PREFIX',
    'CORS_ORIGINS',
    'JWT_SECRET',
    'ENCRYPTION_KEY',
    'PAYSTACK_SECRET_KEY',
    'PAYSTACK_WEBHOOK_SECRET',
    'KORAPAY_SECRET_KEY',
    'KORAPAY_WEBHOOK_SECRET',
    'OBJECT_STORAGE_ACCESS_KEY_ID',
    'OBJECT_STORAGE_SECRET_ACCESS_KEY',
    'LIFENEST_RUNTIME_ENV_VALIDATION',
    'LIFENEST_PRISMA_READINESS_CHECK',
    'LIFENEST_LOG_FORMAT',
  ],
};

for (const [relativePath, requiredVars] of Object.entries(requiredByFile)) {
  const content = read(relativePath);
  const vars = parseEnvVars(content);

  for (const variable of requiredVars) {
    if (!vars.has(variable)) {
      failures.push(`${relativePath}: missing ${variable}`);
    } else if (!vars.get(variable)?.trim()) {
      failures.push(`${relativePath}: ${variable} must not be empty`);
    }
  }

  if (vars.get('LIFENEST_RUNTIME_ENV_VALIDATION') !== 'strict') {
    failures.push(`${relativePath}: LIFENEST_RUNTIME_ENV_VALIDATION must be strict`);
  }

  if (relativePath === '.env.production.example' || relativePath === '.env.staging.example') {
    assertNoLocalhost(relativePath, 'DATABASE_URL', vars.get('DATABASE_URL'));
    assertNoLocalhost(relativePath, 'REDIS_URL', vars.get('REDIS_URL'));
  }
}

if (failures.length > 0) {
  console.error('LifeNest runtime env example check failed:');
  for (const failure of failures) {
    console.error(`- ${failure}`);
  }
  process.exit(1);
}

console.log('LifeNest runtime env example check passed.');

function read(relativePath) {
  const absolutePath = resolve(root, relativePath);
  if (!existsSync(absolutePath)) {
    failures.push(`Missing runtime env example: ${relativePath}`);
    return '';
  }
  return readFileSync(absolutePath, 'utf8');
}

function parseEnvVars(content) {
  const values = new Map();
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const separator = trimmed.indexOf('=');
    if (separator <= 0) {
      continue;
    }
    values.set(trimmed.slice(0, separator), trimmed.slice(separator + 1).replace(/^"|"$/g, ''));
  }
  return values;
}

function assertNoLocalhost(relativePath, variable, value) {
  if (!value) {
    return;
  }

  try {
    const parsed = new URL(value);
    if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(parsed.hostname)) {
      failures.push(`${relativePath}: ${variable} must not point at localhost`);
    }
  } catch (error) {
    failures.push(`${relativePath}: ${variable} is not a valid URL: ${error.message}`);
  }
}
