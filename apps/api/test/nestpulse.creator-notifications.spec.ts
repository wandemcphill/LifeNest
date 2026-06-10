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
  OnModuleDestroy: class {},
  OnModuleInit: class {},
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

const { NestPulseService } = require('../src/modules/nestpulse/nestpulse.service') as typeof import(
  '../src/modules/nestpulse/nestpulse.service'
);
const { NotificationService } = require('../src/modules/notifications/notification.service') as typeof import(
  '../src/modules/notifications/notification.service'
);

const allowedContentSafety = {
  amplificationAllowed: true,
  moderationStatus: 'approved',
  misinformationRisk: 0,
};

test('accepted NestPulse tip enqueues creator notification with 40/60 split metadata', async () => {
  const notifications = createTestNotificationService(NotificationService);
  const nestPulse = new NestPulseService(undefined, notifications);

  await nestPulse.creditCoins('fan-tip', {
    amountCoins: 500,
    reference: 'direct-test-tip-seed',
  });

  const result = await nestPulse.recordVisibilityAction('reel-tip', {
    action: 'tip',
    actorId: 'fan-tip',
    creatorId: 'creator-tip',
    amountCoins: 125,
    idempotencyKey: 'tip-notification-direct-test',
    contentSafety: allowedContentSafety,
  });

  assert.equal(result.accepted, true);
  assert.equal(result.action.status, 'accepted');
  assert.deepEqual(result.action.tipSplit, {
    grossCoins: 125,
    platformCoins: 50,
    creatorCoins: 75,
    platformPercentage: 40,
    creatorPercentage: 60,
    note: result.policy.tipNote,
  });
  assert.equal(result.creatorBalance?.availableCoins, 75);
  assert.ok(result.notification);
  assert.deepEqual(result.notification.payload.tags, [
    'creator_action',
    'creator_tip',
  ]);
  assert.equal(result.notification.payload.priority, 'high');
  assert.deepEqual(
    result.notification.payload.metadata.tipSplit,
    result.action.tipSplit,
  );
  const tipEconomics = result.notification.payload.metadata.economics as {
    platformAccountId?: string;
    tipSplit?: unknown;
    visibilityDelta?: Record<string, number>;
  };
  assert.equal(tipEconomics.platformAccountId, 'platform:nestpulse');
  assert.deepEqual(tipEconomics.tipSplit, result.action.tipSplit);
  assert.equal(tipEconomics.visibilityDelta?.tipSupportDelta, 0.5);
  assert.ok(result.notification.enqueued);
  assert.deepEqual(result.notification.enqueued.tags, [
    'creator_action',
    'creator_tip',
  ]);
  assert.equal(result.notification.enqueued.priority, 'high');
  assert.deepEqual(
    result.notification.enqueued.metadata?.tipSplit,
    result.action.tipSplit,
  );

  const creatorNotifications = await notifications.listNotifications('creator-tip');
  assert.equal(creatorNotifications.length, 1);
  assert.equal(creatorNotifications[0].id, result.notification.enqueued.id);

  const platformBalance = await nestPulse.getCoinBalance('platform:nestpulse');
  assert.equal(platformBalance.availableCoins, 50);

  const fanLedger = await nestPulse.listCoinLedger({ accountId: 'fan-tip' });
  assert.equal(fanLedger.length, 2);
  assert.equal(fanLedger[1].direction, 'debit');
  assert.equal(fanLedger[1].amountCoins, 125);
  assert.equal(fanLedger[1].metadata?.platformCoins, 50);
  assert.equal(fanLedger[1].metadata?.creatorCoins, 75);

  const platformLedger = await nestPulse.listCoinLedger({
    accountId: 'platform:nestpulse',
  });
  assert.equal(platformLedger.length, 1);
  assert.equal(platformLedger[0].amountCoins, 50);
  assert.equal(platformLedger[0].metadata?.platformPercentage, 40);
  assert.equal(platformLedger[0].metadata?.platformAccountId, 'platform:nestpulse');
});

