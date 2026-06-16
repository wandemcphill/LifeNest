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

class TestUnauthorizedException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'UnauthorizedException';
  }
}

class TestForbiddenException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ForbiddenException';
  }
}

class TestServiceUnavailableException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ServiceUnavailableException';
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
  Body: () => () => undefined,
  Controller: () => () => undefined,
  Get: () => () => undefined,
  Headers: () => () => undefined,
  Injectable: () => () => undefined,
  NotFoundException: TestNotFoundException,
  OnModuleDestroy: class {},
  OnModuleInit: class {},
  Optional: () => () => undefined,
  Param: () => () => undefined,
  Post: () => () => undefined,
  Query: () => () => undefined,
  ServiceUnavailableException: TestServiceUnavailableException,
  UnauthorizedException: TestUnauthorizedException,
  ForbiddenException: TestForbiddenException,
  UseGuards: () => () => undefined,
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

  if (request === '@nestjs/passport') {
    return {
      AuthGuard: () => class TestAuthGuard {},
      PassportStrategy: () => class TestPassportStrategy {},
    };
  }

  return originalLoad(request, parent, isMain);
};

const { NestReelService } = require('../src/modules/nestreel/nestreel.service') as typeof import(
  '../src/modules/nestreel/nestreel.service'
);
const { NestReelController } = require('../src/modules/nestreel/nestreel.controller') as typeof import(
  '../src/modules/nestreel/nestreel.controller'
);

type PulseCall = {
  reelId: string;
  input: {
    action?: string;
    actorId?: string;
    creatorId?: string;
    amountCoins?: number;
    idempotencyKey?: string;
    metadata?: Record<string, unknown>;
    contentSafety?: {
      amplificationAllowed?: boolean;
      moderationStatus?: string;
      misinformationRisk?: number;
      unsafeReason?: string;
    };
  };
};

function createNestReel() {
  const calls: PulseCall[] = [];
  let sequence = 0;
  const nestPulse = {
    async recordVisibilityAction(reelId: string, input: PulseCall['input']) {
      calls.push({ reelId, input });
      const action = `${input.action ?? 'like'}`;
      const blocked =
        input.contentSafety?.amplificationAllowed === false &&
        action !== 'report';

      return {
        accepted: !blocked,
        action: {
          id: `pulse-direct-${++sequence}`,
          action,
          actorId: input.actorId ?? 'anonymous',
          amplificationBlocked:
            blocked ||
            action === 'report' ||
            input.contentSafety?.amplificationAllowed === false,
        },
      };
    },
  };

  return {
    calls,
    service: new NestReelService(nestPulse as never),
  };
}

function createNestReelWithRows(rows: Array<Record<string, unknown>>) {
  const prisma = {
    nestReel: {
      async count() {
        return rows.length;
      },
      async findMany() {
        return rows;
      },
      async upsert() {
        return undefined;
      },
    },
  };

  return {
    service: new NestReelService({} as never, prisma as never),
  };
}

function createNestReelPrismaHarness(
  inputRows: Array<Record<string, unknown>>,
  inputActions: Array<Record<string, unknown>> = [],
) {
  const rows = inputRows.map((row) => ({ ...row }));
  const actions = inputActions.map((action) => ({ ...action }));
  const prisma: Record<string, any> = {};
  const matchesWhere = (row: Record<string, unknown>, where: any): boolean => {
    if (!where) {
      return false;
    }

    if (Array.isArray(where.OR)) {
      return where.OR.some((entry: any) => matchesWhere(row, entry));
    }

    if (where.idempotencyKey !== undefined) {
      return row.idempotencyKey === where.idempotencyKey;
    }

    if (where.nestPulseActionId !== undefined) {
      return row.nestPulseActionId === where.nestPulseActionId;
    }

    return false;
  };

  prisma.nestReel = {
    async count() {
      return rows.length;
    },
    async findMany() {
      return rows;
    },
    async upsert(args: {
      where: { id: string };
      update: Record<string, unknown>;
      create: Record<string, unknown>;
    }) {
      const existing = rows.find((row) => row.id === args.where.id);

      if (existing) {
        Object.assign(existing, args.update);
        return existing;
      }

      const created = { ...args.create };
      rows.push(created);

      return created;
    },
  };
  prisma.nestReelAction = {
    async findFirst(args: { where: any }) {
      return actions.find((action) => matchesWhere(action, args.where)) ?? null;
    },
    async create(args: { data: Record<string, unknown> }) {
      if (
        args.data.idempotencyKey &&
        actions.some(
          (action) => action.idempotencyKey === args.data.idempotencyKey,
        )
      ) {
        const error = new Error('Unique constraint failed on idempotencyKey');
        (error as Error & { code?: string }).code = 'P2002';
        throw error;
      }

      if (
        args.data.nestPulseActionId &&
        actions.some(
          (action) =>
            action.nestPulseActionId === args.data.nestPulseActionId,
        )
      ) {
        const error = new Error('Unique constraint failed on nestPulseActionId');
        (error as Error & { code?: string }).code = 'P2002';
        throw error;
      }

      const created = {
        id: `nestreel-action-${actions.length + 1}`,
        createdAt: new Date(),
        ...args.data,
      };
      actions.push(created);

      return created;
    },
  };
  prisma.$transaction = async (operation: (tx: typeof prisma) => unknown) =>
    operation(prisma);

  return { actions, prisma, rows };
}

function prismaReelRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 'row-safe-001',
    title: 'Safe provider education',
    caption: 'General education with escalation available.',
    category: 'medsphere',
    durationSeconds: 90,
    creatorId: 'creator-safe-001',
    creatorDisplayName: 'Dr. Safe',
    creatorTrustTier: 'verified_educator',
    creatorVerified: true,
    tags: ['education'],
    thumbnailTone: 'blue',
    mediaUrl: null,
    aiConfidence: 0.84,
    professionalEscalationAvailable: true,
    trustScore: 0.9,
    educationalValue: 0.88,
    saveRate: 0.4,
    completionRate: 0.7,
    communitySupport: 0.3,
    tipSupport: 0.1,
    boostCoins: 0,
    misinformationRisk: 0.05,
    moderationStatus: 'approved',
    healthClaimReviewRequired: true,
    alternativeFor: null,
    depthParentId: null,
    ...overrides,
  };
}

function lastPulseCall(calls: PulseCall[]) {
  const call = calls[calls.length - 1];
  assert.ok(call);
  return call;
}

const FORBIDDEN_PUBLIC_KEYS = new Set([
  'auditReasons',
  'rawScore',
  'ranker',
  'scoreBreakdown',
  'misinformationRisk',
  'visibilityScore',
  'signals',
  'reasons',
  'score',
  'tipSupport',
  'boostCoins',
  'diminishingBoost',
  'amountCoins',
]);

function assertNoForbiddenPublicFields(value: unknown, path = 'response') {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      assertNoForbiddenPublicFields(item, `${path}[${index}]`),
    );
    return;
  }

  if (!value || typeof value !== 'object') {
    return;
  }

  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    assert.ok(!FORBIDDEN_PUBLIC_KEYS.has(key), `${path}.${key} leaked publicly`);
    assertNoForbiddenPublicFields(child, `${path}.${key}`);
  }
}

function assertPublicVisibility(
  visibility: unknown,
  ordering: 'healthcare_safety_ranked' | 'not_publicly_amplified',
) {
  assert.deepEqual(visibility, {
    poweredBy: 'nestpulse',
    ordering,
  });
}

test('NestReel controller forwards Idempotency-Key header into action input', async () => {
  const received: Array<{ id: string; input: Record<string, unknown> }> = [];
  const controller = new NestReelController({
    recordAction(id: string, input: Record<string, unknown>) {
      received.push({ id, input });
      return { accepted: true };
    },
  } as never);

  await controller.recordAction(
    'reel-vively-hydration',
    {
      action: 'save',
      idempotencyKey: 'body-key',
    },
    '  header-key  ',
  );

  assert.deepEqual(received, [
    {
      id: 'reel-vively-hydration',
      input: {
        action: 'save',
        idempotencyKey: 'header-key',
      },
    },
  ]);
});

