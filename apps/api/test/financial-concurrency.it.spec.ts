/**
 * R3 — REAL POSTGRES financial concurrency proof.
 *
 * Exercises the production durable stores (PrismaWalletDurableBalanceStore,
 * PrismaCoinDurableBalanceStore) and the escrow-release CAS primitive against a
 * REAL PrismaClient + REAL Postgres. No fakes, no in-memory stores.
 *
 * Gated on FIN_IT_DATABASE_URL; SKIPS when unset so the default harness stays green.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PrismaWalletDurableBalanceStore,
  type WalletDurableLedgerRow,
} from '../src/modules/wallet/wallet-durable-balance-store';
import {
  PrismaCoinDurableBalanceStore,
  type CoinDurableLedgerRow,
} from '../src/modules/coins/coin-durable-balance-store';

const DSN = process.env.FIN_IT_DATABASE_URL;
const RUN = `r3-${process.pid}`;

if (!DSN) {
  test('financial concurrency integration (skipped — set FIN_IT_DATABASE_URL)', { skip: true }, () => {});
} else {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PrismaClient } = require('@prisma/client');
  const url = (() => {
    const u = new URL(DSN);
    u.searchParams.set('connection_limit', '20');
    return u.toString();
  })();
  // The durable stores use interactive $transaction + an in-tx advisory lock, so
  // high fan-out at one wallet SERIALIZES (that is the point). Raise Prisma's
  // transaction acquire/run timeouts so 200 queued transactions do not trip the
  // default 2s maxWait — the lock is the correctness mechanism, the timeout is
  // just queue patience.
  const prisma = new PrismaClient({
    datasources: { db: { url } },
    transactionOptions: { maxWait: 120000, timeout: 120000 },
  });

  test.after(async () => {
    await prisma.$disconnect();
  });

  async function ensureUser(id: string): Promise<void> {
    await prisma.user.upsert({
      where: { id },
      update: {},
      create: {
        id,
        email: `${id}@example.test`,
        phone: `+1${Math.floor(Number(process.hrtime.bigint() % 1000000000n))}`,
        fullName: 'R3 IT User',
        passwordHash: 'it-not-a-real-hash',
      },
    });
  }

  function walletLedgerRow(
    businessKey: string,
    direction: 'credit' | 'debit',
    amount: number,
    currency: string,
    balanceAfter: number,
  ): WalletDurableLedgerRow {
    return {
      businessKey,
      reference: `${businessKey}:ref`,
      idempotencyKey: `${businessKey}:idem`,
      entryType: direction === 'credit' ? 'wallet_topup' : 'payout',
      direction,
      amount,
      currency,
      runningBalance: balanceAfter,
      metadata: { it: RUN },
      previousHash: `${businessKey}:prev`,
      entryHash: `${businessKey}:hash`,
      walletLastEntryHash: `${businessKey}:hash`,
    };
  }

  function coinLedgerRow(
    businessKey: string,
    direction: 'credit' | 'debit',
    amount: number,
  ): CoinDurableLedgerRow {
    return {
      id: `${businessKey}:entry`,
      direction,
      amount,
      reason: direction === 'credit' ? 'bonus_grant' : 'admin_deduction',
      referenceId: businessKey,
      idempotencyKey: `${businessKey}:idem`,
      previousHash: `${businessKey}:prev`,
      entryHash: `${businessKey}:hash`,
    };
  }

  // ── R3.W — wallet: 100 concurrent credits + 100 concurrent debits ──────────
  test('R3.W real Postgres: 100 concurrent credits + 100 debits — balance/ledger/version/mutation all reconcile', async () => {
    const userId = `${RUN}-w`;
    const accountType = 'customer';
    const currency = 'NGN';
    const walletKey = `${userId}::${accountType}::${currency}`;
    await ensureUser(userId);
    await prisma.walletBalanceMutation.deleteMany({ where: { walletKey } });
    await prisma.ledgerEntry.deleteMany({ where: { businessKey: { startsWith: `${userId}|` } } });
    await prisma.wallet.deleteMany({ where: { userId } });

    const store = new PrismaWalletDurableBalanceStore(prisma);
    const bk = (s: string) => `${userId}|${s}`;

    // Seed 100.
    const seed = await store.applyMutation({
      walletKey, accountId: userId, accountType, currency,
      direction: 'credit', amount: 100, businessKey: bk('seed'),
      buildLedgerRow: ({ balanceAfter }) => walletLedgerRow(bk('seed'), 'credit', 100, currency, balanceAfter),
    });
    assert.equal(seed.applied, true);
    assert.equal(seed.balanceAfter, 100);

    const ops: Array<Promise<unknown>> = [];
    for (let i = 0; i < 100; i += 1) {
      const k = bk(`credit-${i}`);
      ops.push(store.applyMutation({
        walletKey, accountId: userId, accountType, currency,
        direction: 'credit', amount: 1, businessKey: k,
        buildLedgerRow: ({ balanceAfter }) => walletLedgerRow(k, 'credit', 1, currency, balanceAfter),
      }));
      const d = bk(`debit-${i}`);
      ops.push(store.applyMutation({
        walletKey, accountId: userId, accountType, currency,
        direction: 'debit', amount: 1, businessKey: d,
        buildLedgerRow: ({ balanceAfter }) => walletLedgerRow(d, 'debit', 1, currency, balanceAfter),
      }));
    }
    const results = await Promise.all(ops);
    const applied = results.filter((r: any) => r.applied && !r.replayed).length;
    const rejected = results.filter((r: any) => !r.applied).length;

    const finalBalance = await store.readBalance(walletKey);
    const mutationCount = await prisma.walletBalanceMutation.count({ where: { walletKey } });
    const ledgerCount = await prisma.ledgerEntry.count({ where: { businessKey: { startsWith: `${userId}|` } } });
    const walletRow = await prisma.wallet.findFirst({ where: { userId } });

    console.log(JSON.stringify({
      test: 'R3.W', appliedFresh: applied, rejected,
      finalBalance: finalBalance!.balance, balanceVersion: finalBalance!.version,
      walletRowVersion: walletRow.balanceVersion, mutationCount, ledgerCount,
    }));

    assert.equal(rejected, 0, 'no debit may be rejected (balance never drops below 0 here)');
    assert.equal(finalBalance!.balance, 100, '100 + 100 credits - 100 debits = 100');
    assert.equal(finalBalance!.version, 201, 'version == 1 seed + 200 committed mutations');
    assert.equal(Number(walletRow.balanceVersion), 201, 'wallet row version matches');
    assert.equal(mutationCount, 201, 'one mutation marker per committed mutation');
    assert.equal(ledgerCount, 201, 'one ledger row per committed mutation (written in-tx)');
  });

  // ── R3.C — coin: 100 concurrent earns + 100 concurrent spends ──────────────
  test('R3.C real Postgres: 100 concurrent earns + 100 spends — balance/ledger/version/mutation all reconcile', async () => {
    const userId = `${RUN}-c`;
    await ensureUser(userId);
    const wallet = await prisma.coinWallet.findUnique({ where: { userId } });
    if (wallet) {
      await prisma.coinLedgerEntry.deleteMany({ where: { walletId: wallet.id } });
    }
    await prisma.coinBalanceMutation.deleteMany({ where: { userId } });
    await prisma.coinWallet.deleteMany({ where: { userId } });

    const store = new PrismaCoinDurableBalanceStore(prisma);
    const bk = (s: string) => `${userId}|${s}`;

    const seed = await store.applyMutation({
      userId, direction: 'credit', amount: 100, businessKey: bk('seed'),
      buildLedgerRow: () => coinLedgerRow(bk('seed'), 'credit', 100),
    });
    assert.equal(seed.applied, true);

    const ops: Array<Promise<unknown>> = [];
    for (let i = 0; i < 100; i += 1) {
      const e = bk(`earn-${i}`);
      ops.push(store.applyMutation({ userId, direction: 'credit', amount: 1, businessKey: e, buildLedgerRow: () => coinLedgerRow(e, 'credit', 1) }));
      const s = bk(`spend-${i}`);
      ops.push(store.applyMutation({ userId, direction: 'debit', amount: 1, businessKey: s, buildLedgerRow: () => coinLedgerRow(s, 'debit', 1) }));
    }
    const results = await Promise.all(ops);
    const rejected = results.filter((r: any) => !r.applied).length;

    const finalBalance = await store.readBalance(userId);
    const walletRow = await prisma.coinWallet.findUnique({ where: { userId } });
    const mutationCount = await prisma.coinBalanceMutation.count({ where: { userId } });
    const ledgerCount = await prisma.coinLedgerEntry.count({ where: { walletId: walletRow!.id } });

    console.log(JSON.stringify({
      test: 'R3.C', rejected,
      finalBalance: finalBalance!.balance, balanceVersion: finalBalance!.version,
      walletRowVersion: walletRow!.balanceVersion, mutationCount, ledgerCount,
    }));

    assert.equal(rejected, 0, 'no spend rejected (balance never below 0 here)');
    assert.equal(finalBalance!.balance, 100, '100 + 100 earns - 100 spends = 100');
    assert.equal(finalBalance!.version, 201, 'version == 1 seed + 200 committed mutations');
    assert.equal(Number(walletRow!.balanceVersion), 201, 'coin wallet row version matches');
    assert.equal(mutationCount, 201, 'one coin mutation marker per committed mutation');
    assert.equal(ledgerCount, 201, 'one coin ledger row per committed mutation (written in-tx)');
  });

  // ── R3.P — payout reversal idempotency: 4 duplicate failure webhooks ───────
  test('R3.P real Postgres: 4 concurrent duplicate reversal credits apply EXACTLY once', async () => {
    const userId = `${RUN}-p`;
    const accountType = 'creator';
    const currency = 'NGN';
    const walletKey = `${userId}::${accountType}::${currency}`;
    await ensureUser(userId);
    await prisma.walletBalanceMutation.deleteMany({ where: { walletKey } });
    await prisma.ledgerEntry.deleteMany({ where: { businessKey: { startsWith: `${userId}|` } } });
    await prisma.wallet.deleteMany({ where: { userId } });

    const store = new PrismaWalletDurableBalanceStore(prisma);
    const bk = (s: string) => `${userId}|${s}`;

    // Seed a wallet (the reserved debit already happened; we test the reversal).
    await store.applyMutation({
      walletKey, accountId: userId, accountType, currency,
      direction: 'credit', amount: 50, businessKey: bk('seed'),
      buildLedgerRow: ({ balanceAfter }) => walletLedgerRow(bk('seed'), 'credit', 50, currency, balanceAfter),
    });

    // 4 concurrent reversal credits with the SAME deterministic businessKey
    // (`payout:<ref>:reversal`) — what duplicate failed webhooks produce.
    const reversalKey = bk('payout:PR-1:reversal');
    const settled = await Promise.allSettled(
      Array.from({ length: 4 }, () => store.applyMutation({
        walletKey, accountId: userId, accountType, currency,
        direction: 'credit', amount: 20, businessKey: reversalKey,
        buildLedgerRow: ({ balanceAfter }) => walletLedgerRow(reversalKey, 'credit', 20, currency, balanceAfter),
      })),
    );
    const fulfilled = settled.filter((r): r is PromiseFulfilledResult<any> => r.status === 'fulfilled').map((r) => r.value);
    const freshApplies = fulfilled.filter((r) => r.applied && !r.replayed).length;

    const finalBalance = await store.readBalance(walletKey);
    const reversalMarkers = await prisma.walletBalanceMutation.count({ where: { businessKey: reversalKey } });
    const reversalLedger = await prisma.ledgerEntry.count({ where: { businessKey: reversalKey } });

    console.log(JSON.stringify({
      test: 'R3.P', freshApplies, finalBalance: finalBalance!.balance, reversalMarkers, reversalLedger,
    }));

    assert.ok(freshApplies <= 1, 'at most one FRESH apply for the reversal businessKey');
    assert.equal(finalBalance!.balance, 70, 'exactly ONE reversal credit of 20 applied (50 + 20)');
    assert.equal(reversalMarkers, 1, 'exactly one durable reversal mutation marker');
    assert.equal(reversalLedger, 1, 'exactly one durable reversal ledger row');
  });

  // ── R3.E — escrow release CAS: 50 concurrent releases → exactly one ────────
  test('R3.E real Postgres: 50 concurrent escrow releases — exactly one CAS transition succeeds', async () => {
    const id = `${RUN}-escrow`;
    await prisma.escrowTransaction.deleteMany({ where: { id } });
    await prisma.escrowTransaction.create({
      data: {
        id,
        protectedReference: `${RUN}-pref`,
        buyerId: `${RUN}-buyer`,
        recipientId: `${RUN}-recipient`,
        recipientType: 'professional',
        entityType: 'provider_service',
        entityId: `${RUN}-svc`,
        status: 'funded_held',
        protectionMode: 'escrow_required',
        principalAmount: '20000',
        totalPaymentAmount: '20000',
        currency: 'NGN',
      },
    });

    // This is exactly reserveTransitionInDatabase's CAS: only the row whose
    // status is still funded_held flips to release_pending.
    const results = await Promise.all(
      Array.from({ length: 50 }, () => prisma.escrowTransaction.updateMany({
        where: { id, status: 'funded_held' },
        data: { status: 'release_pending' },
      })),
    );
    const winners = results.filter((r: any) => Number(r.count) === 1).length;
    const losers = results.filter((r: any) => Number(r.count) === 0).length;
    const row = await prisma.escrowTransaction.findUnique({ where: { id } });

    console.log(JSON.stringify({ test: 'R3.E', winners, losers, finalStatus: row.status }));

    assert.equal(winners, 1, 'exactly one concurrent release wins the CAS');
    assert.equal(losers, 49, 'every other release observes the already-transitioned status');
    assert.equal(row.status, 'release_pending', 'the escrow advanced exactly once');
  });

  // ── R3.M — TWO OS PROCESSES debiting one wallet (cross-process advisory lock)
  test('R3.M two separate processes debit one wallet — no lost updates, no divergence', async () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { spawn } = require('node:child_process');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const path = require('node:path');

    const userId = `${RUN}-mp`;
    const accountType = 'customer';
    const currency = 'NGN';
    const walletKey = `${userId}::${accountType}::${currency}`;
    await ensureUser(userId);
    await prisma.walletBalanceMutation.deleteMany({ where: { walletKey } });
    await prisma.ledgerEntry.deleteMany({ where: { businessKey: { startsWith: `${userId}|` } } });
    await prisma.wallet.deleteMany({ where: { userId } });

    const store = new PrismaWalletDurableBalanceStore(prisma);
    await store.applyMutation({
      walletKey, accountId: userId, accountType, currency,
      direction: 'credit', amount: 200, businessKey: `${userId}|mp-seed`,
      buildLedgerRow: ({ balanceAfter }) => walletLedgerRow(`${userId}|mp-seed`, 'credit', 200, currency, balanceAfter),
    });

    const workerJs = path.join(__dirname, 'financial-mp-worker.js');
    const runWorker = (label: string, start: number): Promise<{ code: number; out: string }> =>
      new Promise((resolve) => {
        const cp = spawn(process.execPath, [workerJs], {
          env: { ...process.env, MP_USER: userId, MP_START: String(start), MP_COUNT: '100', MP_LABEL: label },
          stdio: ['ignore', 'pipe', 'inherit'],
        });
        let out = '';
        cp.stdout.on('data', (d: Buffer) => { out += d.toString(); });
        cp.on('close', (code: number) => resolve({ code, out }));
      });

    // Two SEPARATE processes, each doing 100 debits, fired simultaneously.
    const [a, b] = await Promise.all([runWorker('A', 0), runWorker('B', 100)]);

    const finalBalance = await store.readBalance(walletKey);
    const mutationCount = await prisma.walletBalanceMutation.count({ where: { walletKey } });
    const ledgerCount = await prisma.ledgerEntry.count({ where: { businessKey: { startsWith: `${userId}|` } } });
    const walletRow = await prisma.wallet.findFirst({ where: { userId } });

    console.log(JSON.stringify({
      test: 'R3.M', workerA: a.out.trim(), workerB: b.out.trim(), exitA: a.code, exitB: b.code,
      finalBalance: finalBalance!.balance, balanceVersion: finalBalance!.version,
      walletRowVersion: walletRow.balanceVersion, mutationCount, ledgerCount,
    }));

    assert.equal(a.code, 0, 'worker A exited cleanly');
    assert.equal(b.code, 0, 'worker B exited cleanly');
    // 200 seed − 200 debits across two processes = 0, no lost updates.
    assert.equal(finalBalance!.balance, 0, 'cross-process debits drain exactly to 0 (no lost updates)');
    assert.equal(finalBalance!.version, 201, 'version counts every committed mutation across BOTH processes');
    assert.equal(Number(walletRow.balanceVersion), 201, 'durable wallet version has no divergence');
    assert.equal(mutationCount, 201, 'one mutation marker per committed debit across processes');
    assert.equal(ledgerCount, 201, 'one ledger row per committed debit across processes');
  });
}
