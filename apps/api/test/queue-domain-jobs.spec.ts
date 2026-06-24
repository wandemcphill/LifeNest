import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Module = require('node:module');
import test from 'node:test';
import { createNestCommonStub } from './helpers/nest-common-stub';
import {
  createCreatorEarningsMaintenancePayload,
  createHealthcareMarketplaceOpsPayload,
  createProtectedTransactionTimeoutsPayload,
  createVisitSafetyNoCheckoutPayload,
  getQueueContract,
  LIFENEST_ALL_QUEUE_NAMES,
  LIFENEST_DOMAIN_QUEUE_NAMES,
  queueDelayUntil,
  queueJobId,
  queueRuntimeCanProcess,
  queueRuntimeCanProduce,
  queueRuntimeCanSchedule,
  queueRuntimeRoles,
  validateQueuePayload,
} from '../src/modules/redis/queue-contracts';
import {
  createQueueProcessorResult,
  LIFENEST_QUEUE_PROCESSORS,
} from '../src/modules/redis/queue-processors';

class TestBadRequestException extends Error {
  constructor(message?: unknown) {
    super(typeof message === 'string' ? message : JSON.stringify(message));
    this.name = 'BadRequestException';
  }
}

class TestNotFoundException extends Error {
  constructor(message?: unknown) {
    super(typeof message === 'string' ? message : JSON.stringify(message));
    this.name = 'NotFoundException';
  }
}

class TestServiceUnavailableException extends Error {
  constructor(message?: unknown) {
    super(typeof message === 'string' ? message : JSON.stringify(message));
    this.name = 'ServiceUnavailableException';
  }
}

const nestCommonStubProxy = createNestCommonStub({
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
  ServiceUnavailableException: TestServiceUnavailableException,
});

test('domain queue contracts expose timeout and no-checkout payloads', () => {
  assert.deepEqual([...LIFENEST_DOMAIN_QUEUE_NAMES], [
    'protected-transaction-timeouts',
    'visit-safety-no-checkout',
    'healthcare-marketplace-ops',
    'creator-earnings-maintenance',
  ]);
  assert.equal(
    LIFENEST_ALL_QUEUE_NAMES.includes('protected-transaction-timeouts'),
    true,
  );
  assert.equal(LIFENEST_ALL_QUEUE_NAMES.includes('visit-safety-no-checkout'), true);
  assert.equal(
    LIFENEST_ALL_QUEUE_NAMES.includes('healthcare-marketplace-ops'),
    true,
  );

  const timeoutPayload = createProtectedTransactionTimeoutsPayload({
    requestedAt: '2029-12-31T23:59:00.000Z',
    runAt: '2030-01-01T00:00:00.000Z',
    cadenceMs: 60_000,
  });
  const noCheckoutPayload = createVisitSafetyNoCheckoutPayload({
    requestedAt: '2029-12-31T23:55:00.000Z',
    runAt: '2030-01-01T00:00:00.000Z',
    cadenceMs: 300_000,
  });
  const healthcareOpsPayload = createHealthcareMarketplaceOpsPayload({
    requestedAt: '2029-12-31T23:00:00.000Z',
    runAt: '2030-01-01T00:00:00.000Z',
    cadenceMs: 3_600_000,
    jobKind: 'full_sweep',
  });

  assert.equal(
    validateQueuePayload('protected-transaction-timeouts', timeoutPayload).valid,
    true,
  );
  assert.equal(
    queueJobId('protected-transaction-timeouts', timeoutPayload),
    'protected-transaction-timeouts_2030-01-01T00_00_00.000Z',
  );
  assert.equal(
    validateQueuePayload('visit-safety-no-checkout', noCheckoutPayload).valid,
    true,
  );
  assert.equal(
    queueJobId('visit-safety-no-checkout', noCheckoutPayload),
    'visit-safety-no-checkout_2030-01-01T00_00_00.000Z',
  );
  assert.equal(
    validateQueuePayload('healthcare-marketplace-ops', healthcareOpsPayload).valid,
    true,
  );
  assert.equal(
    queueJobId('healthcare-marketplace-ops', healthcareOpsPayload),
    'healthcare-marketplace-ops_full_sweep_2030-01-01T00_00_00.000Z',
  );

  const earningsMaintenancePayload = createCreatorEarningsMaintenancePayload({
    requestedAt: '2029-12-31T23:58:00.000Z',
    runAt: '2030-01-01T00:00:00.000Z',
    cadenceMs: 120_000,
    jobKind: 'full_sweep',
  });
  assert.equal(
    LIFENEST_ALL_QUEUE_NAMES.includes('creator-earnings-maintenance'),
    true,
  );
  assert.equal(
    validateQueuePayload('creator-earnings-maintenance', earningsMaintenancePayload).valid,
    true,
  );
  assert.equal(
    queueJobId('creator-earnings-maintenance', earningsMaintenancePayload),
    'creator-earnings-maintenance_full_sweep_2030-01-01T00_00_00.000Z',
  );
});

