import assert from 'node:assert/strict';
import test from 'node:test';
import {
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
import { createQueueProcessorResult } from '../src/modules/redis/queue-processors';

test('domain queue contracts expose timeout and no-checkout payloads', () => {
  assert.deepEqual([...LIFENEST_DOMAIN_QUEUE_NAMES], [
    'protected-transaction-timeouts',
    'visit-safety-no-checkout',
    'healthcare-marketplace-ops',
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
    'protected-transaction-timeouts:2030-01-01T00:00:00.000Z',
  );
  assert.equal(
    validateQueuePayload('visit-safety-no-checkout', noCheckoutPayload).valid,
    true,
  );
  assert.equal(
    queueJobId('visit-safety-no-checkout', noCheckoutPayload),
    'visit-safety-no-checkout:2030-01-01T00:00:00.000Z',
  );
  assert.equal(
    validateQueuePayload('healthcare-marketplace-ops', healthcareOpsPayload).valid,
    true,
  );
  assert.equal(
    queueJobId('healthcare-marketplace-ops', healthcareOpsPayload),
    'healthcare-marketplace-ops:full_sweep:2030-01-01T00:00:00.000Z',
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
