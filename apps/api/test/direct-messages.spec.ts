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
  private readonly threads: Array<
    StoredDirectMessageThread & { nextSequence: bigint }
  > = [];

  async listForUser(userId: string): Promise<StoredDirectMessageThread[]> {
    return this.threads
      .filter((thread) => thread.participantIds.includes(userId))
      .map((thread) => this.withUnread(cloneThread(thread), userId));
  }

  async findById(threadId: string, viewerId?: string): Promise<StoredDirectMessageThread | undefined> {
    const thread = this.threads.find((item) => item.id === threadId);
    if (!thread) {
      return undefined;
    }
    const cloned = cloneThread(thread);
    return viewerId ? this.withUnread(cloned, viewerId) : cloned;
  }

  async findByParticipantKey(participantKey: string): Promise<StoredDirectMessageThread | undefined> {
    const thread = this.threads.find((item) => item.participantKey === participantKey);
    return thread ? cloneThread(thread) : undefined;
  }

  async createThread(thread: StoredDirectMessageThread): Promise<StoredDirectMessageThread> {
    if (this.threads.some((item) => item.participantKey === thread.participantKey)) {
      throw new Error('duplicate participant key');
    }

    const stored = {
      ...cloneThread({
        ...thread,
        lastReadAtByUserId: Object.fromEntries(thread.participantIds.map((id) => [id, null])),
        lastReadSequenceByUserId: Object.fromEntries(thread.participantIds.map((id) => [id, null])),
      }),
      nextSequence: BigInt(1),
    };
    this.threads.push(stored);
    return cloneThread(stored);
  }

  async addMessage(threadId: string, message: StoredDirectMessage): Promise<StoredDirectMessage> {
    const thread = this.threads.find((item) => item.id === threadId);
    if (!thread) {
      throw new Error('Direct message thread was not found.');
    }

    const sequence = thread.nextSequence.toString(10);
    thread.nextSequence += BigInt(1);
    const stored = { ...message, sequence };
    thread.messages.push(stored);
    thread.updatedAt = message.createdAt;
    return { ...stored };
  }

  async markRead(
    threadId: string,
    userId: string,
    readAt: string,
    lastReadSequence: string,
  ): Promise<void> {
    const thread = this.threads.find((item) => item.id === threadId);
    if (!thread || !thread.participantIds.includes(userId)) {
      throw new Error('Direct message thread was not found.');
    }
    const latest = thread.messages.reduce<bigint>((max, message) => {
      const value = BigInt(message.sequence);
      return value > max ? value : max;
    }, BigInt(0));
    const requested = BigInt(lastReadSequence);
    const durable = latest > requested ? latest : requested;
    thread.lastReadAtByUserId = {
      ...(thread.lastReadAtByUserId || {}),
      [userId]: readAt,
    };
    thread.lastReadSequenceByUserId = {
      ...(thread.lastReadSequenceByUserId || {}),
      [userId]: durable.toString(10),
    };
  }

  /** Test helper: insert a message with a forced timestamp and id while keeping sequence order. */
  async injectMessage(
    threadId: string,
    message: Omit<StoredDirectMessage, 'sequence'> & { sequence?: string },
  ): Promise<StoredDirectMessage> {
    return this.addMessage(threadId, {
      ...message,
      sequence: message.sequence || '0',
    });
  }

  private withUnread(thread: StoredDirectMessageThread, userId: string): StoredDirectMessageThread {
    const rawCursor = thread.lastReadSequenceByUserId?.[userId];
    const cursor = typeof rawCursor === 'string' && /^\d+$/.test(rawCursor) ? BigInt(rawCursor) : null;
    const unreadCountForViewer = thread.messages.filter((message) => {
      if (message.senderId === userId) {
        return false;
      }
      if (cursor === null) {
        return true;
      }
      return BigInt(message.sequence) > cursor;
    }).length;
    return { ...thread, unreadCountForViewer };
  }
}

function cloneThread(thread: StoredDirectMessageThread): StoredDirectMessageThread {
  return {
    ...thread,
    participantIds: [...thread.participantIds],
    lastReadAtByUserId: { ...(thread.lastReadAtByUserId || {}) },
    lastReadSequenceByUserId: { ...(thread.lastReadSequenceByUserId || {}) },
    messages: thread.messages.map((message) => ({ ...message })),
  };
}

function service(store = new MemoryDirectMessageStore()) {
  return { messages: new DirectMessagesService(store), store };
}

