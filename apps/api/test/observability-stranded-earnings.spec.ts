/**
 * Chain-liveness watchdog — pull surface.
 *
 * Proves the `stranded_creator_earnings` incident snapshot on ObservabilityService:
 *  - FAIL (high) when creator earnings remain pending/releasing past their hold,
 *  - PASS (low) when none are stranded,
 *  - UNAVAILABLE (never a false-green) when the durable store is absent.
 *
 * This is the admin-pollable counterpart to the maintenance tick's active page
 * (creator_earnings_maintenance_stranded), so a stalled R4/R5 chain cannot strand
 * funds behind a silent-green health state.
 */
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

const { ObservabilityService } =
  require('../src/modules/observability/observability.service') as typeof import('../src/modules/observability/observability.service');

// ObservabilityService ctor: (queueRegistry, payments, protectedTransactions,
// wallet, moderation, verification, prisma) — all @Optional. We wire only prisma.
function withPrisma(prisma: unknown) {
  return new (ObservabilityService as any)(
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    prisma,
  );
}

function strandedRow(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    tipId: `tip-${id}`,
    recipientId: `creator-${id}`,
    recipientType: 'creator',
    status: 'pending',
    creatorAmount: 120.5,
    currency: 'NGN',
    holdUntil: new Date('2026-06-20T00:00:00.000Z'),
    releaseAttempts: 0,
    releaseLeaseOwner: null,
    releaseLeaseUntil: null,
    ...overrides,
  };
}

async function strandedSnapshot(svc: any) {
  const snapshots = await svc.generateIncidentSnapshots('stranded_creator_earnings');
  assert.equal(snapshots.length, 1, 'exactly one stranded_creator_earnings snapshot');
  return snapshots[0];
}

// ── FAIL when earnings are stranded past the hold ────────────────────────────
test('OBS-STRAND.1 snapshot FAILS (high) when earnings are stranded', async () => {
  const rows = [strandedRow('a'), strandedRow('b', { status: 'releasing' })];
  const svc = withPrisma({
    creatorEarningsEntry: {
      async count() {
        return rows.length;
      },
      async findMany() {
        return rows;
      },
    },
  });

  const snap = await strandedSnapshot(svc);
  assert.equal(snap.status, 'fail');
  assert.equal(snap.severity, 'high');
  assert.equal(snap.summary.strandedCount, 2);
  assert.equal(snap.evidence.length, 2);
  assert.equal(snap.evidence[0].earningsId, 'a');
  assert.equal(snap.evidence[1].status, 'releasing');
  assert.match(snap.runbook, /stranded-creator-earnings/);
});

// ── PASS when nothing is stranded ────────────────────────────────────────────
test('OBS-STRAND.2 snapshot PASSES (low) when nothing is stranded', async () => {
  const svc = withPrisma({
    creatorEarningsEntry: {
      async count() {
        return 0;
      },
      async findMany() {
        return [];
      },
    },
  });

  const snap = await strandedSnapshot(svc);
  assert.equal(snap.status, 'pass');
  assert.equal(snap.severity, 'low');
  assert.equal(snap.summary.strandedCount, 0);
  assert.equal(snap.evidence.length, 0);
});

// ── UNAVAILABLE (never a false green) when the store is missing ──────────────
test('OBS-STRAND.3 snapshot is UNAVAILABLE without a durable store', async () => {
  const svc = withPrisma(undefined);
  const snap = await strandedSnapshot(svc);
  assert.equal(snap.status, 'unavailable');
  assert.notEqual(snap.status, 'pass', 'a missing store must never read as healthy');
});

// ── query targets pending/releasing past a cutoff derived from the threshold ─
test('OBS-STRAND.4 snapshot queries pending/releasing past the hold cutoff', async () => {
  const prev = process.env.OBSERVABILITY_STRANDED_EARNINGS_MINUTES;
  process.env.OBSERVABILITY_STRANDED_EARNINGS_MINUTES = '45';
  const seen: any[] = [];
  const svc = withPrisma({
    creatorEarningsEntry: {
      async count(args: any) {
        seen.push(args);
        return 0;
      },
      async findMany() {
        return [];
      },
    },
  });

  try {
    const snap = await strandedSnapshot(svc);
    assert.equal(snap.summary.thresholdMinutes, 45);
    assert.deepEqual(seen[0].where.status, { in: ['pending', 'releasing'] });
    assert.ok(seen[0].where.holdUntil.lte instanceof Date);
  } finally {
    if (prev === undefined) delete process.env.OBSERVABILITY_STRANDED_EARNINGS_MINUTES;
    else process.env.OBSERVABILITY_STRANDED_EARNINGS_MINUTES = prev;
  }
});
