import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';
import {
  createTestNotificationService,
  TestNotificationRepository,
} from './helpers/notification-test-repository';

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

test('durable notification repository survives service restart and syncs unread state', async () => {
  const repository = new TestNotificationRepository();
  const firstRuntime = createTestNotificationService(NotificationService, repository);

  const created = await firstRuntime.enqueueDurable({
    userId: 'multi-device-user',
    type: 'chat_message',
    title: 'New message',
    body: 'You have a new LifeNest message.',
    channels: ['email', 'sms', 'push'],
    payload: { threadId: 'thread-1' },
    dedupeKey: 'chat:thread-1:message-1',
  });

  assert.equal(created.state, 'unread');
  assert.deepEqual(created.channels, ['in_app']);

  const restartedRuntime = createTestNotificationService(NotificationService, repository);
  const afterRestart = await restartedRuntime.listNotifications('multi-device-user');
  assert.equal(afterRestart.length, 1);
  assert.equal(afterRestart[0].id, created.id);
  assert.deepEqual(afterRestart[0].payload, { threadId: 'thread-1' });

  assert.deepEqual(await firstRuntime.unreadCount('multi-device-user'), {
    userId: 'multi-device-user',
    unread: 1,
  });

  const read = await restartedRuntime.markRead(created.id);
  assert.equal(read.state, 'read');
  assert.equal(read.status, 'read');
  assert.ok(read.readAt);

  assert.deepEqual(await firstRuntime.unreadCount('multi-device-user'), {
    userId: 'multi-device-user',
    unread: 0,
  });
});

test('dedupe key returns the original durable notification on replay', async () => {
  const repository = new TestNotificationRepository();
  const notifications = createTestNotificationService(NotificationService, repository);

  const first = await notifications.enqueueDurable({
    userId: 'creator-dedupe',
    type: 'nestreel_appreciation',
    body: 'Your reel received an appreciation.',
    dedupeKey: 'appreciation:receipt-1',
    payload: { receiptId: 'receipt-1' },
  });
  const replay = await notifications.enqueueDurable({
    userId: 'creator-dedupe',
    type: 'nestreel_appreciation',
    body: 'Your reel received an appreciation.',
    dedupeKey: 'appreciation:receipt-1',
    payload: { receiptId: 'receipt-1' },
  });

  assert.equal(replay.id, first.id);
  assert.equal((await notifications.listNotifications('creator-dedupe')).length, 1);
});

test('mark-all-read and archive preserve multi-device inbox consistency', async () => {
  const repository = new TestNotificationRepository();
  const deviceA = createTestNotificationService(NotificationService, repository);
  const deviceB = createTestNotificationService(NotificationService, repository);

  const first = await deviceA.createConsultationNotification('patient-sync', 'booked', {
    consultationId: 'consult-1',
  });
  await deviceA.createWalletNotification('patient-sync', 'refund', {
    reference: 'refund-1',
  });

  const result = await deviceB.markAllRead('patient-sync');
  assert.equal(result.updated, 2);
  assert.equal((await deviceA.unreadCount('patient-sync')).unread, 0);

  const archived = await deviceA.archive(first.id);
  assert.equal(archived.state, 'archived');
  assert.equal((await deviceB.listNotifications('patient-sync', 'archived')).length, 1);
});

test('durable notification creation enqueues privacy-safe in-app delivery jobs', async () => {
  const repository = new TestNotificationRepository();
  const enqueued: any[] = [];
  const queueRegistry = {
    async enqueue(
      queueName: string,
      jobName: string | undefined,
      payload: Record<string, unknown>,
      options: Record<string, unknown>,
    ) {
      enqueued.push({ queueName, jobName, payload, options });
      return { id: options.jobId };
    },
  };
  const notifications = createTestNotificationService(
    NotificationService,
    repository,
    queueRegistry,
  );

  const created = await notifications.enqueueDurable({
    userId: 'patient-delivery',
    type: 'consultation_starting',
    dedupeKey: 'consultation:start:room-1',
    payload: {
      consultationId: 'consult-1',
      targetRoute: '/consultations/room-1',
    },
  });

  assert.equal(enqueued.length, 1);
  assert.equal(enqueued[0].queueName, 'push-notifications');
  assert.equal(enqueued[0].jobName, undefined);
  assert.deepEqual(enqueued[0].options, {
    jobId: 'notification_consultation_start_room-1',  // dedupeKey colons sanitised to underscores
    delayMs: undefined,
  });
  assert.deepEqual(enqueued[0].payload, {
    notificationId: created.id,
    userId: 'patient-delivery',
    type: 'consultation_starting',
    dedupeKey: 'consultation:start:room-1',
    sensitivePreviewPolicy: 'generic',
    targetRoute: '/consultations/room-1',
    requestedAt: created.createdAt,
  });
});
