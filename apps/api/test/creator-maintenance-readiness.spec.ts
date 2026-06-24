import test from 'node:test';
import assert from 'node:assert/strict';
import Module = require('node:module');
import { createNestCommonStub } from './helpers/nest-common-stub';

// ─── @nestjs/common stub + Module._load intercept ────────────────────────────
// Stub the heavy infra graph (Redis/Tipping modules + queue-registry/scheduler
// services) so the M-2 readiness evaluator, the health service, and the module
// startup assertion can be exercised in isolation. queue-contracts /
// queue-processors stay real (pure functions).
const nestCommonStubProxy = createNestCommonStub({});

class StubQueueRegistryService {}
class StubSchedulerOwnerService {}
const stubModuleClass = class StubNestModule {};

const heavyStubs: Array<{ match: (req: string) => boolean; value: unknown }> = [
  { match: (r) => r.endsWith('/tipping.module'), value: { TippingModule: stubModuleClass } },
  { match: (r) => r.endsWith('/redis/redis.module'), value: { RedisModule: stubModuleClass } },
  {
    match: (r) => r.endsWith('/redis/queue-registry.service'),
    value: { QueueRegistryService: StubQueueRegistryService },
  },
  {
    match: (r) => r.endsWith('/redis/scheduler-owner.service'),
    value: { SchedulerOwnerService: StubSchedulerOwnerService },
  },
];

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
moduleWithLoad._load = function loadWithStubs(request, parent, isMain) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  const stub = heavyStubs.find((s) => s.match(request));
  if (stub) {
    return stub.value;
  }
  return originalLoad(request, parent, isMain);
};

const {
  evaluateCreatorMaintenanceReadiness,
  creatorMaintenanceReadinessRequired,
} = require('../src/modules/tipping/creator-maintenance-readiness') as typeof import('../src/modules/tipping/creator-maintenance-readiness');
const { CreatorMaintenanceHealthService } = require('../src/modules/tipping/creator-maintenance-health.service') as typeof import('../src/modules/tipping/creator-maintenance-health.service');
const { CreatorEarningsMaintenanceModule } = require('../src/modules/tipping/creator-earnings-maintenance.module') as typeof import('../src/modules/tipping/creator-earnings-maintenance.module');

async function withEnv<T>(
  key: string,
  value: string | undefined,
  fn: () => T | Promise<T>,
): Promise<T> {
  const prev = process.env[key];
  if (value === undefined) delete process.env[key];
  else process.env[key] = value;
  try {
    // Must await before restoring: the production code reads process.env across
    // await points, so restoring synchronously would leak the wrong value.
    return await fn();
  } finally {
    if (prev === undefined) delete process.env[key];
    else process.env[key] = prev;
  }
}

// ═══ D1–D5: pure evaluator (the single source of truth) ══════════════════════
const WORKER_AND_SCHEDULER = ['worker', 'scheduler'];

test('D1 Redis disconnected → readiness unhealthy', () => {
  const snap = evaluateCreatorMaintenanceReadiness({
    roles: WORKER_AND_SCHEDULER,
    redisConnected: false,
    processorRegistered: true,
    required: true,
  });
  assert.equal(snap.status, 'unhealthy');
  assert.equal(snap.redisConnected, false);
});

test('D2 Worker role absent → readiness unhealthy', () => {
  const snap = evaluateCreatorMaintenanceReadiness({
    roles: ['scheduler'],
    redisConnected: true,
    processorRegistered: true,
    required: true,
  });
  assert.equal(snap.status, 'unhealthy');
  assert.equal(snap.workerPresent, false);
  assert.equal(snap.schedulerPresent, true);
});

test('D3 Scheduler role absent → readiness unhealthy', () => {
  const snap = evaluateCreatorMaintenanceReadiness({
    roles: ['worker'],
    redisConnected: true,
    processorRegistered: true,
    required: true,
  });
  assert.equal(snap.status, 'unhealthy');
  assert.equal(snap.schedulerPresent, false);
  assert.equal(snap.workerPresent, true);
});

