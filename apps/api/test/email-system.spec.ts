import assert from 'node:assert/strict';
import test from 'node:test';
import {
  renderGenericEmail,
  renderPasswordResetEmail,
  renderVerificationEmail,
  renderWelcomeEmail,
} from '../src/modules/email/email-templates.ts';
import { deliverEmail, type EmailDeliveryDeps } from '../src/modules/email/email-delivery.ts';
import { ResendProvider } from '../src/modules/email/providers/resend.provider.ts';

// ---- Templates -------------------------------------------------------------

test('verification email embeds a tokenised verify link', () => {
  const r = renderVerificationEmail({ token: 'abc123', name: 'Ada' });
  assert.match(r.subject, /Verify/);
  assert.match(r.html, /verify-email\?token=abc123/);
  assert.match(r.text, /verify-email\?token=abc123/);
  assert.match(r.html, /Ada/);
});

test('password reset email embeds a tokenised reset link', () => {
  const r = renderPasswordResetEmail({ token: 'tok-9' });
  assert.match(r.subject, /Reset/);
  assert.match(r.html, /reset-password\?token=tok-9/);
});

test('welcome + generic templates render', () => {
  assert.match(renderWelcomeEmail({ name: 'Sam' }).html, /Sam/);
  const g = renderGenericEmail({ subject: 'Payout sent', bodyText: 'Your payout cleared.' });
  assert.equal(g.subject, 'Payout sent');
  assert.match(g.html, /Your payout cleared\./);
});

test('templates escape HTML to prevent injection', () => {
  const r = renderGenericEmail({ subject: 'x', bodyText: '<script>alert(1)</script>' });
  assert.doesNotMatch(r.html, /<script>alert/);
  assert.match(r.html, /&lt;script&gt;/);
});

// ---- Delivery core ---------------------------------------------------------

const ROW = {
  id: 'email-1',
  to: 'user@example.com',
  template: 'welcome',
  subject: 'Welcome',
  html: '<p>hi</p>',
  text: 'hi',
  attempts: 0,
};

function deps(overrides: Partial<EmailDeliveryDeps> = {}): {
  deps: EmailDeliveryDeps;
  sent: { count: number; failed: number };
} {
  const sent = { count: 0, failed: 0 };
  const base: EmailDeliveryDeps = {
    provider: {
      name: 'resend',
      send: async () => ({ providerMessageId: 'msg-1', provider: 'resend', accepted: true }),
    },
    loadEmail: async () => ROW,
    markSent: async () => {
      sent.count += 1;
    },
    markFailed: async () => {
      sent.failed += 1;
    },
  };
  return { deps: { ...base, ...overrides }, sent };
}

test('deliverEmail sends via provider and marks sent with provider message id', async () => {
  const { deps: d, sent } = deps();
  const outcome = await deliverEmail(d, 'email-1');
  assert.equal(outcome.status, 'sent');
  assert.equal(outcome.providerMessageId, 'msg-1');
  assert.equal(outcome.retryable, false);
  assert.equal(sent.count, 1);
});

test('missing email row is terminal, not retried', async () => {
  const { deps: d } = deps({ loadEmail: async () => null });
  const outcome = await deliverEmail(d, 'nope');
  assert.equal(outcome.status, 'missing');
  assert.equal(outcome.retryable, false);
});

test('provider throw → failed + retryable', async () => {
  const { deps: d, sent } = deps({
    provider: {
      name: 'resend',
      send: async () => {
        throw new Error('Resend 429');
      },
    },
  });
  const outcome = await deliverEmail(d, 'email-1');
  assert.equal(outcome.status, 'failed');
  assert.equal(outcome.retryable, true);
  assert.match(outcome.error ?? '', /429/);
  assert.equal(sent.failed, 1);
});

test('noop provider (not accepted) → not retried forever', async () => {
  const { deps: d } = deps({
    provider: {
      name: 'noop',
      send: async () => ({ providerMessageId: null, provider: 'noop', accepted: false }),
    },
  });
  const outcome = await deliverEmail(d, 'email-1');
  assert.equal(outcome.status, 'not_accepted');
  assert.equal(outcome.retryable, false);
});

// ---- Resend provider HTTP mapping (stub global fetch) ----------------------

test('ResendProvider posts to Resend API and parses the message id', async () => {
  const calls: Array<{ url: string; body: any }> = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any, init: any) => {
    calls.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ id: 're_123' }), { status: 200 });
  }) as typeof fetch;

  try {
    const provider = new ResendProvider('key', 'LifeNest <no-reply@x.io>');
    const result = await provider.send({
      to: 'a@b.com',
      subject: 'Hi',
      html: '<p>h</p>',
      text: 'h',
    });
    assert.equal(result.accepted, true);
    assert.equal(result.providerMessageId, 're_123');
    assert.match(calls[0].url, /api\.resend\.com/);
    assert.deepEqual(calls[0].body.to, ['a@b.com']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('ResendProvider throws on non-2xx (so the queue retries)', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response('rate limited', { status: 429 })) as typeof fetch;
  try {
    const provider = new ResendProvider('key', 'from@x.io');
    await assert.rejects(
      () => provider.send({ to: 'a@b.com', subject: 's', html: 'h', text: 't' }),
      /Resend send failed \(429\)/,
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

// Provider selection precedence (Resend > SES > Postmark > Noop) is covered by
// tsc typecheck + CI; createEmailProvider imports @nestjs/common (Logger) and the
// extensionless provider imports resolve under the CommonJS build, not under
// this strip-only ESM test runner.
