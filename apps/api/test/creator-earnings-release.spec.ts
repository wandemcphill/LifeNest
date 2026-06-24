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

const { CreatorEarningsReleaseService } = require('../src/modules/tipping/creator-earnings-release.service') as typeof import('../src/modules/tipping/creator-earnings-release.service');
const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import('../src/modules/wallet/wallet.service');

const CREATOR_ID = 'creator-user';
const CREATOR_AMOUNT = 6;

function matchWhere(row: any, where: any): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (key === 'OR') {
      if (!(cond as any[]).some((c) => matchWhere(row, c))) return false;
      continue;
    }
    const value = row[key];
    if (cond && typeof cond === 'object') {
      const c = cond as any;
      if ('lte' in c && !(value != null && new Date(value).getTime() <= new Date(c.lte).getTime())) return false;
      if ('lt' in c && !(value != null && new Date(value).getTime() < new Date(c.lt).getTime())) return false;
      if (!('lte' in c) && !('lt' in c) && value !== cond) return false;
    } else if (value !== cond) {
      return false;
    }
  }
  return true;
}

function applyData(row: any, data: any): void {
  for (const [key, val] of Object.entries(data)) {
    if (val && typeof val === 'object' && 'increment' in (val as any)) {
      row[key] = (row[key] ?? 0) + (val as any).increment;
    } else {
      row[key] = val;
    }
  }
}

class FakeEarningsPrisma {
  entries: any[] = [];

  creatorEarningsEntry = {
    findMany: async ({ where, orderBy, take }: any = {}) => {
      let rows = this.entries.filter((r) => matchWhere(r, where));
      if (orderBy?.holdUntil === 'asc') {
        rows = rows.slice().sort((a, b) => new Date(a.holdUntil).getTime() - new Date(b.holdUntil).getTime());
      }
      return take ? rows.slice(0, take) : rows;
    },
    findUnique: async ({ where }: any) => this.entries.find((r) => r.id === where.id),
    update: async ({ where, data }: any) => {
      const row = this.entries.find((r) => r.id === where.id);
      applyData(row, data);
      return row;
    },
    // Row-lock-serialized CAS: in single-threaded JS each updateMany runs to
    // completion before the next, so a status flip by the first claimant makes a
    // concurrent claim observe the changed status (count 0) — exactly the Postgres
    // row-lock behaviour R6 proves against real connections.
    updateMany: async ({ where, data }: any) => {
      const rows = this.entries.filter((r) => matchWhere(r, where));
      rows.forEach((r) => applyData(r, data));
      return { count: rows.length };
    },
  };

  seedPending(id: string, holdUntil: Date): void {
    this.entries.push({
      id,
      tipId: `tip-${id}`,
      recipientId: CREATOR_ID,
      recipientType: 'creator',
      grossAmount: 10,
      platformFee: 4,
      creatorAmount: CREATOR_AMOUNT,
      currency: 'NGN',
      status: 'pending',
      holdUntil,
      availableAt: null,
      releaseReference: null,
      releaseLedgerEntryId: null,
      releaseLeaseOwner: null,
      releaseLeaseUntil: null,
      releaseAttempts: 0,
    });
  }
}

function newWallet(): InstanceType<typeof WalletService> {
  return new WalletService();
}

const PAST = new Date(Date.now() - 24 * 60 * 60 * 1000); // hold elapsed
const FUTURE = new Date(Date.now() + 24 * 60 * 60 * 1000); // still held

// ── Scenario 1: normal release ───────────────────────────────────────────────
test('R5.1 normal release credits the creator wallet and marks released', async () => {
  const db = new FakeEarningsPrisma();
  db.seedPending('e1', PAST);
  const wallet = newWallet();
  const svc = new CreatorEarningsReleaseService(db as any, wallet);

  const report = await svc.releaseDue();

  assert.equal(report.released, 1);
  assert.equal(wallet.getWallet(CREATOR_ID, 'creator' as any).availableBalance, CREATOR_AMOUNT);
  const row = db.entries.find((e) => e.id === 'e1');
  assert.equal(row.status, 'released');
  assert.equal(row.releaseReference, 'earnings:e1:release');
  assert.ok(row.releasedAt);
  assert.ok(row.availableAt);
});

// ── Scenario 2: duplicate release jobs ───────────────────────────────────────
test('R5.2 duplicate release jobs credit the creator exactly once', async () => {
  const db = new FakeEarningsPrisma();
  db.seedPending('e1', PAST);
  const wallet = newWallet();
  const svc = new CreatorEarningsReleaseService(db as any, wallet);

  await svc.releaseDue();
  const second = await svc.releaseDue();

  assert.equal(second.released, 0, 'already-released entry is not picked up again');
  assert.equal(wallet.getWallet(CREATOR_ID, 'creator' as any).availableBalance, CREATOR_AMOUNT);
  const credits = wallet.getLedger(CREATOR_ID).filter((e) => e.reference === 'earnings:e1:release');
  assert.equal(credits.length, 1);
});