test('domain queue contracts point at guarded producer and worker surfaces', () => {
  const timeoutContract = getQueueContract('protected-transaction-timeouts');
  const noCheckoutContract = getQueueContract('visit-safety-no-checkout');
  const healthcareOpsContract = getQueueContract('healthcare-marketplace-ops');

  assert.equal(timeoutContract.jobName, 'run-protected-transaction-timeouts');
  assert.equal(
    timeoutContract.producerSurface,
    'apps/api/src/modules/protected-transactions/protected-transactions.module.ts',
  );
  assert.equal(
    timeoutContract.workerSurface,
    'apps/api/src/modules/redis/worker-entrypoint.ts',
  );
  assert.notEqual(timeoutContract.workerSurface, timeoutContract.producerSurface);
  assert.deepEqual(timeoutContract.terminalStates, ['checked', 'failed']);

  assert.equal(noCheckoutContract.jobName, 'detect-visit-no-checkouts');
  assert.equal(
    noCheckoutContract.producerSurface,
    'apps/api/src/modules/visit-safety/visit-safety.module.ts',
  );
  assert.equal(
    noCheckoutContract.workerSurface,
    'apps/api/src/modules/redis/worker-entrypoint.ts',
  );
  assert.notEqual(noCheckoutContract.workerSurface, noCheckoutContract.producerSurface);
  assert.deepEqual(noCheckoutContract.terminalStates, [
    'checked',
    'flagged',
    'failed',
  ]);

  assert.equal(healthcareOpsContract.jobName, 'run-healthcare-marketplace-ops');
  assert.equal(
    healthcareOpsContract.producerSurface,
    'apps/api/src/modules/healthcare-marketplace-ops/healthcare-marketplace-ops.module.ts',
  );
  assert.equal(
    healthcareOpsContract.workerSurface,
    'apps/api/src/modules/redis/worker-entrypoint.ts',
  );
  assert.notEqual(healthcareOpsContract.workerSurface, healthcareOpsContract.producerSurface);
  assert.deepEqual(healthcareOpsContract.terminalStates, ['checked', 'failed']);

  const earningsMaintenanceContract = getQueueContract('creator-earnings-maintenance');
  assert.equal(earningsMaintenanceContract.jobName, 'run-creator-earnings-maintenance');
  assert.equal(
    earningsMaintenanceContract.producerSurface,
    'apps/api/src/modules/tipping/creator-earnings-maintenance.module.ts',
  );
  assert.equal(
    earningsMaintenanceContract.workerSurface,
    'apps/api/src/modules/redis/worker-entrypoint.ts',
  );
  assert.notEqual(
    earningsMaintenanceContract.workerSurface,
    earningsMaintenanceContract.producerSurface,
  );
  assert.deepEqual(earningsMaintenanceContract.terminalStates, ['checked', 'failed']);
});

test('queue runtime roles separate API producers, workers, and schedulers', () => {
  assert.deepEqual(queueRuntimeRoles('api'), ['api']);
  assert.equal(queueRuntimeCanProduce(queueRuntimeRoles('api')), true);
  assert.equal(queueRuntimeCanProcess(queueRuntimeRoles('api')), false);
  assert.equal(queueRuntimeCanSchedule(queueRuntimeRoles('api')), false);

  assert.deepEqual(queueRuntimeRoles('worker,scheduler'), ['worker', 'scheduler']);
  assert.equal(queueRuntimeCanProduce(queueRuntimeRoles('worker,scheduler')), true);
  assert.equal(queueRuntimeCanProcess(queueRuntimeRoles('worker,scheduler')), true);
  assert.equal(queueRuntimeCanSchedule(queueRuntimeRoles('worker,scheduler')), true);

  assert.deepEqual(queueRuntimeRoles(''), ['api']);
  assert.deepEqual(queueRuntimeRoles('definitely-not-a-role'), ['api']);
});

