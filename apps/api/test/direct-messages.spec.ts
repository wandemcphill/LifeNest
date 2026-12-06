import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';
import type {
  DirectMessageStore,
  StoredDirectMessage,
  StoredDirectMessageThread,
} from '../src/modules/messages/messages.store';

class TestHttpException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'TestHttpException';
  }
}

const nestCommonStub = {
  BadRequestException: class BadRequestException extends TestHttpException {},
  Injectable: () => () => undefined,
  Inject: () => () => undefined,
  NotFoundException: class NotFoundException extends TestHttpException {},
  UnauthorizedException: class UnauthorizedException extends TestHttpException {},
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

  return originalLoad(request, parent, isMain);
};

const { DirectMessagesService } = require('../src/modules/messages/messages.service') as typeof import(
  '../src/modules/messages/messages.service'
);

class MemoryDirectMessageStore implements DirectMessageStore {
  private readonly threads: StoredDirectMessageThread[] = [];

  async listForUser(userId: string): Promise<StoredDirectMessageThread[]> {
    return this.threads
      .filter((thread) => thread.participantIds.includes(userId))
      .map((thread) => cloneThread(thread));
  }

  async findById(threadId: string): Promise<StoredDirectMessageThread | undefined> {
    const thread = this.threads.find((item) => item.id === threadId);
    return thread ? cloneThread(thread) : undefined;
  }

  async findByParticipantKey(participantKey: string): Promise<StoredDirectMessageThread | undefined> {
    const thread = this.threads.find((item) => item.participantKey === participantKey);
    return thread ? cloneThread(thread) : undefined;
  }

  async createThread(thread: StoredDirectMessageThread): Promise<StoredDirectMessageThread> {
    if (this.threads.some((item) => item.participantKey === thread.participantKey)) {
      throw new Error('duplicate participant key');
    }

    const stored = cloneThread({
      ...thread,
      lastReadAtByUserId: Object.fromEntries(thread.participantIds.map((id) => [id, null])),
    });
    this.threads.push(stored);
    return cloneThread(stored);
  }

  async addMessage(threadId: string, message: StoredDirectMessage): Promise<void> {
    const thread = this.threads.find((item) => item.id === threadId);
    if (!thread) {
      throw new Error('Direct message thread was not found.');
    }

    thread.messages.push({ ...message });
    thread.updatedAt = message.createdAt;
  }

  async markRead(threadId: string, userId: string, readAt: string): Promise<void> {
    const thread = this.threads.find((item) => item.id === threadId);
    if (!thread || !thread.participantIds.includes(userId)) {
      throw new Error('Direct message thread was not found.');
    }
    thread.lastReadAtByUserId = {
      ...(thread.lastReadAtByUserId || {}),
      [userId]: readAt,
    };
  }
}

function cloneThread(thread: StoredDirectMessageThread): StoredDirectMessageThread {
  return {
    ...thread,
    participantIds: [...thread.participantIds],
    lastReadAtByUserId: { ...(thread.lastReadAtByUserId || {}) },
    messages: thread.messages.map((message) => ({ ...message })),
  };
}

function service() {
  return new DirectMessagesService(new MemoryDirectMessageStore());
}

test('direct message inbox is empty until a signed-in participant sends one', async () => {
  const messages = service();

  await assert.rejects(
    () => messages.listInbox(undefined),
    (error: unknown) => error instanceof nestCommonStub.UnauthorizedException,
  );
  await assert.rejects(
    () => messages.listInbox({ id: '   ' }),
    (error: unknown) => error instanceof nestCommonStub.UnauthorizedException,
  );

  const inbox = await messages.listInbox({ id: 'user-1' });
  assert.deepEqual(inbox, { threads: [] });
  assert.equal(JSON.stringify(inbox).includes('Anonymous'), false);
  assert.equal(JSON.stringify(inbox).includes('Ada'), false);
});

