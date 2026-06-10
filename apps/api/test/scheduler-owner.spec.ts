import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  Injectable: () => () => undefined,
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

const { SchedulerOwnerService } = require('../src/modules/redis/scheduler-owner.service') as typeof import(
  '../src/modules/redis/scheduler-owner.service'
);

function createLeaseStub(
  ownerId = 'scheduler-a',
  leases = new Map<string, { ownerId: string; leaseUntil: number }>(),
  released: string[] = [],
) {

  return {
    ownerId,
    leases,
    released,
    async acquire(resource: string, ttlMs: number) {
      const now = Date.now();
      const current = leases.get(resource);
      if (current && current.ownerId !== ownerId && current.leaseUntil > now) {
        return {
          acquired: false,
          resource,
          ownerId,
          holderOwnerId: current.ownerId,
          leaseUntil: new Date(current.leaseUntil).toISOString(),
        };
      }
      leases.set(resource, { ownerId, leaseUntil: now + ttlMs });
      return {
        acquired: true,
        resource,
        ownerId,
        leaseUntil: new Date(now + ttlMs).toISOString(),
      };
    },
    async release(resource: string) {
      released.push(resource);
      const current = leases.get(resource);
      if (!current || current.ownerId !== ownerId) {
        return false;
      }
      current.leaseUntil = Date.now();
      return true;
    },
  };
}

function createQueueStub(canSchedule = true) {
  const enqueued: any[] = [];
  let failNext = false;

  return {
    enqueued,
    failNext() {
      failNext = true;
    },
    canSchedule() {
      return canSchedule;
    },
    async enqueue(queueName: string, jobName: string, payload: any, options: any) {
      if (failNext) {
        failNext = false;
        throw new Error('redis unavailable');
      }
      const job = {
        id: options.jobId,
        queueName,
        jobName,
        payload,
        options,
      };
      enqueued.push(job);
      return job;
    },
  };
}

test('scheduler owner skips enqueue when runtime role cannot schedule', async () => {
  const leases = createLeaseStub();
  const queues = createQueueStub(false);
  const scheduler = new SchedulerOwnerService(leases as any, queues as any);

  const result = await scheduler.enqueueScheduledJob({
    resource: 'scheduler:api-only',
    queueName: 'visit-safety-no-checkout',
    payload: {
      requestedAt: '2030-01-01T00:00:00.000Z',
      runAt: '2030-01-01T00:05:00.000Z',
      cadenceMs: 300_000,
      reason: 'no_checkout_detection',
    },
    ttlMs: 300_000,
  });

  assert.equal(result.acquired, false);
  assert.equal(result.enqueued, false);
  assert.equal(result.skippedReason, 'not_scheduler_role');
  assert.equal(queues.enqueued.length, 0);
});

test('scheduler lease owner enqueues once and contenders skip the same run slot', async () => {
  const leaseRows = new Map<string, { ownerId: string; leaseUntil: number }>();
  const sharedLeases = createLeaseStub('scheduler-a', leaseRows);
  const queuesA = createQueueStub(true);
  const queuesB = createQueueStub(true);
  const schedulerA = new SchedulerOwnerService(sharedLeases as any, queuesA as any);
  const schedulerB = new SchedulerOwnerService(
    createLeaseStub('scheduler-b', leaseRows) as any,
    queuesB as any,
  );
  const payload = {
    requestedAt: '2030-01-01T00:00:00.000Z',
    runAt: '2030-01-01T00:01:00.000Z',
    cadenceMs: 60_000,
    reason: 'payment_timeout_and_auto_release',
  };

  const first = await schedulerA.enqueueScheduledJob({
    resource: 'scheduler:protected-transaction-timeouts:2030-01-01T00:01:00.000Z',
    queueName: 'protected-transaction-timeouts',
    payload,
    ttlMs: 60_000,
  });
  const second = await schedulerB.enqueueScheduledJob({
    resource: 'scheduler:protected-transaction-timeouts:2030-01-01T00:01:00.000Z',
    queueName: 'protected-transaction-timeouts',
    payload,
    ttlMs: 60_000,
  });

  assert.equal(first.enqueued, true);
  assert.equal(second.enqueued, false);
  assert.equal(second.skippedReason, 'lease_held');
  assert.equal(queuesA.enqueued.length, 1);
  assert.equal(queuesB.enqueued.length, 0);
  assert.equal(first.queueJobId, 'protected-transaction-timeouts:2030-01-01T00:01:00.000Z');
});

test('scheduler enqueue failure releases the lease for fast failover', async () => {
  const leases = createLeaseStub('scheduler-a');
  const queues = createQueueStub(true);
  queues.failNext();
  const scheduler = new SchedulerOwnerService(leases as any, queues as any);

  await assert.rejects(
    scheduler.enqueueScheduledJob({
      resource: 'scheduler:healthcare-marketplace-ops:full_sweep:2030-01-01T01:00:00.000Z',
      queueName: 'healthcare-marketplace-ops',
      payload: {
        requestedAt: '2030-01-01T00:00:00.000Z',
        runAt: '2030-01-01T01:00:00.000Z',
        cadenceMs: 3_600_000,
        jobKind: 'full_sweep',
      },
      ttlMs: 3_600_000,
    }),
    /redis unavailable/,
  );

  assert.deepEqual(leases.released, [
    'scheduler:healthcare-marketplace-ops:full_sweep:2030-01-01T01:00:00.000Z',
  ]);
});

test.after(() => {
  moduleWithLoad._load = originalLoad;
});
