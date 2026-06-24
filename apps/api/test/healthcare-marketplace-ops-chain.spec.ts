import test from 'node:test';
import assert from 'node:assert/strict';
import Module = require('node:module');
import { createNestCommonStub } from './helpers/nest-common-stub';

// ─── @nestjs/common stub + Module._load intercept ────────────────────────────
// The module under test pulls in a large healthcare/Redis infra graph purely for
// dependency-injection metadata. We stub those heavy specifiers so the test can
// exercise the real onModuleInit / processor wiring in isolation, while keeping
// the genuine queue-contracts + queue-processors (pure functions) so the
// processor result is built exactly as production does.
const nestCommonStubProxy = createNestCommonStub({});

class StubQueueRegistryService {}
class StubSchedulerOwnerService {}
const stubModuleClass = class StubNestModule {};
const stubServiceClass = class StubNestService {};

const heavyStubs: Array<{ match: (req: string) => boolean; value: unknown }> = [
  { match: (r) => r.endsWith('/audit/audit.module'), value: { AuditModule: stubModuleClass } },
  {
    match: (r) => r.endsWith('/consultations/consultations.module'),
    value: { ConsultationsModule: stubModuleClass },
  },
  {
    match: (r) => r.endsWith('/healthcare-marketplace/healthcare-marketplace-persistence.module'),
    value: { HealthcareMarketplacePersistenceModule: stubModuleClass },
  },
  { match: (r) => r.endsWith('/medical/medical.module'), value: { MedicalModule: stubModuleClass } },
  {
    match: (r) => r.endsWith('/notifications/notifications.module'),
    value: { NotificationsModule: stubModuleClass },
  },
  { match: (r) => r.endsWith('/redis/redis.module'), value: { RedisModule: stubModuleClass } },
  {
    match: (r) => r.endsWith('/verification/verification.module'),
    value: { VerificationModule: stubModuleClass },
  },
  {
    match: (r) => r.endsWith('/redis/queue-registry.service'),
    value: { QueueRegistryService: StubQueueRegistryService },
  },
  {
    match: (r) => r.endsWith('/redis/scheduler-owner.service'),
    value: { SchedulerOwnerService: StubSchedulerOwnerService },
  },
  {
    match: (r) => r.endsWith('/healthcare-operational-governance.service'),
    value: { HealthcareOperationalGovernanceService: stubServiceClass },
  },
  {
    match: (r) => r.endsWith('/healthcare-pilot-operations.service'),
    value: { HealthcarePilotOperationsService: stubServiceClass },
  },
  {
    match: (r) => r.endsWith('/healthcare-marketplace-ops.service'),
    value: { HealthcareMarketplaceOpsService: stubServiceClass },
  },
];

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
moduleWithLoad._load = function loadWithStubs(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  const stub = heavyStubs.find((s) => s.match(request));
  if (stub) {
    return stub.value;
  }
  return originalLoad(request, parent, isMain);
};

const { HealthcareMarketplaceOpsModule } = require('../src/modules/healthcare-marketplace-ops/healthcare-marketplace-ops.module') as typeof import('../src/modules/healthcare-marketplace-ops/healthcare-marketplace-ops.module');

type EnqueueResult = { enqueued: boolean; skippedReason?: string };

class FakeOps {
  runs = 0;
  private tick() {
    this.runs += 1;
    return { ran: true } as any;
  }
  runCredentialExpiryReminderJob() {
    return this.tick();
  }
  runBadgeRevocationOnExpiryJob() {
    return this.tick();
  }
  runStaleSlotHoldReleaseJob() {
    return this.tick();
  }
  runAvailabilityCleanupJob() {
    return this.tick();
  }
  runAllHealthcareMarketplaceOps() {
    return this.tick();
  }
}

class FakeQueueRegistry {
  processor?: (job: any) => Promise<unknown>;
  registerProcessor(_name: string, fn: (job: any) => Promise<unknown>) {
    this.processor = fn;
    return { registered: true };
  }
  describeRuntimeRoles() {
    return { roles: ['worker', 'scheduler'] };
  }
}

class FakeScheduler {
  calls: string[] = [];
  constructor(private readonly behaviour: (source: string, n: number) => Promise<EnqueueResult>) {}
  async enqueueScheduledJob(opts: any): Promise<EnqueueResult> {
    const source = opts?.metadata?.source ?? 'unknown';
    this.calls.push(source);
    return this.behaviour(source, this.calls.length);
  }
}

function makeModule(scheduler: FakeScheduler) {
  const ops = new FakeOps();
  const registry = new FakeQueueRegistry();
  const mod = new (HealthcareMarketplaceOpsModule as any)(ops, registry, scheduler);
  return { mod, ops, registry };
}

const fakeJob = { id: 'job-1', name: 'run-healthcare-marketplace-ops', data: {} };

// ── GAP-1: a failed self-reschedule from the processor MUST surface to BullMQ ─
// Otherwise BullMQ marks the job 'completed', the self-perpetuating sweep chain
// dies silently, and the healthcare ops sweeps stop running forever with no alert.
test('HMO.1 processor re-throws when its self-reschedule fails (chain stays alive via retry)', async () => {
  const scheduler = new FakeScheduler(async (source) => {
    if (source === 'module_init') return { enqueued: true };
    throw new Error('redis down');
  });
  const { mod, registry, ops } = makeModule(scheduler);

  await mod.onModuleInit(); // arms processor + first enqueue (succeeds)
  assert.ok(registry.processor, 'processor registered');

  await assert.rejects(
    () => registry.processor!(fakeJob),
    /redis down/,
    'processor propagates the enqueue failure so BullMQ retries the job',
  );
  assert.equal(ops.runs, 1, 'the sweep itself ran before the reschedule failed');
});

// ── module_init failures stay non-fatal: boot must not crash on a transient ──
test('HMO.2 module_init swallows enqueue failure (boot does not crash)', async () => {
  const scheduler = new FakeScheduler(async () => {
    throw new Error('postgres unavailable');
  });
  const { mod } = makeModule(scheduler);

  await assert.doesNotReject(() => mod.onModuleInit());
});

// ── benign skips on non-scheduler nodes must NOT be treated as failures ──────
test('HMO.3 processor does NOT throw on not_scheduler_role skip', async () => {
  const scheduler = new FakeScheduler(async () => ({
    enqueued: false,
    skippedReason: 'not_scheduler_role',
  }));
  const { mod, registry } = makeModule(scheduler);

  await mod.onModuleInit();
  await assert.doesNotReject(
    () => registry.processor!(fakeJob),
    'a non-scheduler node returning not_scheduler_role is expected, not a chain break',
  );
});

// ── lease_held (a peer already enqueued the tick) is also benign ─────────────
test('HMO.4 processor does NOT throw when the scheduler lease is held by a peer', async () => {
  const scheduler = new FakeScheduler(async () => ({ enqueued: false, skippedReason: 'lease_held' }));
  const { mod, registry } = makeModule(scheduler);

  await mod.onModuleInit();
  await assert.doesNotReject(() => registry.processor!(fakeJob));
});

// ── happy path: processor runs the sweep and re-arms the chain ───────────────
test('HMO.5 processor runs the sweep and successfully re-enqueues the next run', async () => {
  const scheduler = new FakeScheduler(async () => ({ enqueued: true }));
  const { mod, registry, ops } = makeModule(scheduler);

  await mod.onModuleInit();
  const result: any = await registry.processor!(fakeJob);

  assert.equal(ops.runs, 1);
  assert.equal(result.status, 'completed');
  assert.deepEqual(scheduler.calls, ['module_init', 'processor'], 'chain re-armed from processor');
});