// ── Scenario 3: concurrent release workers ───────────────────────────────────
test('R5.3 concurrent release workers — single credit', async () => {
  const db = new FakeEarningsPrisma();
  db.seedPending('e1', PAST);
  const wallet = newWallet();
  const a = new CreatorEarningsReleaseService(db as any, wallet);
  const b = new CreatorEarningsReleaseService(db as any, wallet);

  const [ra, rb] = await Promise.all([
    a.releaseDue({ owner: 'worker-A' }),
    b.releaseDue({ owner: 'worker-B' }),
  ]);

  assert.equal(ra.released + rb.released, 1, 'exactly one worker wins the CAS claim');
  assert.equal(wallet.getWallet(CREATOR_ID, 'creator' as any).availableBalance, CREATOR_AMOUNT);
  const credits = wallet.getLedger(CREATOR_ID).filter((e) => e.reference === 'earnings:e1:release');
  assert.equal(credits.length, 1, 'creator credited exactly once');
});

// ── Scenario 4: release retry after crash (credited, status not yet flipped) ──
test('R5.4 retry after crash post-credit — no double credit, converges to released', async () => {
  const db = new FakeEarningsPrisma();
  db.seedPending('e1', PAST);
  const wallet = newWallet();
  const svc = new CreatorEarningsReleaseService(db as any, wallet);

  // Simulate: worker claimed + credited, then crashed BEFORE finalizing. Recreate
  // that state: money already moved (idempotent reference) and the row is stuck in
  // 'releasing' with an expired lease.
  await wallet.recordCredit({ accountId: CREATOR_ID, accountType: 'creator' as any, amount: CREATOR_AMOUNT, currency: 'NGN', reference: 'earnings:e1:release', reason: 'payment_split' });
  const row = db.entries.find((e) => e.id === 'e1');
  row.status = 'releasing';
  row.releaseLeaseOwner = 'dead-worker';
  row.releaseLeaseUntil = new Date(Date.now() - 10 * 60 * 1000); // expired

  const report = await svc.releaseDue({ owner: 'fresh-worker' });

  assert.equal(report.released, 1, 'the stale claim is re-driven to completion');
  // recordCredit replays — creator balance stays at exactly one credit.
  assert.equal(wallet.getWallet(CREATOR_ID, 'creator' as any).availableBalance, CREATOR_AMOUNT);
  const credits = wallet.getLedger(CREATOR_ID).filter((e) => e.reference === 'earnings:e1:release');
  assert.equal(credits.length, 1, 'no double credit on retry');
  assert.equal(db.entries.find((e) => e.id === 'e1').status, 'released');
});

// ── Scenario 5: release after restart (pending entry survives restart) ───────
test('R5.5 release after restart — pending entry is released cleanly', async () => {
  const db = new FakeEarningsPrisma();
  db.seedPending('e1', PAST);
  // A fresh service instance (post-restart) with no in-memory state.
  const svc = new CreatorEarningsReleaseService(db as any, newWallet());

  // Held entry that is not yet due must NOT be released.
  db.seedPending('e2', FUTURE);

  const report = await svc.releaseDue();

  assert.equal(report.released, 1, 'only the due entry is released');
  assert.equal(db.entries.find((e) => e.id === 'e1').status, 'released');
  assert.equal(db.entries.find((e) => e.id === 'e2').status, 'pending', 'still-held entry untouched');
});

// ── Scenario 6: creator credited exactly once across many overlapping runs ───
test('R5.6 creator credited exactly once under repeated + overlapping releases', async () => {
  const db = new FakeEarningsPrisma();
  db.seedPending('e1', PAST);
  const wallet = newWallet();
  const services = Array.from({ length: 5 }, () => new CreatorEarningsReleaseService(db as any, wallet));

  const reports = await Promise.all(services.map((s, i) => s.releaseDue({ owner: `w${i}` })));
  // And a few more sequential sweeps for good measure.
  await services[0].releaseDue();
  await services[1].releaseDue();

  const totalReleased = reports.reduce((n, r) => n + r.released, 0);
  assert.equal(totalReleased, 1, 'exactly one of the overlapping workers released it');
  assert.equal(wallet.getWallet(CREATOR_ID, 'creator' as any).availableBalance, CREATOR_AMOUNT);
  const credits = wallet.getLedger(CREATOR_ID).filter((e) => e.reference === 'earnings:e1:release');
  assert.equal(credits.length, 1, 'creator credited exactly once');
});
