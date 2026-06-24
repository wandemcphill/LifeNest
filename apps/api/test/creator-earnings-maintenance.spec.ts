import test from 'node:test';
import assert from 'node:assert/strict';
import Module = require('node:module');
import { createNestCommonStub } from './helpers/nest-common-stub';

// ─── @nestjs/common stub + Module._load intercept ────────────────────────────
const nestCommonStubProxy = createNestCommonStub({});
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

const { CreatorEarningsMaintenanceService } = require('../src/modules/tipping/creator-earnings-maintenance.service') as typeof import('../src/modules/tipping/creator-earnings-maintenance.service');

class FakeRelease {
  calls: any[] = [];
  async releaseDue(opts: any = {}) {
    this.calls.push(opts);
    return { scanned: 3, released: 3, skipped: 0 };
  }
}
class FakeReconciliation {
  calls: any[] = [];
  async sweep(opts: any = {}) {
    this.calls.push(opts);
    return { scanned: 2, reversed: 2, resolved: 0, skipped: 0 };
  }
}

async function withGraceEnv<T>(value: string | undefined, fn: () => Promise<T>): Promise<T> {
  const prev = process.env.TIP_RECON_GRACE_MS;
  if (value === undefined) delete process.env.TIP_RECON_GRACE_MS;
  else process.env.TIP_RECON_GRACE_MS = value;
  try {
    return await fn();
  } finally {
    if (prev === undefined) delete process.env.TIP_RECON_GRACE_MS;
    else process.env.TIP_RECON_GRACE_MS = prev;
  }
}

// ── full_sweep invokes BOTH proven saga methods ──────────────────────────────
test('CEM.1 full_sweep tick invokes releaseDue() AND sweep()', async () => {
  const release = new FakeRelease();
  const recon = new FakeReconciliation();
  const svc = new CreatorEarningsMaintenanceService(release as any, recon as any);

  const result = await svc.runMaintenance('full_sweep');

  assert.equal(release.calls.length, 1, 'releaseDue invoked once');
  assert.equal(recon.calls.length, 1, 'sweep invoked once');
  assert.deepEqual(result.release, { scanned: 3, released: 3, skipped: 0 });
  assert.deepEqual(result.reconciliation, { scanned: 2, reversed: 2, resolved: 0, skipped: 0 });
});

// ── default jobKind is full_sweep ────────────────────────────────────────────
test('CEM.2 default tick (no jobKind) runs both', async () => {
  const release = new FakeRelease();
  const recon = new FakeReconciliation();
  const svc = new CreatorEarningsMaintenanceService(release as any, recon as any);

  await svc.runMaintenance();

  assert.equal(release.calls.length, 1);
  assert.equal(recon.calls.length, 1);
});

// ── jobKind dispatch: release only ───────────────────────────────────────────
test('CEM.3 release_due_earnings invokes ONLY releaseDue()', async () => {
  const release = new FakeRelease();
  const recon = new FakeReconciliation();
  const svc = new CreatorEarningsMaintenanceService(release as any, recon as any);

  const result = await svc.runMaintenance('release_due_earnings');

  assert.equal(release.calls.length, 1);
  assert.equal(recon.calls.length, 0);
  assert.ok(result.release);
  assert.equal(result.reconciliation, undefined);
});

// ── jobKind dispatch: reconcile only ─────────────────────────────────────────
test('CEM.4 reconcile_orphaned_tips invokes ONLY sweep()', async () => {
  const release = new FakeRelease();
  const recon = new FakeReconciliation();
  const svc = new CreatorEarningsMaintenanceService(release as any, recon as any);

  const result = await svc.runMaintenance('reconcile_orphaned_tips');

  assert.equal(release.calls.length, 0);
  assert.equal(recon.calls.length, 1);
  assert.equal(result.release, undefined);
  assert.ok(result.reconciliation);
});

// ── TIP_RECON_GRACE_MS env knob is passed to the sweep ───────────────────────
test('CEM.5 sweep receives graceMs from TIP_RECON_GRACE_MS env', async () => {
  const release = new FakeRelease();
  const recon = new FakeReconciliation();
  const svc = new CreatorEarningsMaintenanceService(release as any, recon as any);

  await withGraceEnv('90000', async () => svc.runMaintenance('full_sweep'));

  assert.equal(recon.calls[0].graceMs, 90000);
});

// ── default grace when env unset / invalid ───────────────────────────────────
test('CEM.6 sweep falls back to a safe default grace when env is unset', async () => {
  const release = new FakeRelease();
  const recon = new FakeReconciliation();
  const svc = new CreatorEarningsMaintenanceService(release as any, recon as any);

  await withGraceEnv(undefined, async () => svc.runMaintenance('full_sweep'));

  assert.equal(recon.calls[0].graceMs, 5 * 60 * 1000, 'default 5min grace');
});

// ── tolerant of missing services (optional deps) ─────────────────────────────
test('CEM.7 a tick with no wired services is a safe no-op', async () => {
  const svc = new CreatorEarningsMaintenanceService(undefined, undefined);
  const result = await svc.runMaintenance('full_sweep');
  assert.equal(result.release, undefined);
  assert.equal(result.reconciliation, undefined);
});