test('D4 Processor registration failure → readiness unhealthy', () => {
  const snap = evaluateCreatorMaintenanceReadiness({
    roles: WORKER_AND_SCHEDULER,
    redisConnected: true,
    processorRegistered: false,
    required: true,
  });
  assert.equal(snap.status, 'unhealthy');
  assert.equal(snap.processorRegistered, false);
});

test('D5 Healthy configuration → readiness healthy', () => {
  const snap = evaluateCreatorMaintenanceReadiness({
    roles: WORKER_AND_SCHEDULER,
    redisConnected: true,
    processorRegistered: true,
    required: true,
  });
  assert.equal(snap.status, 'healthy');
  assert.equal(snap.schedulerPresent, true);
  assert.equal(snap.workerPresent, true);
  assert.equal(snap.redisConnected, true);
  assert.equal(snap.processorRegistered, true);
});

test("D5b 'all' role single-process deployment → healthy", () => {
  const snap = evaluateCreatorMaintenanceReadiness({
    roles: ['all'],
    redisConnected: true,
    processorRegistered: true,
    required: true,
  });
  assert.equal(snap.status, 'healthy');
});

// ═══ Cross-node detection from a pure api/producer node ═══════════════════════
test('M2.X1 api node with NO worker attached cross-node → unhealthy (strand detection)', () => {
  const snap = evaluateCreatorMaintenanceReadiness({
    roles: ['api'],
    redisConnected: true,
    processorRegistered: false,
    observedWorkers: 0,
    required: true,
  });
  assert.equal(snap.status, 'unhealthy');
  assert.equal(snap.workerPresent, false);
});

test('M2.X2 api node WITH a worker attached cross-node → healthy', () => {
  const snap = evaluateCreatorMaintenanceReadiness({
    roles: ['api'],
    redisConnected: true,
    processorRegistered: false,
    observedWorkers: 2,
    required: true,
  });
  assert.equal(snap.status, 'healthy');
  assert.equal(snap.workerPresent, true);
  assert.equal(snap.schedulerPresent, true);
});

test('M2.X3 in-scope worker missing scheduler is NOT masked by self-attachment', () => {
  // A worker-only node observes itself attached, but a locally-missing scheduler
  // role must still fail — cross-node evidence cannot paper over a local gap.
  const snap = evaluateCreatorMaintenanceReadiness({
    roles: ['worker'],
    redisConnected: true,
    processorRegistered: true,
    observedWorkers: 5,
    required: true,
  });
  assert.equal(snap.status, 'unhealthy');
  assert.equal(snap.schedulerPresent, false);
});

test('M2.X4 not required (non-prod/opt-out) → skipped, never blocks', () => {
  const snap = evaluateCreatorMaintenanceReadiness({
    roles: ['api'],
    redisConnected: false,
    processorRegistered: false,
    observedWorkers: 0,
    required: false,
  });
  assert.equal(snap.status, 'skipped');
});

// ═══ required-helper env semantics ═══════════════════════════════════════════
test('M2.R1 required defaults to true in production, false otherwise', async () => {
  await withEnv('CREATOR_MAINTENANCE_READINESS_REQUIRED', undefined, () => {
    assert.equal(creatorMaintenanceReadinessRequired({ NODE_ENV: 'production' } as any), true);
    assert.equal(creatorMaintenanceReadinessRequired({ NODE_ENV: 'test' } as any), false);
    assert.equal(creatorMaintenanceReadinessRequired({} as any), false);
  });
});

test('M2.R2 explicit env override wins both ways', () => {
  assert.equal(
    creatorMaintenanceReadinessRequired({ NODE_ENV: 'production', CREATOR_MAINTENANCE_READINESS_REQUIRED: 'false' } as any),
    false,
  );
  assert.equal(
    creatorMaintenanceReadinessRequired({ NODE_ENV: 'test', CREATOR_MAINTENANCE_READINESS_REQUIRED: 'true' } as any),
    true,
  );
});

// ═══ Health service: gathers live inputs and evaluates ═══════════════════════
function fakeRegistry(opts: {
  roles: string[];
  redis: boolean;
  registered: boolean;
  observedWorkers?: number;
}) {
  return {
    describeRuntimeRoles: () => ({ roles: opts.roles }),
    checkRedis: async () => opts.redis,
    registeredProcessorNames: () =>
      opts.registered ? ['creator-earnings-maintenance'] : [],
    countQueueWorkers: async () => opts.observedWorkers ?? 0,
  };
}

