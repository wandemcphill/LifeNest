import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';
import type { EmailQueuePayload, EmailSendResult } from '../src/modules/email/email.types';
import type { SmsQueuePayload, SmsSendResult } from '../src/modules/sms/sms.types';
import type { PushQueuePayload, PushSendResult } from '../src/modules/push/push.types';

declare module '@nestjs/common';
declare module 'bullmq';

const nestCommonStub = {
  Injectable: () => () => undefined,
  Optional: () => () => undefined,
  BadRequestException: class BadRequestException extends Error {},
};
const bullMqStub = {
  Queue: class Queue {
    async add(_name: string, _payload: unknown, options: { jobId?: string } = {}) {
      return { id: options.jobId };
    }

    async close() {
      return undefined;
    }
  },
  Worker: class Worker {
    on() {
      return this;
    }

    async close() {
      return undefined;
    }
  },
  QueueEvents: class QueueEvents {
    on() {
      return this;
    }

    async close() {
      return undefined;
    }
  },
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }
  if (request === 'bullmq') {
    return bullMqStub;
  }

  return originalLoad(request, parent, isMain);
};

const { EmailService } = require('../src/modules/email/email.service') as typeof import(
  '../src/modules/email/email.service'
);
const { SmsService } = require('../src/modules/sms/sms.service') as typeof import(
  '../src/modules/sms/sms.service'
);
const { PushService } = require('../src/modules/push/push.service') as typeof import(
  '../src/modules/push/push.service'
);
const { NotificationService } = require('../src/modules/notifications/notification.service') as typeof import(
  '../src/modules/notifications/notification.service'
);

test('email, sms, and push services enqueue stable message ids instead of sending inline', async () => {
  const emailQueue = new FakeQueue<EmailQueuePayload, EmailSendResult>('email');
  const smsQueue = new FakeQueue<SmsQueuePayload, SmsSendResult>('sms');
  const pushQueue = new FakeQueue<PushQueuePayload, PushSendResult>('push');
  const email = new EmailService(emailQueue as any);
  const sms = new SmsService(smsQueue as any);
  const push = new PushService(pushQueue as any);

  const emailResult = await email.send({
    messageId: 'email-attempt-1',
    to: 'patient@example.test',
    subject: 'Welcome',
    text: 'Hello',
  });
  assert.equal(emailResult.accepted, true);
  assert.equal(emailQueue.jobs[0].jobId, 'email-attempt-1');
  assert.equal(emailQueue.jobs[0].payload.text, 'Hello');

  const smsResult = await sms.send({
    messageId: 'sms-attempt-1',
    to: '+15550000000',
    body: 'Verification code',
  });
  assert.equal(smsResult.accepted, true);
  assert.equal(smsQueue.jobs[0].jobId, 'sms-attempt-1');

  await withEnv({ PUSH_PROVIDER: 'fcm' }, async () => {
    const pushResult = await push.send({
      messageId: 'push-attempt-1',
      token: 'device-token',
      title: 'LifeNest update',
    });
    assert.equal(pushResult.accepted, true);
    assert.equal(pushQueue.jobs[0].jobId, 'push-attempt-1');
  });
});

test('notification service routes explicit external channels through channel queues', async () => {
  const repository = new MemoryNotificationRepository();
  const emailQueue = new FakeQueue<EmailQueuePayload, EmailSendResult>('email');
  const smsQueue = new FakeQueue<SmsQueuePayload, SmsSendResult>('sms');
  const pushQueue = new FakeQueue<PushQueuePayload, PushSendResult>('push');
  const notifications = new NotificationService(
    undefined,
    repository as any,
    undefined,
    new EmailService(emailQueue as any),
    new SmsService(smsQueue as any),
    new PushService(pushQueue as any),
  );

  await withEnv({ PUSH_PROVIDER: 'fcm' }, async () => {
    const notification = await notifications.enqueueDurable({
      userId: 'user-1',
      type: 'consultation_update',
      title: 'Consultation update',
      body: 'Your consultation has an update.',
      channels: ['in_app', 'email', 'sms', 'push'],
      metadata: {
        email: 'patient@example.test',
        phone: '+15550000000',
        deviceToken: 'device-token',
      },
    });

    assert.equal(emailQueue.jobs[0].payload.messageId, `notification:${notification.id}:email`);
    assert.equal(smsQueue.jobs[0].payload.messageId, `notification:${notification.id}:sms`);
    assert.equal(pushQueue.jobs[0].payload.messageId, `notification:${notification.id}:push`);
  });
});

class FakeQueue<TPayload extends { messageId: string }, TResult extends { accepted: boolean; retryable: boolean }> {
  readonly jobs: Array<{ payload: TPayload; jobId?: string }> = [];

  constructor(private readonly channel: string) {}

  async enqueue(payload: TPayload, jobId?: string): Promise<TResult> {
    this.jobs.push({ payload, jobId });
    return {
      accepted: true,
      providerMessageId: `${this.channel}:${jobId || payload.messageId}`,
      retryable: false,
      provider: 'bullmq',
    } as unknown as TResult;
  }
}

class MemoryNotificationRepository {
  private readonly rows = new Map<string, any>();

  async create(notification: any) {
    this.rows.set(notification.id, notification);
    return notification;
  }

  async findById(notificationId: string) {
    return this.rows.get(notificationId);
  }

  async findByDedupeKey(dedupeKey: string) {
    return [...this.rows.values()].find((row) => row.dedupeKey === dedupeKey);
  }

  async list() {
    return [...this.rows.values()];
  }

  async unreadCount() {
    return 0;
  }

  async updateState(notificationId: string, state: string, patch: Record<string, unknown> = {}) {
    const row = { ...this.rows.get(notificationId), ...patch, state };
    this.rows.set(notificationId, row);
    return row;
  }

  async markAllRead(userId: string) {
    return { userId, updated: 0 };
  }

  async updateStatus(notificationId: string, status: string, patch: Record<string, unknown> = {}) {
    const row = { ...this.rows.get(notificationId), ...patch, status };
    this.rows.set(notificationId, row);
    return row;
  }
}

async function withEnv(
  values: Record<string, string>,
  callback: () => Promise<void>,
): Promise<void> {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(values)) {
    previous.set(key, process.env[key]);
    process.env[key] = value;
  }

  try {
    await callback();
  } finally {
    for (const [key, value] of previous.entries()) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

test.after(() => {
  moduleWithLoad._load = originalLoad;
});