test('direct messages stay inside the participant set and ignore a forged sender', async () => {
  const messages = service();
  const opened = await messages.openThread(
    { id: 'user-1' },
    {
      recipientId: ' user-2 ',
      body: '  Hello  ',
      senderId: 'someone-else',
    } as { recipientId: string; body: string },
  );

  assert.equal(opened.messages.length, 1);
  assert.equal(opened.messages[0].body, 'Hello');
  assert.equal(opened.messages[0].senderId, 'user-1');
  assert.deepEqual(
    opened.participants.map((participant) => participant.userId),
    ['user-1', 'user-2'],
  );

  const sent = await messages.sendMessage(
    { id: 'user-2' },
    opened.id,
    { body: 'Reply', senderId: 'user-1' } as { body: string },
  );
  assert.equal(sent.senderId, 'user-2');
  assert.equal(sent.body, 'Reply');

  const detail = await messages.getThread({ id: 'user-1' }, opened.id);
  assert.deepEqual(
    detail.messages.map((message) => message.senderId),
    ['user-1', 'user-2'],
  );

  const inbox = await messages.listInbox({ id: 'user-2' });
  assert.equal(inbox.threads.length, 1);
  assert.equal(inbox.threads[0].lastMessage?.body, 'Reply');
  assert.equal(inbox.threads[0].lastMessage?.senderId, 'user-2');
  assert.equal(inbox.threads[0].unreadCount, 1);

  const marked = await messages.markRead({ id: 'user-2' }, opened.id);
  assert.equal(marked.unreadCount, 0);
  assert.ok(marked.lastReadAt);
  assert.equal((await messages.listInbox({ id: 'user-2' })).threads[0]?.unreadCount, 0);
  assert.equal((await messages.listInbox({ id: 'user-1' })).threads[0]?.unreadCount, 1);
  assert.deepEqual(await messages.unreadTotal({ id: 'user-1' }), { unread: 1 });
  assert.deepEqual(await messages.unreadTotal({ id: 'user-2' }), { unread: 0 });

  const outsider = { id: 'user-3' };
  await assert.rejects(
    () => messages.getThread(outsider, opened.id),
    (error: unknown) => error instanceof nestCommonStub.NotFoundException,
  );
  await assert.rejects(
    () => messages.sendMessage(outsider, opened.id, { body: 'Nope' }),
    (error: unknown) => error instanceof nestCommonStub.NotFoundException,
  );
  assert.deepEqual(await messages.listInbox(outsider), { threads: [] });
  assert.deepEqual(await messages.unreadTotal(outsider), { unread: 0 });
});

test('unread total sums across threads for the signed-in participant only', async () => {
  const messages = service();
  const withTwo = await messages.openThread(
    { id: 'user-1' },
    { recipientId: 'user-2', body: 'Hello A' },
  );
  const withThree = await messages.openThread(
    { id: 'user-1' },
    { recipientId: 'user-3', body: 'Hello B' },
  );
  await messages.sendMessage({ id: 'user-2' }, withTwo.id, { body: 'Reply A1' });
  await messages.sendMessage({ id: 'user-2' }, withTwo.id, { body: 'Reply A2' });
  await messages.sendMessage({ id: 'user-3' }, withThree.id, { body: 'Reply B1' });

  const inbox = await messages.listInbox({ id: 'user-1' });
  const expected = inbox.threads.reduce((sum, thread) => sum + thread.unreadCount, 0);
  assert.equal(expected, 3);
  assert.deepEqual(await messages.unreadTotal({ id: 'user-1' }), { unread: expected });
  assert.equal((await messages.listInbox({ id: 'user-2' })).threads.length, 1);

  await messages.markRead({ id: 'user-1' }, withTwo.id);
  assert.deepEqual(await messages.unreadTotal({ id: 'user-1' }), { unread: 1 });
  assert.deepEqual(await messages.unreadTotal({ id: 'user-3' }), { unread: 1 });
});

test('opening the same participants reuses the thread and rejects empty text', async () => {
  const messages = service();
  const first = await messages.openThread(
    { id: 'user-1' },
    { participantIds: ['user-2', 'user-1'] },
  );
  const second = await messages.openThread(
    { id: 'user-2' },
    { participantIds: ['user-1'], body: 'Still here' },
  );

  assert.equal(second.id, first.id);
  assert.equal(second.messages.length, 1);
  assert.equal((await messages.listInbox({ id: 'user-1' })).threads.length, 1);

  await assert.rejects(
    () => messages.sendMessage({ id: 'user-1' }, first.id, { body: '   ' }),
    (error: unknown) => error instanceof nestCommonStub.BadRequestException,
  );
  await assert.rejects(
    () => messages.openThread({ id: 'user-1' }, { participantIds: ['user-1'] }),
    (error: unknown) => error instanceof nestCommonStub.BadRequestException,
  );
  await assert.rejects(
    () => messages.getThread({ id: 'user-1' }, 'missing-thread'),
    (error: unknown) => error instanceof nestCommonStub.NotFoundException,
  );
});