test('M2.H1 health service reports healthy for a correctly-configured worker', async () => {
  await withEnv('CREATOR_MAINTENANCE_READINESS_REQUIRED', 'true', async () => {
    const svc = new CreatorMaintenanceHealthService(
      fakeRegistry({ roles: ['worker', 'scheduler'], redis: true, registered: true }) as any,
    );
    const snap = await svc.snapshot();
    assert.equal(snap.status, 'healthy');
  });
});

test('M2.H2 health service fails closed for an in-scope worker missing the scheduler role', async () => {
  await withEnv('CREATOR_MAINTENANCE_READINESS_REQUIRED', 'true', async () => {
    const svc = new CreatorMaintenanceHealthService(
      fakeRegistry({ roles: ['worker'], redis: true, registered: true, observedWorkers: 3 }) as any,
    );
    const snap = await svc.snapshot();
    assert.equal(snap.status, 'unhealthy');
    assert.equal(snap.schedulerPresent, false);
  });
});

test('M2.H3 api node detects a missing worker/scheduler service cross-node', async () => {
  await withEnv('CREATOR_MAINTENANCE_READINESS_REQUIRED', 'true', async () => {
    const down = new CreatorMaintenanceHealthService(
      fakeRegistry({ roles: ['api'], redis: true, registered: false, observedWorkers: 0 }) as any,
    );
    assert.equal((await down.snapshot()).status, 'unhealthy');

    const up = new CreatorMaintenanceHealthService(
      fakeRegistry({ roles: ['api'], redis: true, registered: false, observedWorkers: 1 }) as any,
    );
    assert.equal((await up.snapshot()).status, 'healthy');
  });
});

// ═══ Module startup assertion (Task C): fail-closed at boot ═══════════════════
function makeModule(opts: { roles: string[]; registered: boolean }) {
  const maintenance = { runMaintenance: async () => ({}) };
  const registry = {
    registerProcessor: () => ({ registered: opts.registered, reason: opts.registered ? undefined : 'producer_only_role' }),
    describeRuntimeRoles: () => ({ roles: opts.roles }),
  };
  const scheduler = { enqueueScheduledJob: async () => ({ enqueued: true }) };
  return new (CreatorEarningsMaintenanceModule as any)(maintenance, registry, scheduler);
}

test('M2.S1 worker with both roles + registered processor boots (no throw) when required', async () => {
  await withEnv('CREATOR_MAINTENANCE_READINESS_REQUIRED', 'true', async () => {
    const mod = makeModule({ roles: ['worker', 'scheduler'], registered: true });
    await assert.doesNotReject(() => mod.onModuleInit());
  });
});

test('M2.S2 worker MISSING the scheduler role fails startup (throws) when required', async () => {
  await withEnv('CREATOR_MAINTENANCE_READINESS_REQUIRED', 'true', async () => {
    const mod = makeModule({ roles: ['worker'], registered: true });
    await assert.rejects(() => mod.onModuleInit(), /misconfigured and cannot run/);
  });
});

test('M2.S3 worker where processor registration FAILED fails startup when required', async () => {
  await withEnv('CREATOR_MAINTENANCE_READINESS_REQUIRED', 'true', async () => {
    const mod = makeModule({ roles: ['worker', 'scheduler'], registered: false });
    await assert.rejects(() => mod.onModuleInit(), /misconfigured and cannot run/);
  });
});

test('M2.S4 pure api node boots even though it never registers the processor', async () => {
  await withEnv('CREATOR_MAINTENANCE_READINESS_REQUIRED', 'true', async () => {
    const mod = makeModule({ roles: ['api'], registered: false });
    await assert.doesNotReject(() => mod.onModuleInit());
  });
});

test('M2.S5 misconfigured worker still boots when enforcement is explicitly disabled', async () => {
  await withEnv('CREATOR_MAINTENANCE_READINESS_REQUIRED', 'false', async () => {
    const mod = makeModule({ roles: ['worker'], registered: false });
    await assert.doesNotReject(() => mod.onModuleInit());
  });
});