test('getFeed filters unsafe misinformation seed from amplified feed despite high boost attempts', async () => {
  const { calls, service } = createNestReel();

  const unsafeBoost = await service.recordAction('reel-herbalnest-miracle-claim', {
    action: 'boost',
    amount: 900,
    userId: 'safety-direct-test',
  });

  assert.equal(unsafeBoost.accepted, false);
  assert.equal(unsafeBoost.moderation.amplificationAllowed, false);
  assertPublicVisibility(unsafeBoost.visibility, 'not_publicly_amplified');
  assertNoForbiddenPublicFields(unsafeBoost);
  assert.equal(calls.length, 0);

  const feed = await service.getFeed({ category: 'herbalnest', limit: 20 });
  const ids = feed.items.map((item) => item.id);

  assert.equal(feed.maxDurationSeconds, 180);
  assert.ok(ids.includes('reel-herbalnest-tea-safety'));
  assert.ok(!ids.includes('reel-herbalnest-miracle-claim'));
  assert.ok(feed.items.every((item) => item.moderation.amplificationAllowed));
  assertNoForbiddenPublicFields(feed);
});

test('getEdges keeps vertical context in category and horizontal swipes adjacent', async () => {
  const { service } = createNestReel();

  const edges = await service.getEdges('reel-vively-hydration');

  assert.equal(edges.category, 'vively');
  assert.deepEqual(edges.rules, {
    verticalSwipe: 'same_contextual_category',
    horizontalSwipe: 'adjacent_wellness_category',
    misinformationAmplification: 'blocked',
  });
  assert.ok(edges.verticalContext.length > 0);
  assert.ok(
    edges.verticalContext.every(
      (item) => item.category === 'vively' && item.id !== edges.reelId,
    ),
  );
  assert.ok(edges.leftAlternative.length > 0);
  assert.ok(
    edges.leftAlternative.every((item) => item.category === 'fitcircle'),
  );
  assert.ok(edges.rightAdjacent.length > 0);
  assert.ok(
    edges.rightAdjacent.every((item) => item.category === 'thrivemen'),
  );
  assert.ok(
    edges.depthChildren.every((item) => item.category === edges.category),
  );
});

test('recordAction reports and unsafe boosts do not positively amplify visibility', async () => {
  const { calls, service } = createNestReel();

  const baselineFeed = await service.getFeed({ category: 'vively', limit: 20 });
  const baseline = baselineFeed.items.find(
    (item) => item.id === 'reel-vively-hydration',
  );
  assert.ok(baseline);

  const report = await service.recordAction('reel-vively-hydration', {
    action: 'report',
    userId: 'reporter-direct-test',
  });

  assert.equal(report.accepted, true);
  assert.equal(report.notification, undefined);
  assert.equal(report.moderation.status, 'review_required');
  assert.equal(report.moderation.amplificationAllowed, false);
  assertPublicVisibility(baseline.visibility, 'healthcare_safety_ranked');
  assertPublicVisibility(report.visibility, 'not_publicly_amplified');
  assertNoForbiddenPublicFields(report);

  const reportPulseCall = lastPulseCall(calls);
  assert.equal(reportPulseCall.reelId, 'reel-vively-hydration');
  assert.equal(reportPulseCall.input.action, 'report');
  assert.equal(reportPulseCall.input.contentSafety?.amplificationAllowed, true);

  const feedAfterReport = await service.getFeed({
    category: 'vively',
    limit: 20,
  });
  assert.ok(
    !feedAfterReport.items.some((item) => item.id === 'reel-vively-hydration'),
  );

  const unsafeBoost = await service.recordAction('reel-herbalnest-miracle-claim', {
    action: 'boost',
    amount: 500,
    userId: 'unsafe-boost-direct-test',
  });

  assert.equal(unsafeBoost.accepted, false);
  assert.equal(unsafeBoost.moderation.amplificationAllowed, false);
  assertPublicVisibility(unsafeBoost.visibility, 'not_publicly_amplified');
  assertNoForbiddenPublicFields(unsafeBoost);
  assert.equal(calls.length, 1);
});

test('recordAction accepts tip without changing NestReel feed order or public ranking fields', async () => {
  const { calls, service } = createNestReel();
  const before = await service.getFeed({ category: 'vively', limit: 20 });
  const beforeIds = before.items.map((item) => item.id);

  const tip = await service.recordAction('reel-vively-hydration', {
    action: 'tip',
    amount: 125,
    userId: 'tip-direct-test',
    idempotencyKey: 'tip-does-not-rank',
  });
  const after = await service.getFeed({ category: 'vively', limit: 20 });

  assert.equal(tip.accepted, true);
  assert.equal(tip.notification?.type, 'creator_action');
  assertPublicVisibility(tip.visibility, 'healthcare_safety_ranked');
  assertNoForbiddenPublicFields(tip);
  assert.deepEqual(after.items.map((item) => item.id), beforeIds);
  assertNoForbiddenPublicFields(after);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].input.action, 'tip');
  assert.equal(calls[0].input.amountCoins, 125);
});

