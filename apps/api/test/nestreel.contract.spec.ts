import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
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
  Body: () => () => undefined,
  Controller: () => () => undefined,
  Get: () => () => undefined,
  Headers: () => () => undefined,
  Injectable: () => () => undefined,
  NotFoundException: TestNotFoundException,
  Optional: () => () => undefined,
  Param: () => () => undefined,
  Post: () => () => undefined,
  Query: () => () => undefined,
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

const { NestReelController } = require('../src/modules/nestreel/nestreel.controller') as typeof import(
  '../src/modules/nestreel/nestreel.controller'
);
const { NestReelService } = require('../src/modules/nestreel/nestreel.service') as typeof import(
  '../src/modules/nestreel/nestreel.service'
);

type ContractSummary = {
  routes: Record<
    string,
    {
      responseFields: string[];
      allowedActions?: string[];
      rejectedLegacyActions?: string[];
    }
  >;
  feedItemFields: string[];
  creatorFields: string[];
  moderationSummaryFields: string[];
  visibilityFields: string[];
  forbiddenPublicFields: string[];
};

function fallbackContractSummary(): ContractSummary {
  return {
    routes: {
      policy: {
        responseFields: [
          'maxDurationSeconds',
          'verticalSwipe',
          'horizontalSwipe',
          'poweredBy',
          'monetaryActionsAffectRanking',
          'boosting',
          'misinformationAmplification',
          'trustGate',
          'ai',
        ],
      },
      feed: {
        responseFields: [
          'strategy',
          'category',
          'generatedAt',
          'maxDurationSeconds',
          'nextCursor',
          'items',
        ],
      },
      edges: {
        responseFields: [
          'reelId',
          'category',
          'verticalContext',
          'leftAlternative',
          'rightAdjacent',
          'depthChildren',
          'rules',
        ],
      },
      actions: {
        responseFields: [
          'reelId',
          'action',
          'accepted',
          'visibility',
          'moderation',
          'notification',
        ],
        allowedActions: ['like', 'save', 'completion', 'tip', 'report'],
        rejectedLegacyActions: ['boost'],
      },
    },
    feedItemFields: [
      'id',
      'title',
      'caption',
      'category',
      'adjacentCategory',
      'durationSeconds',
      'creator',
      'tags',
      'thumbnailTone',
      'mediaUrl',
      'aiConfidence',
      'professionalEscalationAvailable',
      'moderation',
      'visibility',
    ],
    creatorFields: ['id', 'displayName', 'trustTier', 'verified'],
    moderationSummaryFields: [
      'status',
      'healthClaimReviewRequired',
      'amplificationAllowed',
      'publicLabel',
    ],
    visibilityFields: ['poweredBy', 'ordering'],
    forbiddenPublicFields: [
      'trustScore',
      'educationalValue',
      'misinformationRisk',
      'completionRate',
      'saveRate',
      'communitySupport',
      'alternativeFor',
      'depthParentId',
      'moderationStatus',
      'rankingScore',
      'visibilityPriority',
      'paidBoost',
      'nestPulseActionId',
    ],
  };
}

function contractSummary(): ContractSummary {
  const root = resolve(__dirname, '../../..');
  const path = resolve(
    root,
    'artifacts/nestreel/contracts/current-contract-summary.json',
  );

  try {
    return JSON.parse(readFileSync(path, 'utf8')) as ContractSummary;
  } catch (error) {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === 'ENOENT'
    ) {
      return fallbackContractSummary();
    }

    throw error;
  }
}

function createNestReel() {
  const calls: Array<{ reelId: string; input: Record<string, unknown> }> = [];
  const nestPulse = {
    async recordVisibilityAction(reelId: string, input: Record<string, unknown>) {
      calls.push({ reelId, input });
      return {
        accepted: true,
        action: {
          id: `pulse-${calls.length}`,
          actorId: `${input.actorId || 'anonymous'}`,
          amplificationBlocked: false,
        },
      };
    },
  };

  return {
    calls,
    service: new NestReelService(nestPulse as never),
  };
}

function sortedKeys(value: Record<string, unknown>) {
  return Object.keys(value).sort();
}

function assertRequiredKeys(
  value: Record<string, unknown>,
  keys: readonly string[],
  options: { optional?: readonly string[] } = {},
) {
  const optional = new Set(options.optional || []);
  for (const key of keys) {
    if (optional.has(key)) {
      continue;
    }
    assert.ok(
      Object.prototype.hasOwnProperty.call(value, key),
      `Expected key ${key} on ${JSON.stringify(sortedKeys(value))}`,
    );
  }
}

