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

const { TipReconciliationService } = require('../src/modules/tipping/tip-reconciliation.service') as typeof import('../src/modules/tipping/tip-reconciliation.service');
const { TippingService } = require('../src/modules/tipping/tipping.service') as typeof import('../src/modules/tipping/tipping.service');
const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import('../src/modules/wallet/wallet.service');

const SENDER_ID = 'sender-user';
const PLATFORM_ID = 'platform:fees';
const GROSS = 10;
const FEE = 4;

// ─── A tiny Prisma fake backing ONLY the durable ledger-scan + reconciliation
// markers. Money lives in the in-memory WalletService (the balance authority);
// this fake stands in for the durable LedgerEntry table and TipReconciliation
// marker table that a sweeper queries across instances. ────────────────────────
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
      if ('contains' in c && !String(value ?? '').includes(c.contains)) return false;
      if ('lte' in c && !(value != null && new Date(value).getTime() <= new Date(c.lte).getTime())) return false;
      if ('lt' in c && !(value != null && new Date(value).getTime() < new Date(c.lt).getTime())) return false;
      if ('gte' in c && !(value != null && Number(value) >= Number(c.gte))) return false;
      if (!('contains' in c) && !('lte' in c) && !('lt' in c) && !('gte' in c)) {
        if (value !== cond) return false;
      }
    } else if (value !== cond) {
      return false;
    }
  }
  return true;
}

class FakeLedgerPrisma {
  ledgerRows: any[] = [];
  reconciliations: any[] = [];

  ledgerEntry = {
    findMany: async ({ where, orderBy, take }: any = {}) => {
      let rows = this.ledgerRows.filter((r) => matchWhere(r, where));
      if (orderBy?.createdAt === 'asc') {
        rows = rows.slice().sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      }
      return take ? rows.slice(0, take) : rows;
    },
    findFirst: async ({ where }: any = {}) => this.ledgerRows.find((r) => matchWhere(r, where)),
  };

  tip = {
    findUnique: async ({ where }: any) =>
      this.tips.find((t) => t.idempotencyKey === where.idempotencyKey),
  };
  tips: any[] = [];

  tipReconciliation = {
    create: async ({ data }: any) => {
      if (this.reconciliations.some((r) => r.businessKey === data.businessKey)) {
        throw Object.assign(new Error('unique businessKey'), { code: 'P2002' });
      }
      const row = { id: `recon-${this.reconciliations.length + 1}`, ...data };
      this.reconciliations.push(row);
      return row;
    },
    findUnique: async ({ where }: any) =>
      this.reconciliations.find((r) => r.businessKey === where.businessKey),
    update: async ({ where, data }: any) => {
      const row = this.reconciliations.find((r) => r.businessKey === where.businessKey);
      Object.assign(row, data);
      return row;
    },
    updateMany: async ({ where, data }: any) => {
      const rows = this.reconciliations.filter((r) => matchWhere(r, where));
      rows.forEach((r) => Object.assign(r, data));
      return { count: rows.length };
    },
  };

  // Seed a committed sender debit (the crash left this behind, no Tip row).
  seedSenderDebit(idempotencyKey: string, createdAt: Date): void {
    this.ledgerRows.push({
      id: `led-${this.ledgerRows.length + 1}`,
      reference: `tip:${idempotencyKey}:sender_debit:e${this.ledgerRows.length + 1}`,
      amount: GROSS,
      currency: 'NGN',
      createdAt,
      metadata: {
        ledgerRole: 'sender_debit',
        idempotencyKey,
        senderId: SENDER_ID,
        senderAccountType: 'customer',
        platformFee: FEE,
        currency: 'NGN',
        originalReference: `tip:${idempotencyKey}:sender_debit`,
      },
    });
  }

  seedPlatformCredit(idempotencyKey: string, createdAt: Date): void {
    this.ledgerRows.push({
      id: `led-${this.ledgerRows.length + 1}`,
      reference: `tip:${idempotencyKey}:platform_fee:e${this.ledgerRows.length + 1}`,
      amount: FEE,
      currency: 'NGN',
      createdAt,
      metadata: { ledgerRole: 'platform_fee', idempotencyKey },
    });
  }
}