test('NestPulse boost metadata exposes diminishing returns and creator notification economics', async () => {
  const notifications = createTestNotificationService(NotificationService);
  const nestPulse = new NestPulseService(undefined, notifications);

  await nestPulse.creditCoins('fan-boost', {
    amountCoins: 300,
    reference: 'direct-test-boost-seed',
  });

  const first = await nestPulse.recordVisibilityAction('reel-boost', {
    action: 'boost',
    actorId: 'fan-boost',
    creatorId: 'creator-boost',
    amountCoins: 90,
    idempotencyKey: 'boost-notification-direct-test-1',
    contentSafety: allowedContentSafety,
  });
  const second = await nestPulse.recordVisibilityAction('reel-boost', {
    action: 'boost',
    actorId: 'fan-boost',
    creatorId: 'creator-boost',
    amountCoins: 90,
    idempotencyKey: 'boost-notification-direct-test-2',
    contentSafety: allowedContentSafety,
  });

  assert.equal(first.accepted, true);
  assert.equal(second.accepted, true);
  assert.equal(first.action.boost?.previousBoostCoins, 0);
  assert.equal(first.action.boost?.totalBoostCoins, 90);
  assert.equal(second.action.boost?.previousBoostCoins, 90);
  assert.equal(second.action.boost?.totalBoostCoins, 180);
  assert.equal(first.action.boost?.diminishingFormula, '1 - exp(-coins / 90)');
  assert.ok(
    (second.action.boost?.incrementalEffectiveBoost ?? 0) <
      (first.action.boost?.incrementalEffectiveBoost ?? 0),
  );
  assert.equal(
    first.action.visibilityDelta.boostEffectiveScoreDelta,
    first.action.boost?.incrementalEffectiveBoost,
  );
  assert.equal(
    second.action.visibilityDelta.boostEffectiveScoreDelta,
    second.action.boost?.incrementalEffectiveBoost,
  );
  assert.equal(second.visibility.boostCoins, 180);
  assert.equal(
    second.visibility.boostEffectiveScore,
    second.action.boost?.effectiveBoostAfter,
  );
  assert.equal(second.actorBalance?.availableCoins, 120);

  const platformBalance = await nestPulse.getCoinBalance('platform:nestpulse');
  assert.equal(platformBalance.availableCoins, 180);

  assert.ok(second.notification);
  assert.deepEqual(second.notification.payload.metadata.boost, second.action.boost);
  const boostEconomics = second.notification.payload.metadata.economics as {
    platformAccountId?: string;
    boost?: unknown;
    visibilityDelta?: Record<string, number>;
  };
  assert.equal(boostEconomics.platformAccountId, 'platform:nestpulse');
  assert.deepEqual(boostEconomics.boost, second.action.boost);
  assert.equal(
    boostEconomics.visibilityDelta?.boostEffectiveScoreDelta,
    second.action.boost?.incrementalEffectiveBoost,
  );

  const creatorNotifications = await notifications.listNotifications('creator-boost');
  assert.equal(creatorNotifications.length, 2);
});

test('unsafe amplification and reports use safety-review notifications without positive amplification', async () => {
  const notifications = createTestNotificationService(NotificationService);
  const nestPulse = new NestPulseService(undefined, notifications);

  const blockedBoost = await nestPulse.recordVisibilityAction('reel-unsafe', {
    action: 'boost',
    actorId: 'fan-unsafe',
    creatorId: 'creator-unsafe',
    amountCoins: 80,
    contentSafety: {
      amplificationAllowed: false,
      moderationStatus: 'review_required',
      misinformationRisk: 0.82,
      unsafeReason: 'medical_claim_review_required',
    },
  });

  assert.equal(blockedBoost.accepted, false);
  assert.equal(blockedBoost.action.status, 'blocked');
  assert.equal(blockedBoost.action.amplificationBlocked, true);
  assert.equal(blockedBoost.visibility.boostCoins, 0);
  assert.equal(blockedBoost.visibility.boostEffectiveScore, 0);
  assert.equal(blockedBoost.visibility.communitySupportDelta, 0);
  assert.ok(blockedBoost.notification);
  assert.equal(blockedBoost.notification.payload.title, 'Creator safety review');
  assert.equal(blockedBoost.notification.payload.priority, 'urgent');
  assert.equal(blockedBoost.notification.payload.safetyCritical, true);
  assert.equal(
    blockedBoost.notification.payload.deferPolicy,
    'defer_unless_safety_critical',
  );
  assert.ok(blockedBoost.notification.payload.tags.includes('moderation'));
  assert.ok(blockedBoost.notification.payload.tags.includes('medical_safety'));
  assert.equal(
    blockedBoost.notification.payload.metadata.safetyReason,
    'medical_claim_review_required',
  );
  assert.equal(
    blockedBoost.notification.enqueued?.metadata?.amplificationBlocked,
    true,
  );

  const report = await nestPulse.recordVisibilityAction('reel-report', {
    action: 'report',
    actorId: 'fan-report',
    creatorId: 'creator-report',
    contentSafety: allowedContentSafety,
  });

  assert.equal(report.accepted, true);
  assert.equal(report.action.status, 'accepted');
  assert.equal(report.visibility.reports, 1);
  assert.equal(report.visibility.amplificationBlocked, true);
  assert.equal(report.visibility.communitySupportDelta, 0);
  assert.equal(report.visibility.tipSupportDelta, 0);
  assert.equal(report.visibility.boostEffectiveScore, 0);
  assert.ok(report.notification);
  assert.equal(report.notification.payload.title, 'Creator safety review');
  assert.equal(report.notification.payload.priority, 'urgent');
  assert.equal(report.notification.payload.safetyCritical, true);
  assert.ok(report.notification.payload.tags.includes('creator_report'));
  assert.ok(report.notification.payload.tags.includes('moderation'));
  assert.ok(report.notification.payload.tags.includes('medical_safety'));
});