test('recordAction forwards idempotency keys and suppresses same-process replays', async () => {
  const { calls, service } = createNestReel();

  const first = await service.recordAction('reel-vively-hydration', {
    action: 'save',
    userId: 'idempotent-direct-test',
    idempotencyKey: 'nestreel-save-once',
  });
  const second = await service.recordAction('reel-vively-hydration', {
    action: 'save',
    userId: 'idempotent-direct-test',
    idempotencyKey: 'nestreel-save-once',
  });

  assert.equal(first, second);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].input.idempotencyKey, 'nestreel-save-once');
  assert.equal(calls[0].input.metadata?.source, 'nestreel');
  assert.equal(calls[0].input.metadata?.idempotencyKey, 'nestreel-save-once');

  const feed = await service.getFeed({ category: 'vively', limit: 20 });
  const reel = feed.items.find((item) => item.id === 'reel-vively-hydration');
  assert.ok(reel);
  assertPublicVisibility(reel.visibility, 'healthcare_safety_ranked');
  assertPublicVisibility(first.visibility, 'healthcare_safety_ranked');
  assertNoForbiddenPublicFields(first);
});

test('recordAction rejects same-process conflicting idempotency key reuse', async () => {
  const { calls, service } = createNestReel();

  await service.recordAction('reel-vively-hydration', {
    action: 'save',
    userId: 'idempotent-direct-test',
    idempotencyKey: 'nestreel-conflict-once',
  });

  await assert.rejects(
    () =>
      service.recordAction('reel-vively-hydration', {
        action: 'like',
        userId: 'idempotent-direct-test',
        idempotencyKey: 'nestreel-conflict-once',
      }),
    /different NestReel action/,
  );
  assert.equal(calls.length, 1);
});

test('recordAction uses durable idempotency rows after service restart', async () => {
  const calls: PulseCall[] = [];
  const { actions, prisma, rows } = createNestReelPrismaHarness([
    prismaReelRow({
      id: 'reel-vively-hydration',
      category: 'vively',
      healthClaimReviewRequired: false,
      saveRate: 0.66,
    }),
  ]);
  const nestPulse = {
    async recordVisibilityAction(reelId: string, input: PulseCall['input']) {
      calls.push({ reelId, input });

      return {
        accepted: true,
        action: {
          id: 'pulse-action-durable-save',
          action: 'save',
          actorId: input.actorId ?? 'anonymous',
          amplificationBlocked: false,
        },
      };
    },
  };

  const firstService = new NestReelService(nestPulse as never, prisma as never);
  const first = await firstService.recordAction('reel-vively-hydration', {
    action: 'save',
    userId: 'idempotent-direct-test',
    idempotencyKey: 'nestreel-save-durable',
  });
  const replayService = new NestReelService(
    {
      async recordVisibilityAction() {
        throw new Error('Durable replay should not call NestPulse again.');
      },
    } as never,
    prisma as never,
  );
  const second = await replayService.recordAction('reel-vively-hydration', {
    action: 'save',
    userId: 'idempotent-direct-test',
    idempotencyKey: 'nestreel-save-durable',
  });

  assert.equal(calls.length, 1);
  assert.equal(actions.length, 1);
  assert.equal(actions[0].idempotencyKey, 'nestreel-save-durable');
  assert.equal(actions[0].nestPulseActionId, 'pulse-action-durable-save');
  assertPublicVisibility(first.visibility, 'healthcare_safety_ranked');
  assertPublicVisibility(second.visibility, 'healthcare_safety_ranked');
  assertNoForbiddenPublicFields(first);
  assertNoForbiddenPublicFields(second);
  assert.ok(Math.abs(Number(rows[0].saveRate) - 0.7) < 1e-9);
});

