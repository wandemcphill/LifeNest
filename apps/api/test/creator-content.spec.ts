import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestBadRequestException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'BadRequestException';
  }
}

class TestNotFoundException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'NotFoundException';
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
  NotFoundException: TestNotFoundException,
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

const { CreatorContentService } = require('../src/modules/creator-content/creator-content.service') as typeof import(
  '../src/modules/creator-content/creator-content.service'
);

test('creates a draft and lists it back for the owning creator only', () => {
  const service = new CreatorContentService();
  const draft = service.createContent('creator-1', {
    title: 'Morning routine',
    body: 'A five minute grounding routine.',
    category: 'wellness',
    tags: ['routine'],
  });

  assert.equal(draft.status, 'draft');
  assert.ok(draft.id);
  assert.deepEqual(service.listContent('creator-1').map((item) => item.id), [draft.id]);
  assert.deepEqual(service.listContent('creator-2'), []);
});

test('rejects a draft missing title or body', () => {
  const service = new CreatorContentService();

  assert.throws(
    () => service.createContent('creator-1', { title: '', body: 'body' }),
    TestBadRequestException,
  );
  assert.throws(
    () => service.createContent('creator-1', { title: 'title', body: '' }),
    TestBadRequestException,
  );
});

test('scheduling requires a future timestamp and flips status to scheduled', () => {
  const service = new CreatorContentService();
  const draft = service.createContent('creator-1', { title: 'Post', body: 'Body' });

  assert.throws(
    () => service.scheduleContent('creator-1', draft.id, 'not-a-date'),
    TestBadRequestException,
  );
  assert.throws(
    () =>
      service.scheduleContent('creator-1', draft.id, new Date(Date.now() - 1000).toISOString()),
    TestBadRequestException,
  );

  const future = new Date(Date.now() + 60_000).toISOString();
  const scheduled = service.scheduleContent('creator-1', draft.id, future);
  assert.equal(scheduled.status, 'scheduled');
  assert.equal(scheduled.scheduledFor, future);
});

test('scheduled content auto-publishes once the scheduled time has passed', async () => {
  const service = new CreatorContentService();
  const draft = service.createContent('creator-1', { title: 'Post', body: 'Body' });
  const nearFuture = new Date(Date.now() + 10).toISOString();
  service.scheduleContent('creator-1', draft.id, nearFuture);

  await new Promise((resolve) => setTimeout(resolve, 50));
  const published = service.getContent('creator-1', draft.id);

  assert.equal(published.status, 'published');
  assert.ok(published.publishedAt);
  assert.equal(published.scheduledFor, undefined);
});

test('unscheduling returns content to draft', () => {
  const service = new CreatorContentService();
  const draft = service.createContent('creator-1', { title: 'Post', body: 'Body' });
  service.scheduleContent('creator-1', draft.id, new Date(Date.now() + 60_000).toISOString());

  const unscheduled = service.unscheduleContent('creator-1', draft.id);
  assert.equal(unscheduled.status, 'draft');
  assert.equal(unscheduled.scheduledFor, undefined);

  assert.throws(
    () => service.unscheduleContent('creator-1', draft.id),
    TestBadRequestException,
  );
});

test('publishing sets publishedAt and archived content can no longer be mutated', () => {
  const service = new CreatorContentService();
  const draft = service.createContent('creator-1', { title: 'Post', body: 'Body' });

  const published = service.publishContent('creator-1', draft.id);
  assert.equal(published.status, 'published');
  assert.ok(published.publishedAt);

  const archived = service.archiveContent('creator-1', draft.id);
  assert.equal(archived.status, 'archived');

  assert.throws(
    () => service.updateContent('creator-1', draft.id, { title: 'New title' }),
    TestBadRequestException,
  );
});

test('only drafts can be deleted, and content is scoped per creator', () => {
  const service = new CreatorContentService();
  const draft = service.createContent('creator-1', { title: 'Post', body: 'Body' });
  service.publishContent('creator-1', draft.id);

  assert.throws(
    () => service.deleteContent('creator-1', draft.id),
    TestBadRequestException,
  );

  assert.throws(
    () => service.getContent('creator-2', draft.id),
    TestNotFoundException,
  );

  const otherDraft = service.createContent('creator-1', { title: 'Draft', body: 'Body' });
  const deleted = service.deleteContent('creator-1', otherDraft.id);
  assert.equal(deleted.id, otherDraft.id);
  assert.throws(
    () => service.getContent('creator-1', otherDraft.id),
    TestNotFoundException,
  );
});