// ─── Chain-liveness watchdog: stranded-earnings detection + throttled paging ──

function fakePrismaWithStranded(count: number) {
  const calls: any[] = [];
  return {
    calls,
    creatorEarningsEntry: {
      async count(args: any) {
        calls.push(args);
        return count;
      },
    },
  };
}

async function withAlertSink<T>(
  fn: (posts: Array<Record<string, unknown>>) => Promise<T>,
): Promise<T> {
  const prevUrl = process.env.ALERT_WEBHOOK_URL;
  const prevFetch = (globalThis as any).fetch;
  process.env.ALERT_WEBHOOK_URL = 'https://hooks.example.test/incident';
  const posts: Array<Record<string, unknown>> = [];
  (globalThis as any).fetch = (_url: string, init: any) => {
    posts.push(JSON.parse(init.body));
    return Promise.resolve({ ok: true });
  };
  try {
    return await fn(posts);
  } finally {
    if (prevUrl === undefined) delete process.env.ALERT_WEBHOOK_URL;
    else process.env.ALERT_WEBHOOK_URL = prevUrl;
    (globalThis as any).fetch = prevFetch;
  }
}

// ── no stranded earnings → pass, no page ─────────────────────────────────────
test('CEM.8 checkStrandedEarnings passes (no page) when nothing is stranded', async () => {
  const prisma = fakePrismaWithStranded(0);
  const svc = new CreatorEarningsMaintenanceService(undefined, undefined, prisma as any);

  await withAlertSink(async (posts) => {
    const check = await svc.checkStrandedEarnings(() => 1_000_000);
    assert.equal(check?.strandedCount, 0);
    assert.equal(check?.alerted, false);
    assert.equal(posts.length, 0, 'no webhook when nothing stranded');
  });

  // The count query targets pending/releasing past the hold cutoff.
  assert.deepEqual(prisma.calls[0].where.status, { in: ['pending', 'releasing'] });
  assert.ok(prisma.calls[0].where.holdUntil.lte instanceof Date);
});

// ── stranded earnings → fail + page exactly once, then throttle ──────────────
test('CEM.9 stranded earnings page once then throttle within the interval', async () => {
  process.env.STRANDED_EARNINGS_ALERT_INTERVAL_MS = '3600000'; // 1h
  const prisma = fakePrismaWithStranded(4);
  const svc = new CreatorEarningsMaintenanceService(undefined, undefined, prisma as any);

  try {
    await withAlertSink(async (posts) => {
      const t0 = 10_000_000;
      const first = await svc.checkStrandedEarnings(() => t0);
      assert.equal(first?.strandedCount, 4);
      assert.equal(first?.alerted, true, 'first detection pages');
      assert.equal(posts.length, 1);
      assert.equal(posts[0].severity, 'warning');
      assert.equal(posts[0].event, 'creator_earnings_maintenance_stranded');
      assert.equal(posts[0].strandedCount, 4);

      // Second tick 10 min later — still stranded, but within the throttle window.
      const second = await svc.checkStrandedEarnings(() => t0 + 10 * 60_000);
      assert.equal(second?.strandedCount, 4);
      assert.equal(second?.alerted, false, 'throttled: no second page within the interval');
      assert.equal(posts.length, 1, 'still only one webhook POST');

      // Past the interval — it re-fires so the backlog is not forgotten.
      const third = await svc.checkStrandedEarnings(() => t0 + 3_600_001);
      assert.equal(third?.alerted, true, 're-fires once the throttle window elapses');
      assert.equal(posts.length, 2);
    });
  } finally {
    delete process.env.STRANDED_EARNINGS_ALERT_INTERVAL_MS;
  }
});

// ── full_sweep surfaces the stranded check in its result ─────────────────────
test('CEM.10 full_sweep tick runs the stranded check and reports it', async () => {
  const prisma = fakePrismaWithStranded(2);
  const svc = new CreatorEarningsMaintenanceService(
    new FakeRelease() as any,
    new FakeReconciliation() as any,
    prisma as any,
  );

  await withAlertSink(async () => {
    const result = await svc.runMaintenance('full_sweep', { now: () => 20_000_000 });
    assert.equal(result.stranded?.strandedCount, 2);
  });
});

// ── reconcile-only ticks skip the release-oriented stranded check ────────────
test('CEM.11 reconcile_orphaned_tips does not run the stranded check', async () => {
  const prisma = fakePrismaWithStranded(5);
  const svc = new CreatorEarningsMaintenanceService(
    undefined,
    new FakeReconciliation() as any,
    prisma as any,
  );

  const result = await svc.runMaintenance('reconcile_orphaned_tips');
  assert.equal(result.stranded, undefined);
  assert.equal(prisma.calls.length, 0, 'no stranded query on a reconcile-only tick');
});

// ── missing prisma → safe no-op (never disturbs the tick) ────────────────────
test('CEM.12 stranded check is a safe no-op without a durable store', async () => {
  const svc = new CreatorEarningsMaintenanceService(new FakeRelease() as any, undefined);
  const result = await svc.runMaintenance('release_due_earnings');
  assert.equal(result.stranded, undefined);
});
