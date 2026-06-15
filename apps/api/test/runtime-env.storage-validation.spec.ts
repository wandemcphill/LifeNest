/**
 * P0-1 — runtime env validation must FAIL CLOSED when a non-local object-storage
 * provider is selected without credentials, so a misconfigured storage tier can
 * never reach users (it previously degraded silently at call-time).
 */
import assert from 'node:assert/strict';
import test from 'node:test';

const { validateRuntimeEnvironment } = require('../src/common/runtime/runtime-env') as typeof import(
  '../src/common/runtime/runtime-env'
);

const STORAGE_KEYS = [
  'OBJECT_STORAGE_PROVIDER',
  'OBJECT_STORAGE_ACCESS_KEY_ID',
  'OBJECT_STORAGE_SECRET_ACCESS_KEY',
  'OBJECT_STORAGE_ENDPOINT',
  'OBJECT_STORAGE_PRIVATE_BUCKET',
  'OBJECT_STORAGE_PUBLIC_BUCKET',
];

const BASE_SECRETS: Record<string, string> = {
  DATABASE_URL: 'postgresql://user:pass@db.internal:5432/lifenest',
  REDIS_URL: 'redis://cache.internal:6379',
  BULLMQ_PREFIX: 'lifenest-test',
  JWT_SECRET: 'x'.repeat(40),
  ENCRYPTION_KEY: 'y'.repeat(40),
  PAYSTACK_SECRET_KEY: 'sk_test_123',
  PAYSTACK_WEBHOOK_SECRET: 'whsec_123',
  KORAPAY_SECRET_KEY: 'kr_test_123',
  KORAPAY_WEBHOOK_SECRET: 'krwh_123',
};

function withEnv(overrides: Record<string, string | undefined>, fn: () => void) {
  const keys = [...Object.keys(BASE_SECRETS), ...STORAGE_KEYS, 'NODE_ENV'];
  const saved: Record<string, string | undefined> = {};
  for (const k of keys) saved[k] = process.env[k];
  try {
    for (const k of keys) delete process.env[k];
    Object.assign(process.env, BASE_SECRETS);
    for (const [k, v] of Object.entries(overrides)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    fn();
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

test('staging boot fails closed when R2 provider is set without credentials', () => {
  withEnv({ NODE_ENV: 'staging', OBJECT_STORAGE_PROVIDER: 'cloudflare_r2' }, () => {
    assert.throws(
      () => validateRuntimeEnvironment({ service: 'api' }),
      /OBJECT_STORAGE_ACCESS_KEY_ID is required/i,
    );
  });
});

test('staging boot succeeds when R2 provider has full credentials', () => {
  withEnv(
    {
      NODE_ENV: 'staging',
      OBJECT_STORAGE_PROVIDER: 'cloudflare_r2',
      OBJECT_STORAGE_ACCESS_KEY_ID: 'r2-key',
      OBJECT_STORAGE_SECRET_ACCESS_KEY: 'r2-secret',
      OBJECT_STORAGE_ENDPOINT: 'https://acct.r2.cloudflarestorage.com',
      OBJECT_STORAGE_PRIVATE_BUCKET: 'lifenest-private',
      OBJECT_STORAGE_PUBLIC_BUCKET: 'lifenest-public',
    },
    () => {
      const result = validateRuntimeEnvironment({ service: 'api' });
      assert.equal(result.strict, true);
      assert.equal(result.nodeEnv, 'staging');
    },
  );
});

test('local provider does not require object-storage credentials', () => {
  withEnv({ NODE_ENV: 'staging', OBJECT_STORAGE_PROVIDER: 'local' }, () => {
    assert.doesNotThrow(() => validateRuntimeEnvironment({ service: 'api' }));
  });
});

test('development (non-strict) does not enforce storage credentials', () => {
  withEnv({ NODE_ENV: 'development', OBJECT_STORAGE_PROVIDER: 'cloudflare_r2' }, () => {
    const result = validateRuntimeEnvironment({ service: 'api' });
    assert.equal(result.strict, false);
  });
});
