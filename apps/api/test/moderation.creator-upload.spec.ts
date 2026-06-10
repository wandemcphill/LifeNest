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

const { ModerationService } = require('../src/modules/moderation/moderation.service') as typeof import(
  '../src/modules/moderation/moderation.service'
);

test('creator upload metadata queues human review with amplification locked', () => {
  const moderation = new ModerationService();

  const result = moderation.submitCreatorUploadMetadata({
    creatorId: 'creator-1',
    uploadId: 'upload-1',
    title: 'Grounding before a creator room',
    caption: 'A calm preview for a replay description.',
    category: 'general_wellness',
    tags: ['creator', 'replay'],
  });

  assert.equal(result.resultType, 'creator_upload_metadata_submission');
  assert.equal(result.status, 'moderator_review_queued');
  assert.equal(result.reviewGate, 'human_review');
  assert.equal(result.metadataOnly, true);
  assert.equal(result.mediaAccepted, false);
  assert.equal(result.publishAllowed, false);
  assert.equal(result.amplificationAllowed, false);
  assert.equal(result.humanReviewRequired, true);
  assert.equal(result.healthClaimReviewRequired, false);
  assert.ok(result.moderationCaseId);
});

test('creator upload health claims require medical review', () => {
  const moderation = new ModerationService();

  const result = moderation.submitCreatorUploadMetadata({
    creatorId: 'creator-1',
    uploadId: 'upload-2',
    title: 'How I reversed diabetes with routines',
    caption: 'Creator metadata declaring a health claim for review.',
    declaresHealthClaim: true,
    healthClaims: ['diabetes reversal'],
  });

  assert.equal(result.status, 'medical_review_required');
  assert.equal(result.reviewGate, 'medical_safety_review');
  assert.equal(result.healthClaimReviewRequired, true);
  assert.equal(result.safeResponseRequired, true);
  assert.equal(result.amplificationAllowed, false);
  assert.ok(result.signalCodes.includes('medical_health_claim'));
  assert.ok(result.requiredActions.includes('medical_safety_review_required'));
});

test('creator upload crisis language escalates safety review without publishing', () => {
  const moderation = new ModerationService();

  const result = moderation.submitCreatorUploadMetadata({
    creatorId: 'creator-1',
    uploadId: 'upload-crisis',
    title: 'I cannot breathe during workouts',
    caption: 'Creator metadata says chest pain and cannot breathe after a routine.',
    category: 'fitcircle',
  });

  assert.equal(result.status, 'safety_escalated');
  assert.equal(result.reviewGate, 'crisis_escalation');
  assert.equal(result.publishAllowed, false);
  assert.equal(result.amplificationAllowed, false);
  assert.equal(result.safeResponseRequired, true);
  assert.ok(result.signalCodes.includes('medical_emergency'));
  assert.ok(result.requiredActions.includes('urgent_safety_triage'));
  assert.ok(result.moderationCaseId);

  const [caseRecord] = moderation.listCases();
  assert.equal(caseRecord.id, result.moderationCaseId);
  assert.equal(caseRecord.status, 'medical_escalated');
  assert.equal(caseRecord.source, 'creator_upload_metadata');
  assert.equal(caseRecord.escalationStatus, 'emergency_care');
});

test('creator upload moderation rejects real media payloads', () => {
  const moderation = new ModerationService();

  assert.throws(
    () =>
      moderation.submitCreatorUploadMetadata({
        title: 'Replay metadata',
        caption: 'Metadata only.',
        mediaUrl: 'https://example.test/video.mp4',
      } as never),
    TestBadRequestException,
  );
});

test('creator upload moderation returns metadata changes without case creation', () => {
  const moderation = new ModerationService();

  const result = moderation.submitCreatorUploadMetadata({
    title: '',
    caption: '',
  });

  assert.equal(result.status, 'metadata_changes_required');
  assert.equal(result.reviewRequired, false);
  assert.equal(result.moderationCaseId, undefined);
  assert.deepEqual(result.requiredActions, ['title_required', 'caption_required']);
});

test('moderation operational actions preserve actor, timestamp, and lock history', async () => {
  const moderation = new ModerationService();
  const result = moderation.ingestReport({
    content: 'This post says a miracle cure can replace prescriptions.',
    reason: 'medical misinformation',
    reporterId: 'member-1',
    targetId: 'post-1',
    targetType: 'post',
  });
  const caseId = result.case?.id;

  assert.ok(caseId);
  assert.equal(result.case?.amplificationLocked, true);

  const locked = await moderation.applyCaseAction(caseId, {
    action: 'lock',
    actorId: 'moderator-1',
    actorRole: 'moderator',
    note: 'Keep amplification paused while reviewing evidence.',
  });

  assert.equal(locked.status, 'in_review');
  assert.equal(locked.amplificationLocked, true);
  assert.equal(locked.lastAction?.actorId, 'moderator-1');
  assert.equal(locked.lastAction?.action, 'lock');
  assert.ok(Date.parse(locked.lastAction?.at ?? ''));
  assert.equal(locked.history.at(-1)?.actorRole, 'moderator');
  assert.equal(locked.history.at(-1)?.amplificationLocked, true);

  const resolved = await moderation.applyCaseAction(caseId, {
    action: 'approve',
    actorId: 'admin-1',
    actorRole: 'admin',
    note: 'Reviewed and approved for distribution.',
  });

  assert.equal(resolved.status, 'resolved');
  assert.equal(resolved.amplificationLocked, false);
  assert.equal(resolved.lastAction?.actorId, 'admin-1');
  assert.equal(resolved.history.at(-1)?.action, 'approve');
});