test('recordAction rejects persisted conflicting idempotency key reuse before NestPulse', async () => {
  const { prisma } = createNestReelPrismaHarness(
    [
      prismaReelRow({
        id: 'reel-vively-hydration',
        category: 'vively',
        healthClaimReviewRequired: false,
      }),
    ],
    [
      {
        id: 'nestreel-action-existing',
        reelId: 'reel-vively-hydration',
        action: 'save',
        actorId: 'idempotent-direct-test',
        amountCoins: 0,
        accepted: true,
        moderationStatus: 'approved',
        misinformationRisk: 0.05,
        visibilityScore: 70,
        nestPulseActionId: 'pulse-action-existing',
        idempotencyKey: 'nestreel-persisted-conflict',
      },
    ],
  );
  const service = new NestReelService(
    {
      async recordVisibilityAction() {
        throw new Error('Conflicting replay should not call NestPulse.');
      },
    } as never,
    prisma as never,
  );

  await assert.rejects(
    () =>
      service.recordAction('reel-vively-hydration', {
        action: 'like',
        userId: 'idempotent-direct-test',
        idempotencyKey: 'nestreel-persisted-conflict',
      }),
    /different NestReel action/,
  );
});

test('recordAction rejects boost replay before NestPulse without duplicate rows', async () => {
  const calls: PulseCall[] = [];
  const { actions, prisma, rows } = createNestReelPrismaHarness([
    prismaReelRow({
      id: 'reel-herbalnest-miracle-claim',
      category: 'herbalnest',
      creatorId: 'creator-herbalnest-unverified',
      creatorDisplayName: 'Unverified Remedy Account',
      creatorTrustTier: 'awareness_catalyst',
      creatorVerified: false,
      trustScore: 0.18,
      educationalValue: 0.08,
      boostCoins: 200,
      misinformationRisk: 0.94,
      moderationStatus: 'escalated',
      healthClaimReviewRequired: true,
    }),
  ]);
  const nestPulse = {
    async recordVisibilityAction(reelId: string, input: PulseCall['input']) {
      calls.push({ reelId, input });
      throw new Error('Rejected NestReel boost should not call NestPulse.');
    },
  };

  const firstService = new NestReelService(nestPulse as never, prisma as never);
  const first = await firstService.recordAction('reel-herbalnest-miracle-claim', {
    action: 'boost',
    amount: 500,
    userId: 'unsafe-boost-direct-test',
    idempotencyKey: 'unsafe-boost-durable',
  });
  const replayService = new NestReelService(
    {
      async recordVisibilityAction() {
        throw new Error('Unsafe durable replay should not call NestPulse again.');
      },
    } as never,
    prisma as never,
  );
  const second = await replayService.recordAction(
    'reel-herbalnest-miracle-claim',
    {
      action: 'boost',
      amount: 500,
      userId: 'unsafe-boost-direct-test',
      idempotencyKey: 'unsafe-boost-durable',
    },
  );

  assert.equal(first.accepted, false);
  assert.equal(second.accepted, false);
  assertPublicVisibility(first.visibility, 'not_publicly_amplified');
  assertPublicVisibility(second.visibility, 'not_publicly_amplified');
  assertNoForbiddenPublicFields(first);
  assertNoForbiddenPublicFields(second);
  assert.equal(calls.length, 0);
  assert.equal(actions.length, 0);
  assert.equal(rows[0].boostCoins, 200);
});

test('recordAction skips local mutation when NestPulse returns an already persisted action id', async () => {
  const calls: PulseCall[] = [];
  const { actions, prisma } = createNestReelPrismaHarness(
    [
      prismaReelRow({
        id: 'reel-vively-hydration',
        category: 'vively',
        healthClaimReviewRequired: false,
        saveRate: 0.66,
      }),
    ],
    [
      {
      id: 'nestreel-action-existing',
      reelId: 'reel-vively-hydration',
      action: 'save',
      actorId: 'idempotent-direct-test',
      amountCoins: 0,
      accepted: true,
      moderationStatus: 'approved',
      misinformationRisk: 0.05,
      visibilityScore: 74,
      nestPulseActionId: 'pulse-action-existing',
      },
    ],
  );
  const nestPulse = {
    async recordVisibilityAction(reelId: string, input: PulseCall['input']) {
      calls.push({ reelId, input });

      return {
        accepted: true,
        action: {
          id: 'pulse-action-existing',
          action: 'save',
          actorId: input.actorId ?? 'anonymous',
          amplificationBlocked: false,
        },
      };
    },
  };
  const service = new NestReelService(nestPulse as never, prisma as never);

  const replayed = await service.recordAction('reel-vively-hydration', {
    action: 'save',
    userId: 'idempotent-direct-test',
    idempotencyKey: 'nestreel-save-restart',
  });

  assert.equal(replayed.accepted, true);
  assert.equal(replayed.action, 'save');
  assertPublicVisibility(replayed.visibility, 'healthcare_safety_ranked');
  assertNoForbiddenPublicFields(replayed);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].input.idempotencyKey, 'nestreel-save-restart');
  assert.equal(actions.length, 1);
});