test('direct message inbox is empty until a signed-in participant sends one', async () => {
  const { messages } = service();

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
  const { messages } = service();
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
  assert.equal(opened.messages[0].sequence, '1');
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
  assert.equal(sent.sequence, '2');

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
  assert.equal(marked.lastReadSequence, '2');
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
  await assert.rejects(
    () => messages.markRead(outsider, opened.id),
    (error: unknown) => error instanceof nestCommonStub.NotFoundException,
  );
  assert.deepEqual(await messages.listInbox(outsider), { threads: [] });
  assert.deepEqual(await messages.unreadTotal(outsider), { unread: 0 });
});

test('unread total sums across threads for the signed-in participant only', async () => {
  const { messages } = service();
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
  const { messages } = service();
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

test('message order follows sequence even when timestamps and ids conflict', async () => {
  const store = new MemoryDirectMessageStore();
  const { messages } = service(store);
  const opened = await messages.openThread(
    { id: 'user-1' },
    { recipientId: 'user-2', body: 'first' },
  );

  const sameInstant = '2026-01-01T00:00:00.000Z';
  await store.injectMessage(opened.id, {
    id: 'zzz-lexically-last',
    threadId: opened.id,
    senderId: 'user-2',
    body: 'second-same-ts',
    createdAt: sameInstant,
  });
  await store.injectMessage(opened.id, {
    id: 'aaa-lexically-first',
    threadId: opened.id,
    senderId: 'user-2',
    body: 'third-same-ts',
    createdAt: sameInstant,
  });

  const detail = await messages.getThread({ id: 'user-1' }, opened.id);
  assert.deepEqual(
    detail.messages.map((message) => message.body),
    ['first', 'second-same-ts', 'third-same-ts'],
  );
  assert.deepEqual(
    detail.messages.map((message) => message.sequence),
    ['1', '2', '3'],
  );
  assert.equal(detail.messages.at(-1)?.body, 'third-same-ts');
});

test('concurrent message allocation keeps unique increasing sequences', async () => {
  const { messages, store } = service();
  const opened = await messages.openThread({ id: 'user-1' }, { recipientId: 'user-2' });
  const results = await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      messages.sendMessage({ id: index % 2 === 0 ? 'user-1' : 'user-2' }, opened.id, {
        body: `m-${index}`,
      }),
    ),
  );

  const sequences = results.map((message) => message.sequence).sort((a, b) => Number(a) - Number(b));
  assert.deepEqual(sequences, Array.from({ length: 20 }, (_, index) => String(index + 1)));
  assert.equal(new Set(sequences).size, 20);

  const detail = await messages.getThread({ id: 'user-1' }, opened.id);
  assert.equal(detail.messages.length, 20);
  assert.deepEqual(
    detail.messages.map((message) => message.sequence),
    sequences,
  );
  assert.ok(store);
});

test('threads with more than 100 messages keep authoritative unread counts', async () => {
  const { messages } = service();
  const opened = await messages.openThread({ id: 'user-1' }, { recipientId: 'user-2', body: 'seed' });
  for (let index = 0; index < 120; index += 1) {
    await messages.sendMessage({ id: 'user-2' }, opened.id, { body: `incoming-${index}` });
  }

  const inbox = await messages.listInbox({ id: 'user-1' });
  assert.equal(inbox.threads[0]?.unreadCount, 120);
  assert.deepEqual(await messages.unreadTotal({ id: 'user-1' }), { unread: 120 });

  const marked = await messages.markRead({ id: 'user-1' }, opened.id);
  assert.equal(marked.unreadCount, 0);
  assert.equal(marked.lastReadSequence, '121');

  await messages.sendMessage({ id: 'user-2' }, opened.id, { body: 'after-read' });
  assert.equal((await messages.listInbox({ id: 'user-1' })).threads[0]?.unreadCount, 1);
});

test('mark-read followed by a new message and replayed mark-read stay participant-local', async () => {
  const { messages } = service();
  const opened = await messages.openThread({ id: 'user-1' }, { recipientId: 'user-2', body: 'hello' });
  await messages.sendMessage({ id: 'user-2' }, opened.id, { body: 'reply' });

  const firstRead = await messages.markRead({ id: 'user-1' }, opened.id);
  assert.equal(firstRead.unreadCount, 0);
  assert.equal(firstRead.lastReadSequence, '2');

  await messages.sendMessage({ id: 'user-2' }, opened.id, { body: 'after' });
  assert.equal((await messages.getThread({ id: 'user-1' }, opened.id)).unreadCount, 1);
  assert.equal((await messages.getThread({ id: 'user-2' }, opened.id)).unreadCount, 1);

  const replayed = await messages.markRead({ id: 'user-1' }, opened.id);
  assert.equal(replayed.unreadCount, 0);
  assert.equal(replayed.lastReadSequence, '3');
  assert.equal((await messages.listInbox({ id: 'user-2' })).threads[0]?.unreadCount, 1);
});