// Build an in-memory wallet funded so a debit can have already happened.
async function fundedWallet(opts: { platformCredited: boolean }): Promise<InstanceType<typeof WalletService>> {
  const wallet = new WalletService();
  await wallet.recordCredit({ accountId: SENDER_ID, accountType: 'customer', amount: 100, currency: 'NGN', reference: `seed:${SENDER_ID}` });
  // The orphaned debit already moved the money.
  await wallet.recordDebit({ accountId: SENDER_ID, accountType: 'customer', amount: GROSS, currency: 'NGN', reference: 'orphan:debit', reason: 'adjustment' });
  if (opts.platformCredited) {
    await wallet.recordCredit({ accountId: PLATFORM_ID, accountType: 'platform' as any, amount: FEE, currency: 'NGN', reference: 'orphan:platform_fee', reason: 'payment_split' });
  }
  return wallet;
}

const K1 = '20000000-0000-4000-8000-000000000001';
const K2 = '20000000-0000-4000-8000-000000000002';
const OLD = new Date(Date.now() - 60 * 60 * 1000); // 1h ago, past any grace

// ── Scenario 1: crash after sender debit (no platform credit) ────────────────
test('R4.1 crash after sender debit only — sender re-credited, no platform reversal, balance conserved', async () => {
  const db = new FakeLedgerPrisma();
  const wallet = await fundedWallet({ platformCredited: false });
  db.seedSenderDebit(K1, OLD);
  const svc = new TipReconciliationService(db as any, wallet);

  const report = await svc.sweep({ graceMs: 0, now: () => Date.now() });

  assert.equal(report.scanned, 1);
  assert.equal(report.reversed, 1);
  // Sender made whole (100 - 10 debit + 10 reversal = 100).
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 100);
  // No platform credit existed → no platform reversal.
  assert.equal(wallet.getWallet(PLATFORM_ID, 'platform' as any).availableBalance, 0);
  const marker = db.reconciliations.find((r) => r.businessKey === K1);
  assert.equal(marker.status, 'reversed');
  assert.equal(marker.platformReversalReference, null);
});

// ── Scenario 2: crash after platform fee credit ──────────────────────────────
test('R4.2 crash after platform fee credit — both legs reversed, exact conservation', async () => {
  const db = new FakeLedgerPrisma();
  const wallet = await fundedWallet({ platformCredited: true });
  db.seedSenderDebit(K1, OLD);
  db.seedPlatformCredit(K1, OLD);
  const svc = new TipReconciliationService(db as any, wallet);

  const report = await svc.sweep({ graceMs: 0 });

  assert.equal(report.reversed, 1);
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 100);
  assert.equal(wallet.getWallet(PLATFORM_ID, 'platform' as any).availableBalance, 0);
  const marker = db.reconciliations.find((r) => r.businessKey === K1);
  assert.equal(marker.status, 'reversed');
  assert.equal(marker.platformReversalReference, `tip:${K1}:platform_reversal`);
});

// ── Scenario 3: duplicate sweeper runs — no double refund ────────────────────
test('R4.3 duplicate sweeper runs reverse exactly once (idempotent)', async () => {
  const db = new FakeLedgerPrisma();
  const wallet = await fundedWallet({ platformCredited: true });
  db.seedSenderDebit(K1, OLD);
  db.seedPlatformCredit(K1, OLD);
  const svc = new TipReconciliationService(db as any, wallet);

  await svc.sweep({ graceMs: 0 });
  const second = await svc.sweep({ graceMs: 0 });

  // Second run sees a 'reversed' marker → no further money movement.
  assert.equal(second.reversed, 0);
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 100);
  assert.equal(wallet.getWallet(PLATFORM_ID, 'platform' as any).availableBalance, 0);
  // Exactly one reversal credit + one reversal debit in the wallet ledger.
  const senderReversals = wallet.getLedger(SENDER_ID).filter((e) => e.reference === `tip:${K1}:sender_reversal`);
  assert.equal(senderReversals.length, 1);
});