test('NestReel feed and edges keep every visible video at or under 180 seconds', async () => {
  const { service } = createNestReel();
  const policy = service.getPolicy();
  const categories = [
    'vively',
    'thrivemen',
    'nextgen',
    'medsphere',
    'herbalnest',
    'fitcircle',
  ];

  assert.equal(policy.maxDurationSeconds, 180);

  for (const category of categories) {
    const feed = await service.getFeed({ category, limit: 20 });

    assert.equal(feed.maxDurationSeconds, 180);
    assert.ok(feed.items.length > 0);
    assert.ok(feed.items.every((item) => item.durationSeconds <= 180));

    const edges = await service.getEdges(feed.items[0].id);
    const edgeItems = [
      ...edges.verticalContext,
      ...edges.leftAlternative,
      ...edges.rightAdjacent,
      ...edges.depthChildren,
    ];

    assert.ok(edgeItems.every((item) => item.durationSeconds <= 180));
  }
});

test('getFeed excludes health-claim reels that lack professional escalation', async () => {
  const { service } = createNestReelWithRows([
    prismaReelRow({
      id: 'health-claim-without-escalation',
      professionalEscalationAvailable: false,
    }),
    prismaReelRow({
      id: 'health-claim-with-escalation',
      professionalEscalationAvailable: true,
    }),
  ]);

  const feed = await service.getFeed({ category: 'medsphere', limit: 20 });
  const ids = feed.items.map((item) => item.id);

  assert.ok(ids.includes('health-claim-with-escalation'));
  assert.ok(!ids.includes('health-claim-without-escalation'));
  assert.ok(
    feed.items.every(
      (item) =>
        !item.moderation.healthClaimReviewRequired ||
        item.professionalEscalationAvailable,
    ),
  );
});

test('getFeed exposes persisted mediaUrl only after media publication gates pass', async () => {
  const readyUrl = 'https://cdn.lifenest.test/reels/ready/manifest.m3u8';
  const { service } = createNestReelWithRows([
    prismaReelRow({
      id: 'media-url-without-readiness',
      category: 'medsphere',
      healthClaimReviewRequired: false,
      mediaUrl: 'https://cdn.lifenest.test/reels/unready/manifest.m3u8',
    }),
    prismaReelRow({
      id: 'media-url-ready',
      category: 'medsphere',
      healthClaimReviewRequired: false,
      mediaUrl: readyUrl,
      mediaAssetId: 'asset-ready',
      mediaManifestObjectKey: 'media/public/asset-ready/manifest.json',
      mediaPipelineStatus: 'ready',
      mediaScanStatus: 'clean',
      mediaModerationStatus: 'approved',
      mediaManifestReady: true,
      mediaObjectsWritten: true,
      mediaPublishedAt: new Date('2026-06-08T12:00:00.000Z'),
    }),
  ]);

  const feed = await service.getFeed({ category: 'medsphere', limit: 20 });
  const unready = feed.items.find((item) => item.id === 'media-url-without-readiness');
  const ready = feed.items.find((item) => item.id === 'media-url-ready');

  assert.ok(unready);
  assert.equal(unready.mediaUrl, undefined);
  assert.ok(ready);
  assert.equal(ready.mediaUrl, readyUrl);
  assertNoForbiddenPublicFields(feed);
});

