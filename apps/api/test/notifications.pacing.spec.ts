import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';
import { createTestNotificationService } from './helpers/notification-test-repository';

class TestBadRequestException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'BadRequestException';
  }
}

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  BadRequestException: TestBadRequestException,
  Injectable: () => () => undefined,
  Optional: () => () => undefined,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }

  return originalLoad(request, parent, isMain);
};

const { NotificationService } = require('../src/modules/notifications/notification.service') as typeof import(
  '../src/modules/notifications/notification.service'
);

test('quiet hours defer non-critical immediate notifications', async () => {
  const notifications = createTestNotificationService(NotificationService);

  const result = await notifications.enqueueDurable({
    userId: 'user-quiet',
    type: 'support_thread_update',
    body: 'A peer replied in your support thread.',
    channels: ['in_app', 'push'],
    deliverNow: true,
    quietHours: {
      active: true,
      startsAt: '22:00',
      endsAt: '07:00',
      timezone: 'Africa/Lagos',
    },
    deferPolicy: 'respect_quiet_hours',
    deferUntil: '2026-05-29T06:00:00.000Z',
  });

  assert.equal(result.status, 'queued');
  assert.equal(result.priority, 'normal');
  assert.equal(result.safetyCritical, false);
  assert.equal(result.deliveredAt, undefined);
  assert.equal(result.scheduledFor, '2026-05-29T06:00:00.000Z');
  assert.equal(result.pacing.deferred, true);
  assert.equal(result.pacing.deferUntil, '2026-05-29T06:00:00.000Z');
  assert.equal(result.pacing.quietHours.active, true);
  assert.equal(result.pacing.quietHours.timezone, 'Africa/Lagos');
  assert.ok(result.tags.includes('support'));
  assert.deepEqual(result.channels, ['in_app']);
  assert.equal(result.state, 'unread');
});

test('safety critical notifications override quiet-hours deferral', async () => {
  const notifications = createTestNotificationService(NotificationService);

  const result = await notifications.enqueueDurable({
    userId: 'user-safety',
    type: 'moderation_alert',
    body: 'A safety review needs immediate attention.',
    channels: ['in_app', 'push', 'sms'],
    deliverNow: true,
    safetyCritical: true,
    quietHours: {
      active: true,
      startsAt: '22:00',
      endsAt: '07:00',
      timezone: 'Africa/Lagos',
    },
    deferPolicy: 'defer_unless_safety_critical',
    deferUntil: '2026-05-29T06:00:00.000Z',
  });

  assert.equal(result.status, 'delivered');
  assert.equal(result.priority, 'urgent');
  assert.equal(result.safetyCritical, true);
  assert.ok(result.deliveredAt);
  assert.equal(result.scheduledFor, undefined);
  assert.equal(result.pacing.deferred, false);
  assert.equal(result.pacing.deferUntil, undefined);
  assert.equal(result.pacing.overrideReason, 'safety_critical');
  assert.ok(result.tags.includes('moderation'));
  assert.deepEqual(result.channels, ['in_app']);
});

test('creator action notifications get creator tags when omitted', async () => {
  const notifications = createTestNotificationService(NotificationService);

  const result = await notifications.enqueueDurable({
    userId: 'creator-1',
    type: 'creator_action',
    metadata: {
      action: 'tip',
      reelId: 'reel-1',
    },
  });

  assert.equal(result.title, 'Creator activity');
  assert.deepEqual(result.tags, ['creator_action', 'creator_tip']);
  assert.equal(result.pacing.deferred, false);
  assert.equal(result.pacing.deferPolicy, 'respect_quiet_hours');
});