// ── Scenario 4: two sweepers running simultaneously ──────────────────────────
test('R4.4 two concurrent sweepers — single reversal, no double refund', async () => {
  const db = new FakeLedgerPrisma();
  const wallet = await fundedWallet({ platformCredited: true });
  db.seedSenderDebit(K1, OLD);
  db.seedPlatformCredit(K1, OLD);
  const a = new TipReconciliationService(db as any, wallet);
  const b = new TipReconciliationService(db as any, wallet);

  const [ra, rb] = await Promise.all([
    a.sweep({ graceMs: 0, owner: 'worker-A' }),
    b.sweep({ graceMs: 0, owner: 'worker-B' }),
  ]);

  // Exactly one worker performs the reversal; the other is excluded by the claim.
  assert.equal(ra.reversed + rb.reversed, 1);
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 100);
  assert.equal(wallet.getWallet(PLATFORM_ID, 'platform' as any).availableBalance, 0);
  const senderReversals = wallet.getLedger(SENDER_ID).filter((e) => e.reference === `tip:${K1}:sender_reversal`);
  assert.equal(senderReversals.length, 1, 'reversal credit applied exactly once');
});

// ── Scenario 5: restart during reconciliation (crashed mid-claim) ────────────
test('R4.5 restart after a crashed claim — lease expires, re-driven exactly once', async () => {
  const db = new FakeLedgerPrisma();
  const wallet = await fundedWallet({ platformCredited: true });
  db.seedSenderDebit(K1, OLD);
  db.seedPlatformCredit(K1, OLD);

  // Simulate a worker that claimed then crashed BEFORE reversing: a stale
  // 'reversing' marker with an expired lease and no money moved yet.
  db.reconciliations.push({
    id: 'recon-stale',
    businessKey: K1,
    senderId: SENDER_ID,
    reference: `tip:${K1}:sender_debit`,
    grossAmount: GROSS,
    platformFee: FEE,
    currency: 'NGN',
    status: 'reversing',
    leaseOwner: 'dead-worker',
    leaseUntil: new Date(Date.now() - 10 * 60 * 1000), // expired
  });

  const svc = new TipReconciliationService(db as any, wallet);
  const report = await svc.sweep({ graceMs: 0, owner: 'fresh-worker' });

  // The fresh worker re-acquires the expired lease and completes the reversal.
  assert.equal(report.reversed, 1);
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 100);
  assert.equal(wallet.getWallet(PLATFORM_ID, 'platform' as any).availableBalance, 0);
  const marker = db.reconciliations.find((r) => r.businessKey === K1);
  assert.equal(marker.status, 'reversed');
});

// ── Guard: a completed tip is NEVER reversed ─────────────────────────────────
test('R4.6 a debit with a matching Tip row is left untouched (resolved, not reversed)', async () => {
  const db = new FakeLedgerPrisma();
  const wallet = await fundedWallet({ platformCredited: true });
  db.seedSenderDebit(K2, OLD);
  db.seedPlatformCredit(K2, OLD);
  db.tips.push({ id: 'tip-1', idempotencyKey: K2 }); // the tip DID commit

  const svc = new TipReconciliationService(db as any, wallet);
  const report = await svc.sweep({ graceMs: 0 });

  assert.equal(report.reversed, 0);
  assert.equal(report.resolved, 1);
  // Money untouched: the legitimate debit stays.
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 90);
  assert.equal(wallet.getWallet(PLATFORM_ID, 'platform' as any).availableBalance, FEE);
});

// ── Guard: an in-flight debit younger than the grace window is not reversed ──
test('R4.7 a fresh debit inside the grace window is not reversed (avoids racing a live tip)', async () => {
  const db = new FakeLedgerPrisma();
  const wallet = await fundedWallet({ platformCredited: false });
  db.seedSenderDebit(K1, new Date()); // just now
  const svc = new TipReconciliationService(db as any, wallet);

  const report = await svc.sweep({ graceMs: 5 * 60 * 1000 });

  assert.equal(report.scanned, 0, 'debit younger than grace is excluded from the scan');
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 90);
});