test('NestPulse blocks high misinformation-risk boost even when caller marks amplification allowed', async () => {
  const notifications = createTestNotificationService(NotificationService);
  const nestPulse = new NestPulseService(undefined, notifications);
  const policy = nestPulse.getPolicy();

  assert.equal(
    policy.contentSafety.misinformationRiskBlockThreshold,
    0.35,
  );

  await nestPulse.creditCoins('fan-risk', {
    amountCoins: 500,
    reference: 'direct-test-risk-seed',
  });

  const blocked = await nestPulse.recordVisibilityAction('reel-risk', {
    action: 'boost',
    actorId: 'fan-risk',
    creatorId: 'creator-risk',
    amountCoins: 100,
    contentSafety: {
      amplificationAllowed: true,
      moderationStatus: 'approved',
      misinformationRisk: 0.35,
    },
  });

  assert.equal(blocked.accepted, false);
  assert.equal(blocked.action.status, 'blocked');
  assert.equal(blocked.action.amplificationBlocked, true);
  assert.equal(blocked.action.contentSafety.amplificationAllowed, false);
  assert.equal(
    blocked.action.blockReason,
    'misinformation_risk_amplification_blocked',
  );
  assert.equal(blocked.visibility.boostCoins, 0);
  assert.equal(blocked.visibility.boostEffectiveScore, 0);
  assert.equal(blocked.actorBalance?.availableCoins, 500);
  assert.equal(blocked.action.metadata?.misinformationRiskBlockThreshold, 0.35);
  assert.equal(blocked.notification?.payload.priority, 'urgent');
  assert.equal(blocked.notification?.payload.safetyCritical, true);
  assert.equal(
    blocked.notification?.payload.metadata.safetyReason,
    'misinformation_risk_amplification_blocked',
  );
  assert.equal(
    blocked.notification?.payload.metadata.misinformationRiskBlockThreshold,
    0.35,
  );

  const platformBalance = await nestPulse.getCoinBalance('platform:nestpulse');
  assert.equal(platformBalance.availableCoins, 0);
});

test('idempotent NestPulse action returns existing notification without duplicate enqueue', async () => {
  const notifications = createTestNotificationService(NotificationService);
  const nestPulse = new NestPulseService(undefined, notifications);
  const input = {
    action: 'tip',
    actorId: 'fan-idempotent',
    creatorId: 'creator-idempotent',
    amountCoins: 60,
    idempotencyKey: 'tip-notification-idempotent',
    contentSafety: allowedContentSafety,
  };

  await nestPulse.creditCoins('fan-idempotent', {
    amountCoins: 200,
    reference: 'direct-test-idempotent-seed',
  });

  const first = await nestPulse.recordVisibilityAction('reel-idempotent', input);
  const second = await nestPulse.recordVisibilityAction('reel-idempotent', input);

  assert.equal(first.action.id, second.action.id);
  assert.equal(first.notification?.enqueued?.id, second.notification?.enqueued?.id);
  assert.equal(first.creatorBalance?.availableCoins, 36);
  assert.equal(second.creatorBalance?.availableCoins, 36);

  const creatorNotifications = await notifications.listNotifications(
    'creator-idempotent',
  );
  assert.equal(creatorNotifications.length, 1);
  assert.equal(creatorNotifications[0].id, first.notification?.enqueued?.id);
});