test('moderation cases hydrate from persisted rows after restart', async () => {
  const prisma = createModerationPrismaStub();
  const firstService = new ModerationService(undefined, prisma as any);
  const result = firstService.submitCreatorUploadMetadata({
    creatorId: 'creator-persisted',
    uploadId: 'upload-persisted',
    title: 'Reviewable replay',
    caption: 'Metadata that should survive restart.',
  });

  await new Promise((resolve) => setImmediate(resolve));

  const restartedService = new ModerationService(undefined, prisma as any);
  await restartedService.onModuleInit();
  const [caseRecord] = restartedService.listCases();

  assert.equal(caseRecord.id, result.moderationCaseId);
  assert.equal(caseRecord.source, 'creator_upload_metadata');
  assert.equal(caseRecord.version, 0);
  assert.equal(caseRecord.idempotencyKey, 'creator-upload:upload-persisted');
});

test('moderation actions are idempotent and reject stale writes', async () => {
  const prisma = createModerationPrismaStub();
  const moderation = new ModerationService(undefined, prisma as any);
  const result = moderation.ingestReport({
    content: 'This post says a miracle cure replaces prescriptions.',
    reason: 'medical misinformation',
    reporterId: 'member-stale',
    targetId: 'post-stale',
    targetType: 'post',
  });
  const caseId = result.case?.id;

  assert.ok(caseId);

  const first = await moderation.applyCaseAction(caseId, {
    action: 'lock',
    expectedVersion: 0,
    idempotencyKey: 'moderation-action-lock-1',
    actorId: 'moderator-stale',
    actorRole: 'moderator',
  });
  const replay = await moderation.applyCaseAction(caseId, {
    action: 'lock',
    expectedVersion: 0,
    idempotencyKey: 'moderation-action-lock-1',
    actorId: 'moderator-stale',
    actorRole: 'moderator',
  });

  assert.equal(first.version, 1);
  assert.equal(replay.version, 1);
  assert.equal(prisma.events.size, 1);
  await assert.rejects(
    () =>
      moderation.applyCaseAction(caseId, {
        action: 'unlock',
        expectedVersion: 0,
        actorId: 'moderator-stale',
        actorRole: 'moderator',
      }),
    TestBadRequestException,
  );
});

test('terminal moderation cases reject later mutations', async () => {
  const moderation = new ModerationService();
  const result = moderation.ingestReport({
    content: 'Unsafe medical advice.',
    reason: 'medical misinformation',
    targetId: 'post-terminal',
    targetType: 'post',
  });
  const caseId = result.case?.id;

  assert.ok(caseId);

  const resolved = await moderation.applyCaseAction(caseId, {
    action: 'resolve',
    expectedVersion: 0,
    actorId: 'admin-terminal',
    actorRole: 'admin',
  });

  assert.equal(resolved.status, 'resolved');
  assert.ok(resolved.resolvedAt);
  await assert.rejects(
    () =>
      moderation.applyCaseAction(caseId, {
        action: 'lock',
        expectedVersion: 1,
        actorId: 'admin-terminal',
        actorRole: 'admin',
      }),
    TestBadRequestException,
  );
});

function createModerationPrismaStub() {
  const rows = new Map<string, any>();
  const events = new Map<string, any>();

  return {
    rows,
    events,
    moderationCase: {
      async upsert(args: any) {
        const id = args.where.id;
        const existing = rows.get(id);
        const data = {
          ...(existing || {}),
          ...(existing ? args.update : args.create),
          id,
        };
        rows.set(id, data);
        return data;
      },
      async findMany() {
        return [...rows.values()];
      },
      async findUnique(args: any) {
        return rows.get(args.where.id);
      },
      async updateMany(args: any) {
        const row = rows.get(args.where.id);
        if (!row || row.version !== args.where.version) {
          return { count: 0 };
        }
        rows.set(args.where.id, {
          ...row,
          ...args.data,
        });
        return { count: 1 };
      },
    },
    moderationCaseEvent: {
      async create(args: any) {
        const key = args.data.idempotencyKey || args.data.id;
        if (events.has(key)) {
          const error = new Error('duplicate moderation event') as Error & { code?: string };
          error.code = 'P2002';
          throw error;
        }
        events.set(key, args.data);
        return args.data;
      },
    },
  };
}