// ─── M-1 closure: tip can never end both reversed and accepted ────────────────

// A minimal prisma fake for TippingService's assertNotReversed + in-transaction
// guard. Only the marker table is needed for these unit paths.
class M1Prisma extends FakeLedgerPrisma {
  appreciationIdempotencyRecord = {
    findUnique: async () => null,
    create: async ({ data }: any) => data,
  };
  auditLog = {
    create: async ({ data }: any) => data,
  };
  tip = {
    findUnique: async ({ where }: any) =>
      this.tips.find((t: any) => t.idempotencyKey === where.idempotencyKey) ?? null,
    create: async ({ data }: any) => {
      const row = { id: `tip-${Date.now()}`, ...data };
      this.tips.push(row);
      return row;
    },
  };
  creatorEarningsEntry = {
    create: async ({ data }: any) => ({ id: `earn-${Date.now()}`, ...data }),
  };
  user = {
    findUnique: async ({ where }: any) => ({
      id: where.id,
      email: 'user@example.com',
      trustState: 'continuity_active',
      role: 'creator',
      isVerified: true,
      verificationStatus: 'approved',
      displayName: 'Test User',
      creatorProfile: {
        id: 'cp-1',
        handle: 'test',
        displayName: 'Test Creator',
        verifiedStatus: 'approved',
        tippingEnabled: true,
      },
      professionalProfile: null,
    }),
  };
  moderationCase = {
    findFirst: async () => null,
  };
  nestReel = {
    findUnique: async () => null,
  };
  // Minimal $transaction shim: run the callback with this same fake (no real tx).
  async $transaction(fn: (tx: any) => Promise<any>, _opts?: any): Promise<any> {
    return fn(this);
  }
}

// ── M-1.1: sendAppreciation refuses when sweeper already reversed ─────────────
test('M-1.1 tip can never end both reversed and accepted — early guard refuses after reversal', async () => {
  const db = new M1Prisma();
  const wallet = new WalletService();
  // Pre-fund the sender so balance checks would otherwise pass.
  await wallet.recordCredit({ accountId: SENDER_ID, accountType: 'customer', amount: 100, currency: 'NGN', reference: 'seed:m1' });

  // Sweeper has already reversed this appreciation's orphaned debit.
  db.reconciliations.push({
    id: 'recon-reversed',
    businessKey: K1,
    senderId: SENDER_ID,
    reference: `tip:${K1}:sender_debit`,
    grossAmount: GROSS,
    platformFee: FEE,
    currency: 'NGN',
    status: 'reversed',
    leaseOwner: null,
    leaseUntil: null,
  });

  const tipping = new TippingService(db as any, undefined, wallet);

  await assert.rejects(
    () =>
      tipping.sendAppreciation({
        idempotencyKey: K1,
        senderId: SENDER_ID,
        recipientId: 'recipient-user',
        recipientType: 'creator',
        amount: GROSS,
        currency: 'NGN',
        contextType: 'profile',
        contentSafety: { moderationState: 'approved', misinformationRisk: 0 },
      }),
    (err: any) => {
      const body = err?.response ?? err;
      assert.equal(body?.failure, 'appreciation_reversed', `expected appreciation_reversed, got: ${JSON.stringify(body)}`);
      return true;
    },
  );

  // Wallet was NOT debited (early refusal before money moves).
  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 100);
});