test('duplicate scheduler attempts converge on the same domain job ids', () => {
  const schedulerA = {
    timeout: createProtectedTransactionTimeoutsPayload({
      requestedAt: '2030-01-01T00:00:00.000Z',
      runAt: '2030-01-01T00:01:00.000Z',
      cadenceMs: 60_000,
    }),
    noCheckout: createVisitSafetyNoCheckoutPayload({
      requestedAt: '2030-01-01T00:00:00.000Z',
      runAt: '2030-01-01T00:05:00.000Z',
      cadenceMs: 300_000,
    }),
    healthcareOps: createHealthcareMarketplaceOpsPayload({
      requestedAt: '2030-01-01T00:00:00.000Z',
      runAt: '2030-01-01T01:00:00.000Z',
      cadenceMs: 3_600_000,
      jobKind: 'full_sweep',
    }),
  };
  const schedulerB = JSON.parse(JSON.stringify(schedulerA));

  assert.equal(
    queueJobId('protected-transaction-timeouts', schedulerA.timeout),
    queueJobId('protected-transaction-timeouts', schedulerB.timeout),
  );
  assert.equal(
    queueJobId('visit-safety-no-checkout', schedulerA.noCheckout),
    queueJobId('visit-safety-no-checkout', schedulerB.noCheckout),
  );
  assert.equal(
    queueJobId('healthcare-marketplace-ops', schedulerA.healthcareOps),
    queueJobId('healthcare-marketplace-ops', schedulerB.healthcareOps),
  );
});

test('domain queue processor results preserve execution and scheduling metadata', () => {
  const payload = createProtectedTransactionTimeoutsPayload({
    requestedAt: '2029-12-31T23:59:00.000Z',
    runAt: '2030-01-01T00:00:00.000Z',
    cadenceMs: 60_000,
  });
  const execution = Object.freeze({
    checkedAt: payload.runAt,
    expired: ['escrow-expired'],
    autoReleased: ['escrow-released'],
  });

  const result = createQueueProcessorResult(
    'protected-transaction-timeouts',
    {
      id: 'job-1',
      name: 'run-protected-transaction-timeouts',
      data: payload,
    },
    payload,
    'Protected transaction timeout sweep completed.',
    'completed',
    execution,
  );

  assert.equal(result.status, 'completed');
  assert.equal(result.payloadValidation.valid, true);
  assert.equal(result.execution, execution);
  assert.equal(result.idempotency.key, queueJobId(result.queueName, payload));
  assert.equal(result.metrics.labels.resultType, 'completed');
  assert.equal(queueDelayUntil('2030-01-01T00:00:00.000Z') > 0, true);
});

test('push and moderation standalone processors return completed execution manifests', async () => {
  const pushPayload = {
    notificationId: 'notification-1',
    userId: 'member-1',
    type: 'consultation_starting',
    dedupeKey: 'consultation:start:1',
    sensitivePreviewPolicy: 'generic',
    targetRoute: '/notifications',
    requestedAt: '2030-01-01T00:00:00.000Z',
  };
  const pushResult = await LIFENEST_QUEUE_PROCESSORS['push-notifications']({
    id: 'push-job-1',
    name: 'deliver-push-notification',
    data: pushPayload,
  });

  assert.equal(pushResult.status, 'completed');
  assert.equal(pushResult.payloadValidation.valid, true);
  assert.equal(pushResult.metrics.labels.resultType, 'completed');
  // The processor delivers through the real FCM path — never a fabricated
  // in-app "delivered". With no Firebase credentials in the test/CI env it
  // reports FCM's real terminal status and emits a failure event, while the
  // job itself completes cleanly (provider_not_configured is non-retryable).
  assert.equal((pushResult.execution as any).deliveryProvider, 'fcm');
  assert.equal((pushResult.execution as any).status, 'provider_not_configured');
  assert.deepEqual((pushResult.execution as any).emittedEvents, ['notification:failed']);
  assert.equal(pushResult.idempotency.key, queueJobId('push-notifications', pushPayload));

  const moderationPayload = {
    caseId: 'mod-1',
    subjectType: 'medical_upload',
    subjectId: 'upload-1',
    severity: 'critical',
    district: 'healthcare',
    reviewGate: 'crisis_escalation',
    requestedAt: '2030-01-01T00:00:00.000Z',
  };
  const moderationResult = await LIFENEST_QUEUE_PROCESSORS['moderation-events']({
    id: 'moderation-job-1',
    name: 'process-moderation-event',
    data: moderationPayload,
  });

  assert.equal(moderationResult.status, 'completed');
  assert.equal(moderationResult.payloadValidation.valid, true);
  assert.equal(moderationResult.metrics.labels.resultType, 'completed');
  assert.equal((moderationResult.execution as any).terminalState, 'escalated');
  assert.equal((moderationResult.execution as any).reviewLane, 'safety-response');
  assert.equal(
    moderationResult.idempotency.key,
    queueJobId('moderation-events', moderationPayload),
  );
});

