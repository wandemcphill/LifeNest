import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPushContent,
  deliverPushNotification,
  type FcmDeliveryResult,
  type PushDeliveryDeps,
  type PushDeliveryRecord,
} from '../src/modules/notifications/push-delivery.ts';

type PartialPayload = Parameters<typeof deliverPushNotification>[1];

function payload(overrides: Partial<PartialPayload> = {}): PartialPayload {
  return {
    notificationId: 'notif-1',
    userId: 'user-1',
    type: 'chat_message',
    dedupeKey: 'dedupe-1',
    sensitivePreviewPolicy: 'safe_summary',
    targetRoute: '/chat/1',
    requestedAt: '2026-06-22T10:00:00.000Z',
    ...overrides,
  } as PartialPayload;
}

function deps(overrides: Partial<PushDeliveryDeps> = {}): {
  deps: PushDeliveryDeps;
  records: PushDeliveryRecord[];
  sent: Array<{ tokens: string[] }>;
} {
  const records: PushDeliveryRecord[] = [];
  const sent: Array<{ tokens: string[] }> = [];
  const base: PushDeliveryDeps = {
    isProviderConfigured: () => true,
    resolveTokens: async () => ['tok-a', 'tok-b'],
    loadContent: async () => ({ title: 'New message', body: 'Hello there' }),
    sendToTokens: async (tokens): Promise<FcmDeliveryResult> => {
      sent.push({ tokens });
      return {
        successCount: tokens.length,
        failureCount: 0,
        invalidTokens: [],
        providerMessageIds: tokens.map((_, i) => `projects/x/messages/${i}`),
      };
    },
    recordDelivery: async (r) => {
      records.push(r);
    },
  };
  return { deps: { ...base, ...overrides }, records, sent };
}

test('delivers via FCM and records real provider message IDs', async () => {
  const { deps: d, records, sent } = deps();
  const outcome = await deliverPushNotification(d, payload());

  assert.equal(outcome.status, 'delivered');
  assert.equal(outcome.retryable, false);
  assert.equal(outcome.successCount, 2);
  assert.equal(outcome.providerMessageIds.length, 2);
  assert.match(outcome.providerMessageIds[0], /messages/);
  assert.equal(sent.length, 1, 'FCM dispatch must actually be called');
  assert.equal(records.length, 1);
  assert.equal(records[0].provider, 'fcm');
  assert.ok(outcome.deliveredAt, 'deliveredAt set on success');
});

test('no device tokens → terminal, non-retryable, no fabricated success', async () => {
  const { deps: d, sent } = deps({ resolveTokens: async () => [] });
  const outcome = await deliverPushNotification(d, payload());

  assert.equal(outcome.status, 'no_device_tokens');
  assert.equal(outcome.retryable, false);
  assert.equal(outcome.successCount, 0);
  assert.equal(outcome.deliveredAt, null);
  assert.equal(sent.length, 0);
});

test('provider not configured → terminal, non-retryable', async () => {
  const { deps: d } = deps({ isProviderConfigured: () => false });
  const outcome = await deliverPushNotification(d, payload());
  assert.equal(outcome.status, 'provider_not_configured');
  assert.equal(outcome.retryable, false);
});

test('zero successes with live tokens → retryable failure', async () => {
  const { deps: d } = deps({
    sendToTokens: async (tokens) => ({
      successCount: 0,
      failureCount: tokens.length,
      invalidTokens: [],
      providerMessageIds: [],
    }),
  });
  const outcome = await deliverPushNotification(d, payload());
  assert.equal(outcome.status, 'provider_failed');
  assert.equal(outcome.retryable, true);
});

test('thrown FCM error → retryable', async () => {
  const { deps: d } = deps({
    sendToTokens: async () => {
      throw new Error('FCM 503');
    },
  });
  const outcome = await deliverPushNotification(d, payload());
  assert.equal(outcome.status, 'provider_failed');
  assert.equal(outcome.retryable, true);
  assert.match(outcome.error ?? '', /FCM 503/);
});

test('partial delivery is recorded and counts invalid token removals', async () => {
  const { deps: d } = deps({
    sendToTokens: async () => ({
      successCount: 1,
      failureCount: 1,
      invalidTokens: ['tok-b'],
      providerMessageIds: ['projects/x/messages/0'],
    }),
  });
  const outcome = await deliverPushNotification(d, payload());
  assert.equal(outcome.status, 'partially_delivered');
  assert.equal(outcome.retryable, false);
  assert.equal(outcome.invalidTokensRemoved, 1);
});

test('preview policy "none" hides sensitive content', () => {
  const content = buildPushContent(payload({ sensitivePreviewPolicy: 'none' }), {
    title: 'Lab result ready',
    body: 'Your HIV test result is positive',
  });
  assert.equal(content.title, 'LifeNest');
  assert.doesNotMatch(content.body, /HIV|positive/);
});

test('preview policy "generic" shows title but not body details', () => {
  const content = buildPushContent(payload({ sensitivePreviewPolicy: 'generic' }), {
    title: 'New message from Dr. Smith',
    body: 'Detailed sensitive content',
  });
  assert.equal(content.title, 'New message from Dr. Smith');
  assert.doesNotMatch(content.body, /Detailed sensitive content/);
});

test('preview policy "safe_summary" shows full stored content', () => {
  const content = buildPushContent(payload({ sensitivePreviewPolicy: 'safe_summary' }), {
    title: 'New message',
    body: 'You have a reply',
  });
  assert.equal(content.title, 'New message');
  assert.equal(content.body, 'You have a reply');
});
