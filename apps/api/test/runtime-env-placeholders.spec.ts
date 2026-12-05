import assert from 'node:assert/strict';
import test from 'node:test';
import { validateRuntimeEnvironment } from '../src/common/runtime/runtime-env';

const touchedKeys = [
  'NODE_ENV',
  'LIFENEST_RUNTIME_ENV_VALIDATION',
  'DATABASE_URL',
  'REDIS_URL',
  'BULLMQ_PREFIX',
  'JWT_SECRET',
  'ENCRYPTION_KEY',
  'PAYSTACK_SECRET_KEY',
  'PAYSTACK_WEBHOOK_SECRET',
  'KORAPAY_SECRET_KEY',
  'KORAPAY_WEBHOOK_SECRET',
] as const;

const validRemoteSecrets = {
  DATABASE_URL: 'postgresql://lifenest:lifenest@db.internal:5432/lifenest?schema=public',
  REDIS_URL: 'rediss://cache.internal:6379',
  BULLMQ_PREFIX: 'lifenest-staging',
  JWT_SECRET: 'jwt-secret-value-for-strict-runtime-check',
  ENCRYPTION_KEY: 'encryption-key-value-for-strict-runtime-check',
  PAYSTACK_SECRET_KEY: 'paystack-secret-value-for-strict-runtime-check',
  PAYSTACK_WEBHOOK_SECRET: 'paystack-webhook-value-for-strict-runtime-check',
  KORAPAY_SECRET_KEY: 'korapay-secret-value-for-strict-runtime-check',
  KORAPAY_WEBHOOK_SECRET: 'korapay-webhook-value-for-strict-runtime-check',
};

function withEnv(overrides: Record<string, string | undefined>, run: () => void) {
  const previous = new Map<string, string | undefined>();
  for (const key of touchedKeys) {
    previous.set(key, process.env[key]);
    const value = Object.prototype.hasOwnProperty.call(overrides, key) ? overrides[key] : undefined;
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  try {
    run();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

function expectPlaceholderRejection(overrides: Record<string, string | undefined>) {
  withEnv(overrides, () => {
    assert.throws(
      () => validateRuntimeEnvironment({ service: 'api' }),
      /must not use a placeholder value when runtime validation is strict/,
    );
  });
}

test('staging rejects placeholder secrets with the same strictness as production', () => {
  expectPlaceholderRejection({
    ...validRemoteSecrets,
    NODE_ENV: 'staging',
    PAYSTACK_SECRET_KEY: 'sk_test_required_placeholder',
  });
});

test('certification rejects placeholder secrets', () => {
  expectPlaceholderRejection({
    ...validRemoteSecrets,
    NODE_ENV: 'certification',
    KORAPAY_WEBHOOK_SECRET: 'replace-with-real-webhook',
  });
});

test('production still rejects placeholder secrets', () => {
  expectPlaceholderRejection({
    ...validRemoteSecrets,
    NODE_ENV: 'production',
    JWT_SECRET: 'change-me-jwt',
  });
});

test('LIFENEST_RUNTIME_ENV_VALIDATION=strict rejects placeholders outside production', () => {
  expectPlaceholderRejection({
    ...validRemoteSecrets,
    NODE_ENV: 'development',
    LIFENEST_RUNTIME_ENV_VALIDATION: 'strict',
    ENCRYPTION_KEY: 'encryption-key-example',
  });
});

test('strict staging accepts non-placeholder remote secrets', () => {
  withEnv({ ...validRemoteSecrets, NODE_ENV: 'staging' }, () => {
    const result = validateRuntimeEnvironment({ service: 'api' });
    assert.equal(result.strict, true);
    assert.equal(result.nodeEnv, 'staging');
  });
});

test('development without the strict flag does not reject placeholder secrets', () => {
  withEnv({
    ...validRemoteSecrets,
    NODE_ENV: 'development',
    JWT_SECRET: 'change-me-jwt',
    PAYSTACK_SECRET_KEY: 'required_placeholder',
  }, () => {
    const result = validateRuntimeEnvironment({ service: 'api' });
    assert.equal(result.strict, false);
  });
});