test('media transcoding processor executes scan and manifest object writes', async () => {
  const root = mkdtempSync(join(tmpdir(), 'lifenest-queue-media-'));
  const previousEnv = {
    STORAGE_PROVIDER: process.env.STORAGE_PROVIDER,
    STORAGE_LOCAL_ROOT: process.env.STORAGE_LOCAL_ROOT,
    STORAGE_LOCAL_BASE_URL: process.env.STORAGE_LOCAL_BASE_URL,
    STORAGE_LOCAL_SIGNING_SECRET: process.env.STORAGE_LOCAL_SIGNING_SECRET,
  };
  process.env.STORAGE_PROVIDER = 'local';
  process.env.STORAGE_LOCAL_ROOT = root;
  process.env.STORAGE_LOCAL_BASE_URL = 'http://localhost:3000/api/storage/local';
  process.env.STORAGE_LOCAL_SIGNING_SECRET = 'test-storage-secret';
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
      return nestCommonStubProxy;
    }

    return originalLoad(request, parent, isMain);
  };

  try {
    const { StorageService } = require('../src/modules/storage/storage.service') as typeof import(
      '../src/modules/storage/storage.service'
    );
    const storage = new StorageService();
    const issued = storage.requestUploadUrl({
      assetType: 'nestreel_video',
      ownerId: 'creator-stage5',
      sha256: 'stage5-media-sha256',
      mimeType: 'video/mp4',
      durationSeconds: 42,
      filename: 'reel.mp4',
      visibility: 'public',
    } as any);
    const uploadToken = issued.upload.url.split('/').pop();
    assert.ok(uploadToken);
    await storage.writeLocalObject(uploadToken, Buffer.from('queue-video'));
    const completed = await storage.completeUpload({
      assetId: issued.asset.id,
      ownerId: 'creator-stage5',
      sizeBytes: 11,
    });
    const payload = {
      mediaId: completed.asset.id,
      ownerId: 'creator-stage5',
      sha256: 'stage5-media-sha256',
      mimeType: 'video/mp4',
      durationSeconds: 42,
      objectKey: completed.asset.objectKey,
      visibility: 'public',
      sourceSurface: 'creator_upload',
      requestedAt: '2030-01-01T00:00:00.000Z',
    } as const;

    const result = await LIFENEST_QUEUE_PROCESSORS['media-transcoding']({
      id: 'media-job-stage5',
      name: 'transcode-media',
      data: payload,
    });
    const execution = result.execution as any;
    const manifest = execution.outputManifest as any;

    assert.equal(result.status, 'completed');
    assert.equal(result.payloadValidation.valid, true);
    assert.equal(execution.status, 'uploaded');
    assert.equal(execution.pipelineStatus, 'manifest_ready');
    assert.equal(execution.scanStatus, 'clean');
    assert.equal(execution.moderationStatus, 'pending');
    assert.equal(execution.productionPromotionAllowed, false);
    assert.equal(execution.manifestPersisted, true);
    assert.equal(execution.objectsWritten, true);
    assert.equal(manifest.manifestKind, 'local_media_pipeline_manifest');
    assert.equal(manifest.persisted, true);
    assert.equal(manifest.objectsWritten, true);
    assert.equal(manifest.publicPlaybackAllowed, true);
    assert.deepEqual(
      manifest.renditions.map((rendition: any) => rendition.objectWritten),
      [true, true, true],
    );
  } finally {
    moduleWithLoad._load = originalLoad;
    for (const [name, value] of Object.entries(previousEnv)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
    rmSync(root, { recursive: true, force: true });
  }
});
