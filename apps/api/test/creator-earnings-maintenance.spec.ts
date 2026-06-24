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
