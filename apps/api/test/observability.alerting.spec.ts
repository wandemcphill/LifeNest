/**
 * Operational-resilience certification: production alerting + crash handling.
 *
 * Proves the contract of src/common/observability/alerting.ts:
 *  - emitFatalAlert emits a CRITICAL, error-level runtime event (the log-drain /
 *    paging path) regardless of whether a webhook sink is configured.
 *  - When ALERT_WEBHOOK_URL is set, the same payload is POSTed to the sink.
 *  - A failing OR slow sink NEVER throws and never blocks the caller (a fatal
 *    condition must always be reported, never masked by the alert path itself).
 *  - installGlobalCrashHandlers registers uncaughtException + unhandledRejection
 *    handlers so an orchestrator-visible non-zero exit + page happens on crash.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

// Pin the webhook timeout BEFORE importing the module (it reads the env into a
// module-level const at load time).
process.env.ALERT_WEBHOOK_TIMEOUT_MS = '50';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const alerting = require('../src/common/observability/alerting') as typeof import('../src/common/observability/alerting');

function captureErrorLogs<T>(fn: () => Promise<T>): Promise<{ result: T; lines: string[] }> {
  const lines: string[] = [];
  const original = console.error;
  console.error = (line: unknown) => {
    lines.push(typeof line === 'string' ? line : JSON.stringify(line));
  };
  return fn().then(
    (result) => {
      console.error = original;
      return { result, lines };
    },
    (error) => {
      console.error = original;
      throw error;
    },
  );
}

test('emitFatalAlert emits a critical error-level runtime event without a webhook', async () => {
  delete process.env.ALERT_WEBHOOK_URL;
  let fetchCalled = false;
  (globalThis as any).fetch = () => {
    fetchCalled = true;
    return Promise.reject(new Error('fetch must not be called when no webhook is configured'));
  };

  const { lines } = await captureErrorLogs(() =>
    alerting.emitFatalAlert({ service: 'lifenest-api', event: 'process.uncaught_exception', error: new Error('boom') }),
  );

  assert.equal(fetchCalled, false, 'no webhook configured => no outbound POST');
  const event = lines.find((l) => l.includes('process.uncaught_exception'));
  assert.ok(event, 'a runtime event line must be emitted');
  const parsed = JSON.parse(event!);
  assert.equal(parsed.severity, 'critical');
  assert.equal(parsed.event, 'process.uncaught_exception');
  assert.equal(parsed.error, 'boom');
});

test('emitFatalAlert POSTs to the configured webhook sink', async () => {
  process.env.ALERT_WEBHOOK_URL = 'https://hooks.example.test/incident';
  const calls: Array<{ url: string; body: any }> = [];
  (globalThis as any).fetch = (url: string, init: any) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return Promise.resolve({ ok: true });
  };

  await alerting.emitFatalAlert({ service: 'lifenest-worker', event: 'process.unhandled_rejection', context: { queue: 'payments' } });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://hooks.example.test/incident');
  assert.equal(calls[0].body.severity, 'critical');
  assert.equal(calls[0].body.queue, 'payments', 'context is forwarded to the sink');
});

test('a rejecting webhook sink never throws (fatal condition is never masked)', async () => {
  process.env.ALERT_WEBHOOK_URL = 'https://hooks.example.test/incident';
  (globalThis as any).fetch = () => Promise.reject(new Error('sink down'));

  // Must resolve, not reject.
  await alerting.emitFatalAlert({ service: 'lifenest-api', event: 'process.uncaught_exception' });
  assert.ok(true, 'emitFatalAlert swallowed the sink failure');
});

test('a hanging webhook sink is aborted by the timeout and still resolves', async () => {
  process.env.ALERT_WEBHOOK_URL = 'https://hooks.example.test/incident';
  (globalThis as any).fetch = (_url: string, init: any) =>
    new Promise((_resolve, reject) => {
      // Honor the AbortController the module installs.
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    });

  const start = process.hrtime.bigint();
  await alerting.emitFatalAlert({ service: 'lifenest-api', event: 'process.uncaught_exception' });
  const elapsedMs = Number(process.hrtime.bigint() - start) / 1e6;
  assert.ok(elapsedMs < 2000, `must not block on a hanging sink (took ${elapsedMs.toFixed(0)}ms)`);
});

test('installGlobalCrashHandlers registers uncaughtException + unhandledRejection handlers', () => {
  const before = {
    uncaught: process.listenerCount('uncaughtException'),
    unhandled: process.listenerCount('unhandledRejection'),
  };
  alerting.installGlobalCrashHandlers('lifenest-test');
  try {
    assert.ok(process.listenerCount('uncaughtException') > before.uncaught, 'uncaughtException handler registered');
    assert.ok(process.listenerCount('unhandledRejection') > before.unhandled, 'unhandledRejection handler registered');
  } finally {
    // Remove the handlers we just added so they cannot exit(1) the test process.
    const uncaught = process.listeners('uncaughtException');
    const unhandled = process.listeners('unhandledRejection');
    process.removeListener('uncaughtException', uncaught[uncaught.length - 1]);
    process.removeListener('unhandledRejection', unhandled[unhandled.length - 1]);
  }
});