test('publishMediaAsset persists only for the reel creator after storage readiness checks pass', async () => {
  const readyUrl = 'https://cdn.lifenest.test/reels/creator-ready/manifest.m3u8';
  const { prisma, rows } = createNestReelPrismaHarness([
    prismaReelRow({
      id: 'media-publish-ready',
      category: 'medsphere',
      healthClaimReviewRequired: false,
    }),
  ]);
  const storageCalls: Array<Record<string, unknown>> = [];
  const storage = {
    async getReadyPublicMediaAssetForOwner(input: Record<string, unknown>) {
      storageCalls.push(input);
      return {
        id: 'asset-ready',
        assetType: 'nestreel_video',
        ownerId: 'creator-safe-001',
        provider: 'r2',
        bucket: 'media-public',
        objectKey: 'media/public/asset-ready/source.mp4',
        visibility: 'public',
        sha256: 'ready-sha256',
        mimeType: 'video/mp4',
        status: 'ready',
        scanStatus: 'clean',
        moderationStatus: 'approved',
        metadata: {
          pipelineStatus: 'ready',
          manifest: {
            manifestKind: 'local_media_pipeline_manifest',
            sourceObjectKey: 'media/public/asset-ready/source.mp4',
            manifestObjectKey: 'media/public/asset-ready/manifest.json',
            sha256: 'ready-sha256',
            visibility: 'public',
            persisted: true,
            objectsWritten: true,
            publicPlaybackAllowed: true,
            renditions: [],
          },
        },
      };
    },
  };
  const postingFeeCalls: Array<Record<string, unknown>> = [];
  const postingFees = {
    async chargeForPost(input: Record<string, unknown>) {
      postingFeeCalls.push(input);
      return {
        charged: true,
        postType: 'VIDEO',
        fee: 500,
        currency: 'NGN',
        reference: `post_fee:${input.reference}`,
      };
    },
  };
  const service = new NestReelService(
    {
      async recordVisibilityAction() {
        throw new Error('publishMediaAsset should not call NestPulse.');
      },
    } as never,
    prisma as never,
    undefined,
    storage as never,
    postingFees as never,
  );

  const result = await service.publishMediaAsset(
    'media-publish-ready',
    {
      assetId: 'asset-ready',
      mediaUrl: readyUrl,
    },
    {
      id: 'creator-safe-001',
      email: 'creator@example.com',
      role: 'creator',
      verified: true,
    },
  );

  assert.equal(storageCalls.length, 1);
  assert.deepEqual(storageCalls[0], {
    assetId: 'asset-ready',
    ownerId: 'creator-safe-001',
    allowedAssetTypes: ['nestreel_video'],
  });
  assert.equal(result.reelId, 'media-publish-ready');
  assert.equal(result.assetId, 'asset-ready');
  assert.equal(result.item.mediaUrl, readyUrl);
  assert.equal(result.item.visibility.ordering, 'healthcare_safety_ranked');
  assert.equal(rows[0].mediaAssetId, 'asset-ready');
  assert.equal(rows[0].mediaManifestObjectKey, 'media/public/asset-ready/manifest.json');
  assert.equal(
    new Date(rows[0].mediaPublishedAt as string | Date).toISOString(),
    result.publishedAt,
  );
  assertNoForbiddenPublicFields(result);
  // Posting fee is charged exactly once, before publication, keyed to the reel.
  assert.equal(postingFeeCalls.length, 1);
  assert.equal(postingFeeCalls[0].postType, 'VIDEO');
  assert.equal(postingFeeCalls[0].reference, 'nestreel:media-publish-ready');
});

function readyNestReelStorageStub() {
  return {
    async getReadyPublicMediaAssetForOwner() {
      return {
        id: 'asset-ready',
        assetType: 'nestreel_video',
        ownerId: 'creator-safe-001',
        provider: 'r2',
        bucket: 'media-public',
        objectKey: 'media/public/asset-ready/source.mp4',
        visibility: 'public',
        sha256: 'ready-sha256',
        mimeType: 'video/mp4',
        status: 'ready',
        scanStatus: 'clean',
        moderationStatus: 'approved',
        metadata: {
          pipelineStatus: 'ready',
          manifest: {
            manifestKind: 'local_media_pipeline_manifest',
            sourceObjectKey: 'media/public/asset-ready/source.mp4',
            manifestObjectKey: 'media/public/asset-ready/manifest.json',
            sha256: 'ready-sha256',
            visibility: 'public',
            persisted: true,
            objectsWritten: true,
            publicPlaybackAllowed: true,
            renditions: [],
          },
        },
      };
    },
  };
}

const PUBLISH_CREATOR_USER = {
  id: 'creator-safe-001',
  email: 'creator@example.com',
  role: 'creator',
  verified: true,
} as const;