// ── M-1.2: sendAppreciation refuses when sweeper is mid-reversal (reversing) ──
test('M-1.2 tip can never end both reversed and accepted — terminal guard refuses when reversing', async () => {
  const db = new M1Prisma();
  const wallet = new WalletService();
  await wallet.recordCredit({ accountId: SENDER_ID, accountType: 'customer', amount: 100, currency: 'NGN', reference: 'seed:m1b' });

  db.reconciliations.push({
    id: 'recon-reversing',
    businessKey: K1,
    senderId: SENDER_ID,
    reference: `tip:${K1}:sender_debit`,
    grossAmount: GROSS,
    platformFee: FEE,
    currency: 'NGN',
    status: 'reversing',
    leaseOwner: 'sweeper-worker',
    leaseUntil: new Date(Date.now() + 60000),
  });

  const tipping = new TippingService(db as any, undefined, wallet);

  await assert.rejects(
    () =>
      tipping.sendAppreciation({
        idempotencyKey: K1,
        senderId: SENDER_ID,
        recipientId: 'recipient-user',
        recipientType: 'creator',
        amount: GROSS,
        currency: 'NGN',
        contextType: 'profile',
        contentSafety: { moderationState: 'approved', misinformationRisk: 0 },
      }),
    (err: any) => {
      const body = err?.response ?? err;
      assert.equal(body?.failure, 'appreciation_reversed');
      return true;
    },
  );

  assert.equal(wallet.getWallet(SENDER_ID, 'customer').availableBalance, 100);
});

// ── M-1.3: concurrent race (same process) — exactly one of sweep/complete wins ─
test('M-1.3 tip can never end both reversed and accepted — concurrent race in single process', async () => {
  const db = new M1Prisma();
  db.seedSenderDebit(K2, OLD);
  db.seedPlatformCredit(K2, OLD);

  // Wallet: seed + simulate the orphaned debit that the crash left.
  const wallet = new WalletService();
  await wallet.recordCredit({ accountId: SENDER_ID, accountType: 'customer', amount: 100, currency: 'NGN', reference: 'seed:m1c' });
  await wallet.recordDebit({ accountId: SENDER_ID, accountType: 'customer', amount: GROSS, currency: 'NGN', reference: 'orphan:m1c', reason: 'adjustment' });
  await wallet.recordCredit({ accountId: PLATFORM_ID, accountType: 'platform' as any, amount: FEE, currency: 'NGN', reference: 'orphan:m1c:fee', reason: 'payment_split' });

  const sweeper = new TipReconciliationService(db as any, wallet);
  const tipping = new TippingService(db as any, undefined, wallet);

  // Race: sweeper and completion launched simultaneously.
  const [sweepResult, completionResult] = await Promise.allSettled([
    sweeper.sweep({ graceMs: 0, owner: 'race-sweeper' }),
    tipping.sendAppreciation({
      idempotencyKey: K2,
      senderId: SENDER_ID,
      recipientId: 'recipient-user',
      recipientType: 'creator',
      amount: GROSS,
      currency: 'NGN',
      contextType: 'profile',
      contentSafety: { moderationState: 'approved', misinformationRisk: 0 },
    }),
  ]);

  const swept =
    sweepResult.status === 'fulfilled' && sweepResult.value.reversed > 0;
  const completed =
    completionResult.status === 'fulfilled' &&
    completionResult.value.status === 'accepted';
  const refused =
    completionResult.status === 'rejected' &&
    (completionResult.reason?.response?.failure === 'appreciation_reversed' ||
      completionResult.reason?.failure === 'appreciation_reversed');

  // Exactly one of: swept XOR completed. If completion was blocked it shows as refused.
  const mutuallyExclusive = (swept && !completed && (refused || sweepResult.status === 'fulfilled')) || (!swept && completed);
  assert.ok(
    mutuallyExclusive,
    `M-1 violated: swept=${swept} completed=${completed} refused=${refused} ` +
      `sweepStatus=${sweepResult.status} completionStatus=${completionResult.status}`,
  );

  // Whether reversed or accepted, the tip row count + reversal marker are consistent.
  const tipCount = db.tips.length;
  const marker = db.reconciliations.find((r) => r.businessKey === K2);
  if (swept) {
    assert.equal(tipCount, 0, 'swept: no Tip row created');
    assert.equal(marker?.status, 'reversed');
  } else {
    assert.equal(tipCount, 1, 'completed: exactly one Tip row');
    // If a marker exists it must be resolved (not reversed).
    if (marker) {
      assert.notEqual(marker.status, 'reversed', 'marker must not be reversed when Tip accepted');
    }
  }
});
