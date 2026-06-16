import assert from 'node:assert/strict';
import test from 'node:test';
import { PaymentProviderRegistry } from '../src/modules/payments/providers/provider-registry';

const silent = { warn() {}, log() {} };

test('defaults to paystack primary with failover off', () => {
  const registry = new PaymentProviderRegistry({}, silent);
  assert.deepEqual(registry.resolveOrder(), ['paystack']);
  assert.deepEqual(registry.resolveOrder('korapay'), ['korapay']);
});

test('honors DEFAULT_PROVIDER and failover ordering', () => {
  const registry = new PaymentProviderRegistry(
    { defaultProvider: 'korapay', autoFailover: true },
    silent,
  );
  assert.deepEqual(registry.resolveOrder(), ['korapay', 'paystack']);
});

test('drops a disabled provider from the order', () => {
  const registry = new PaymentProviderRegistry(
    { korapayEnabled: false, autoFailover: true },
    silent,
  );
  assert.deepEqual(registry.resolveOrder('korapay'), ['paystack']);
});

test('fails over from paystack to korapay and records health', async () => {
  const registry = new PaymentProviderRegistry({ autoFailover: true }, silent);
  const calls: string[] = [];
  const out = await registry.executeWithFailover('paystack', async (provider) => {
    calls.push(provider);
    if (provider === 'paystack') {
      throw new Error('paystack 503');
    }
    return `ok:${provider}`;
  });
  assert.deepEqual(calls, ['paystack', 'korapay']);
  assert.equal(out.provider, 'korapay');
  assert.equal(out.result, 'ok:korapay');
  assert.equal(out.attempts.length, 2);

  const status = registry.status();
  const paystack = status.providers.find((p) => p.provider === 'paystack')!;
  const korapay = status.providers.find((p) => p.provider === 'korapay')!;
  assert.equal(paystack.failureCount, 1);
  assert.equal(paystack.lastError, 'paystack 503');
  assert.equal(korapay.successCount, 1);
});

test('fails over from korapay to paystack', async () => {
  const registry = new PaymentProviderRegistry(
    { defaultProvider: 'korapay', autoFailover: true },
    silent,
  );
  const out = await registry.executeWithFailover('korapay', async (provider) => {
    if (provider === 'korapay') {
      throw new Error('kora down');
    }
    return provider;
  });
  assert.equal(out.provider, 'paystack');
});

test('throws when all providers fail', async () => {
  const registry = new PaymentProviderRegistry({ autoFailover: true }, silent);
  await assert.rejects(
    registry.executeWithFailover('paystack', async () => {
      throw new Error('boom');
    }),
    /All payment providers failed/,
  );
});

test('throws when no provider is enabled', async () => {
  const registry = new PaymentProviderRegistry(
    { paystackEnabled: false, korapayEnabled: false },
    silent,
  );
  await assert.rejects(
    registry.executeWithFailover(undefined, async () => 'never'),
    /No payment provider is enabled/,
  );
});

test('a tripped provider is deprioritized in ordering', () => {
  const registry = new PaymentProviderRegistry({ autoFailover: true }, silent);
  for (let i = 0; i < 3; i += 1) {
    registry.recordFailure('paystack', 'fail');
  }
  assert.equal(registry.resolveOrder('paystack')[0], 'korapay');
});