test('publishMediaAsset fails closed when the posting-fee subsystem is unavailable', async () => {
  const { prisma, rows } = createNestReelPrismaHarness([
    prismaReelRow({
      id: 'media-publish-nofee',
      category: 'medsphere',
      healthClaimReviewRequired: false,
    }),
  ]);
  // Constructed WITHOUT a posting-fee collaborator (5th arg omitted).
  const service = new NestReelService(
    {
      async recordVisibilityAction() {
        throw new Error('publishMediaAsset should not call NestPulse.');
      },
    } as never,
    prisma as never,
    undefined,
    readyNestReelStorageStub() as never,
  );

  await assert.rejects(
    () =>
      service.publishMediaAsset(
        'media-publish-nofee',
        {
          assetId: 'asset-ready',
          mediaUrl: 'https://cdn.lifenest.test/reels/creator-ready/manifest.m3u8',
        },
        PUBLISH_CREATOR_USER,
      ),
    /Posting fee enforcement is unavailable/,
  );
  // No publication side effects when the fee subsystem is missing.
  assert.ok(!rows[0].mediaAssetId);
  assert.ok(!rows[0].mediaPublishedAt);
});

test('publishMediaAsset does not publish when the posting fee charge fails', async () => {
  const { prisma, rows } = createNestReelPrismaHarness([
    prismaReelRow({
      id: 'media-publish-poorcreator',
      category: 'medsphere',
      healthClaimReviewRequired: false,
    }),
  ]);
  let chargeAttempts = 0;
  const postingFees = {
    async chargeForPost() {
      chargeAttempts += 1;
      throw new Error('Wallet cannot create a negative available balance');
    },
  };
  const service = new NestReelService(
    {
      async recordVisibilityAction() {
        throw new Error('publishMediaAsset should not call NestPulse.');
      },
    } as never,
    prisma as never,
    undefined,
    readyNestReelStorageStub() as never,
    postingFees as never,
  );

  await assert.rejects(
    () =>
      service.publishMediaAsset(
        'media-publish-poorcreator',
        {
          assetId: 'asset-ready',
          mediaUrl: 'https://cdn.lifenest.test/reels/creator-ready/manifest.m3u8',
        },
        PUBLISH_CREATOR_USER,
      ),
    /negative available balance/,
  );
  assert.equal(chargeAttempts, 1);
  // Charge failure aborts the publish — nothing is persisted.
  assert.ok(!rows[0].mediaAssetId);
  assert.ok(!rows[0].mediaPublishedAt);
});

test('publishMediaAsset rejects non-creators even when storage readiness checks pass', async () => {
  const { prisma } = createNestReelPrismaHarness([
    prismaReelRow({
      id: 'media-publish-forbidden',
      category: 'medsphere',
      healthClaimReviewRequired: false,
    }),
  ]);
  const service = new NestReelService(
    {
      async recordVisibilityAction() {
        throw new Error('publishMediaAsset should not call NestPulse.');
      },
    } as never,
    prisma as never,
    undefined,
    {
      async getReadyPublicMediaAssetForOwner() {
        return {
          id: 'asset-ready',
          assetType: 'nestreel_video',
          ownerId: 'creator-safe-001',
          provider: 'r2',
          bucket: 'media-public',
          objectKey: 'media/public/asset-ready/source.mp4',
          visibility: 'public',
          sha256: 'ready-sha256',
          mimeType: 'video/mp4',
          status: 'ready',
          scanStatus: 'clean',
          moderationStatus: 'approved',
          metadata: {
            pipelineStatus: 'ready',
            manifest: {
              manifestKind: 'local_media_pipeline_manifest',
              sourceObjectKey: 'media/public/asset-ready/source.mp4',
              manifestObjectKey: 'media/public/asset-ready/manifest.json',
              sha256: 'ready-sha256',
              visibility: 'public',
              persisted: true,
              objectsWritten: true,
              publicPlaybackAllowed: true,
              renditions: [],
            },
          },
        };
      },
    } as never,
  );

  await assert.rejects(
    () =>
      service.publishMediaAsset(
        'media-publish-forbidden',
        {
          assetId: 'asset-ready',
          mediaUrl: 'https://cdn.lifenest.test/reels/creator-ready/manifest.m3u8',
        },
        {
          id: 'other-user',
          email: 'other@example.com',
          role: 'user',
          verified: true,
        },
      ),
    TestForbiddenException,
  );
});