function assertNoForbiddenPublicFields(
  value: unknown,
  forbidden: readonly string[],
  path = 'response',
) {
  if (Array.isArray(value)) {
    value.forEach((item, index) =>
      assertNoForbiddenPublicFields(item, forbidden, `${path}[${index}]`),
    );
    return;
  }

  if (!value || typeof value !== 'object') {
    return;
  }

  for (const key of Object.keys(value as Record<string, unknown>)) {
    assert.ok(!forbidden.includes(key), `${path}.${key} is not public contract`);
    assertNoForbiddenPublicFields(
      (value as Record<string, unknown>)[key],
      forbidden,
      `${path}.${key}`,
    );
  }
}

test('NestReel public API shapes match the current contract summary', async () => {
  const contract = contractSummary();
  const { service } = createNestReel();
  const actionsContract = contract.routes.actions;

  assert.deepEqual(actionsContract.allowedActions, [
    'like',
    'save',
    'completion',
    'tip',
    'report',
  ]);
  assert.equal(actionsContract.allowedActions?.includes('boost'), false);
  assert.deepEqual(actionsContract.rejectedLegacyActions, ['boost']);

  const policy = service.getPolicy();
  assert.deepEqual(
    sortedKeys(policy),
    [...contract.routes.policy.responseFields].sort(),
  );
  assert.equal(policy.maxDurationSeconds, 180);
  assert.equal(policy.misinformationAmplification, 'blocked');
  assert.equal(policy.monetaryActionsAffectRanking, false);
  assert.equal(policy.boosting, 'server_rejected_non_ranking');
  assert.equal(policy.ai.diagnosticLanguageAllowed, false);
  assert.equal(policy.ai.professionalEscalationRequired, true);
  assert.doesNotMatch(JSON.stringify(policy), /paid boost|diminishing|visibilityPriority/i);

  const feed = await service.getFeed({ category: 'vively', limit: 5 });
  assertRequiredKeys(feed as unknown as Record<string, unknown>, contract.routes.feed.responseFields, {
    optional: ['nextCursor'],
  });
  assert.equal(feed.strategy, 'vertical_contextual_continuity');
  assert.equal(feed.maxDurationSeconds, 180);
  assert.ok(feed.items.length > 0);

  const item = feed.items[0] as unknown as Record<string, unknown>;
  assertRequiredKeys(item, contract.feedItemFields, {
    optional: ['mediaUrl', 'aiConfidenceDisclosure'],
  });
  assertRequiredKeys(
    item.creator as Record<string, unknown>,
    contract.creatorFields,
  );
  assertRequiredKeys(
    item.moderation as Record<string, unknown>,
    contract.moderationSummaryFields,
  );
  assertRequiredKeys(
    item.visibility as Record<string, unknown>,
    contract.visibilityFields,
  );
  assert.deepEqual(item.visibility, {
    poweredBy: 'nestpulse',
    ordering: 'healthcare_safety_ranked',
  });
  assertNoForbiddenPublicFields(item, contract.forbiddenPublicFields);

  const edges = await service.getEdges(feed.items[0].id);
  assertRequiredKeys(edges as unknown as Record<string, unknown>, contract.routes.edges.responseFields);
  assert.deepEqual(edges.rules, {
    verticalSwipe: 'same_contextual_category',
    horizontalSwipe: 'adjacent_wellness_category',
    misinformationAmplification: 'blocked',
  });
  assertNoForbiddenPublicFields(edges, contract.forbiddenPublicFields);

  const action = await service.recordAction(feed.items[0].id, {
    action: 'save',
    userId: 'contract-user',
    idempotencyKey: 'contract-action-once',
  });
  assertRequiredKeys(
    action as unknown as Record<string, unknown>,
    contract.routes.actions.responseFields,
    { optional: ['notification'] },
  );
  assert.equal(action.action, 'save');
  assert.equal(action.moderation.publicLabel.length > 0, true);
  assertNoForbiddenPublicFields(action, contract.forbiddenPublicFields);
});

test('NestReel action idempotency contract prefers header and preserves body fallback', async () => {
  const received: Array<{ id: string; input: Record<string, unknown> }> = [];
  const controller = new NestReelController({
    recordAction(id: string, input: Record<string, unknown>) {
      received.push({ id, input });
      return { accepted: true };
    },
  } as never);

  await controller.recordAction(
    'reel-vively-hydration',
    { action: 'save', idempotencyKey: 'body-key' },
    '  header-key  ',
  );
  await controller.recordAction(
    'reel-vively-hydration',
    { action: 'save', idempotencyKey: 'body-fallback-key' },
    undefined,
  );

  assert.deepEqual(received, [
    {
      id: 'reel-vively-hydration',
      input: { action: 'save', idempotencyKey: 'header-key' },
    },
    {
      id: 'reel-vively-hydration',
      input: { action: 'save', idempotencyKey: 'body-fallback-key' },
    },
  ]);
});
