/**
 * R6 — REAL POSTGRES proof for the tipping reconciliation sweeper (R4) and the
 * creator earnings release saga (R5).
 *
 * Exercises the production services (TipReconciliationService,
 * CreatorEarningsReleaseService) on top of the REAL durable wallet authority
 * (PrismaWalletDurableBalanceStore) against a REAL PrismaClient + REAL Postgres.
 * No fakes, no in-memory stores for the money path.
 *
 * Gated on FIN_RECON_IT_DATABASE_URL; SKIPS when unset so the default harness
 * stays green.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { PrismaWalletDurableBalanceStore } from '../src/modules/wallet/wallet-durable-balance-store';
import { WalletService } from '../src/modules/wallet/wallet.service';
import { TipReconciliationService } from '../src/modules/tipping/tip-reconciliation.service';
import { CreatorEarningsReleaseService } from '../src/modules/tipping/creator-earnings-release.service';

const DSN = process.env.FIN_RECON_IT_DATABASE_URL;
const RUN = `r6-${process.pid}`;

if (!DSN) {
  test('financial reconciliation integration (skipped — set FIN_RECON_IT_DATABASE_URL)', { skip: true }, () => {});
} else {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PrismaClient } = require('@prisma/client');
  const url = (() => {
    const u = new URL(DSN);
    u.searchParams.set('connection_limit', '20');
    return u.toString();
  })();
  const prisma = new PrismaClient({
    datasources: { db: { url } },
    transactionOptions: { maxWait: 120000, timeout: 120000 },
  });

  test.after(async () => {
    await prisma.$disconnect();
  });

  function newWallet(): InstanceType<typeof WalletService> {
    const store = new PrismaWalletDurableBalanceStore(prisma);
    return new WalletService(prisma as any, undefined, undefined, undefined, undefined, store as any);
  }

  async function ensureUser(id: string): Promise<void> {
    await prisma.user.upsert({
      where: { id },
      update: {},
      create: {
        id,
        email: `${id}@example.test`,
        phone: `+1${Math.floor(Number(process.hrtime.bigint() % 1000000000n))}`,
        fullName: 'R6 IT User',
        passwordHash: 'it-not-a-real-hash',
      },
    });
  }

  // ── R6.A — 100 orphaned debits reconciled concurrently ─────────────────────
  test('R6.A real Postgres: 100 orphaned tip debits reconciled concurrently — 0 orphans, exact conservation', async () => {
    const senderId = `${RUN}-A-sender`;
    await ensureUser(senderId);
    const accountType = 'customer';
    const currency = 'NGN';
    const walletKey = `${senderId}::${accountType}::${currency}`;

    // Clean slate.
    await prisma.tipReconciliation.deleteMany({ where: { senderId } });
    await prisma.walletBalanceMutation.deleteMany({ where: { walletKey } });
    const existingWallet = await prisma.wallet.findFirst({ where: { userId: senderId, accountType, currency } });
    if (existingWallet) {
      await prisma.ledgerEntry.deleteMany({ where: { walletId: existingWallet.id } });
    }
    await prisma.wallet.deleteMany({ where: { userId: senderId } });

    const wallet = newWallet();
    const N = 100;
    const GROSS = 10;

    // Fund the sender enough to absorb 100 debits, then commit 100 orphaned
    // sender debits (the Tip rows never landed — exactly the crash window).
    await wallet.recordCredit({ accountId: senderId, accountType, amount: N * GROSS, currency, reference: `${RUN}-A-seed` });
    const keys: string[] = [];
    for (let i = 0; i < N; i += 1) {
      const k = `${RUN}-A-${i}`;
      keys.push(k);
      await wallet.recordDebit({
        accountId: senderId,
        accountType,
        amount: GROSS,
        currency,
        reference: `tip:${k}:sender_debit`,
        reason: 'adjustment',
        metadata: { ledgerRole: 'sender_debit', idempotencyKey: k, senderId, senderAccountType: accountType, currency },
      });
    }

    const beforeBalance = await wallet.getWallet(senderId, accountType);
    const beforeLedger = await prisma.ledgerEntry.count({ where: { wallet: { userId: senderId } } });
    const beforeMutations = await prisma.walletBalanceMutation.count({ where: { walletKey } });
    const beforeMarkers = await prisma.tipReconciliation.count({ where: { senderId } });

    assert.equal(beforeBalance.availableBalance, 0, 'all funds debited by the orphaned debits');

    // Run 4 sweepers CONCURRENTLY over the same 100 orphans (graceMs 0 → all due).
    const sweepers = Array.from({ length: 4 }, () => new TipReconciliationService(prisma as any, wallet));
    const reports = await Promise.all(sweepers.map((s, i) => s.sweep({ graceMs: 0, owner: `A-w${i}` })));
    const reversedTotal = reports.reduce((n, r) => n + r.reversed, 0);

    const afterBalance = await wallet.getWallet(senderId, accountType);
    const markers = await prisma.tipReconciliation.findMany({ where: { senderId } });
    const reversedMarkers = markers.filter((m: any) => m.status === 'reversed').length;
    const reversalCredits = await prisma.ledgerEntry.count({
      where: { wallet: { userId: senderId }, reference: { contains: ':sender_reversal' } },
    });
    const afterLedger = await prisma.ledgerEntry.count({ where: { wallet: { userId: senderId } } });
    const afterMutations = await prisma.walletBalanceMutation.count({ where: { walletKey } });
    const finalWalletRow = await prisma.wallet.findFirst({ where: { userId: senderId, accountType, currency } });

    // Orphan = a sender_debit with no Tip and no reversed marker.
    const orphanRemaining = keys.filter((k) => !markers.some((m: any) => m.businessKey === k && m.status === 'reversed')).length;

    console.log(JSON.stringify({
      test: 'R6.A',
      before: { balance: beforeBalance.availableBalance, ledgerCount: beforeLedger, mutationCount: beforeMutations, markerCount: beforeMarkers },
      after: { balance: afterBalance.availableBalance, ledgerCount: afterLedger, mutationCount: afterMutations, markerCount: markers.length, balanceVersion: Number(finalWalletRow.balanceVersion) },
      reversedTotal, reversedMarkers, reversalCredits, orphanRemaining,
    }));

    assert.equal(reversedTotal, N, 'every orphan reversed exactly once across the concurrent sweepers');
    assert.equal(reversedMarkers, N, 'one reversed marker per orphan');
    assert.equal(reversalCredits, N, 'exactly one reversal credit per orphan (no double refund)');
    assert.equal(orphanRemaining, 0, '0 orphaned records remain');
    assert.equal(afterBalance.availableBalance, N * GROSS, 'sender fully made whole — exact balance conservation');
  });

  // ── R6.B — 100 creator earnings released concurrently ──────────────────────
  test('R6.B real Postgres: 100 creator earnings released concurrently — exactly one credit per earning', async () => {
    const creatorId = `${RUN}-B-creator`;
    const senderId = `${RUN}-B-sender`;
    await ensureUser(creatorId);
    await ensureUser(senderId);
    const currency = 'NGN';
    const CREATOR_AMOUNT = 6;
    const N = 100;

    // Clean slate for this creator's earnings/tips/wallet.
    await prisma.creatorEarningsEntry.deleteMany({ where: { recipientId: creatorId } });
    await prisma.tip.deleteMany({ where: { recipientId: creatorId } });
    const cWallet = await prisma.wallet.findFirst({ where: { userId: creatorId, accountType: 'creator', currency } });
    if (cWallet) {
      await prisma.ledgerEntry.deleteMany({ where: { walletId: cWallet.id } });
    }
    await prisma.walletBalanceMutation.deleteMany({ where: { walletKey: `${creatorId}::creator::${currency}` } });
    await prisma.wallet.deleteMany({ where: { userId: creatorId } });

    const past = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const earningIds: string[] = [];
    for (let i = 0; i < N; i += 1) {
      const tip = await prisma.tip.create({
        data: {
          senderId, recipientId: creatorId, recipientType: 'creator',
          amount: '10', currency, platformFee: '4', creatorAmount: String(CREATOR_AMOUNT),
          reference: `${RUN}-B-tip-${i}`, idempotencyKey: `${RUN}-B-k-${i}`, status: 'accepted',
        },
      });
      const earning = await prisma.creatorEarningsEntry.create({
        data: {
          tipId: tip.id, recipientId: creatorId, recipientType: 'creator',
          grossAmount: '10', platformFee: '4', creatorAmount: String(CREATOR_AMOUNT), currency,
          status: 'pending', holdUntil: past, receipt: {},
        },
      });
      earningIds.push(earning.id);
    }

    const wallet = newWallet();
    const walletKey = `${creatorId}::creator::${currency}`;
    const beforeBalance = await wallet.getWallet(creatorId, 'creator' as any);
    const beforeMutations = await prisma.walletBalanceMutation.count({ where: { walletKey } });

    // 4 release workers concurrently over all 100 due earnings (shared prisma pool).
    const workers = Array.from({ length: 4 }, () => new CreatorEarningsReleaseService(prisma as any, wallet));
    const reports = await Promise.all(workers.map((w, i) => w.releaseDue({ limit: N, owner: `B-w${i}` })));
    const releasedTotal = reports.reduce((n, r) => n + r.released, 0);

    const afterBalance = await wallet.getWallet(creatorId, 'creator' as any);
    const releasedRows = await prisma.creatorEarningsEntry.count({ where: { recipientId: creatorId, status: 'released' } });
    const releaseCredits = await prisma.ledgerEntry.count({ where: { wallet: { userId: creatorId }, reference: { contains: ':release' } } });
    const afterMutations = await prisma.walletBalanceMutation.count({ where: { walletKey } });
    const finalWalletRow = await prisma.wallet.findFirst({ where: { userId: creatorId, accountType: 'creator', currency } });

    console.log(JSON.stringify({
      test: 'R6.B',
      before: { balance: beforeBalance.availableBalance, mutationCount: beforeMutations },
      after: { balance: afterBalance.availableBalance, releasedRows, releaseCredits, mutationCount: afterMutations, balanceVersion: Number(finalWalletRow.balanceVersion) },
      releasedTotal,
    }));

    assert.equal(releasedTotal, N, 'every earning released exactly once across concurrent workers');
    assert.equal(releasedRows, N, 'every earning row marked released');
    assert.equal(releaseCredits, N, 'exactly one release credit per earning (no double credit)');
    assert.equal(afterBalance.availableBalance, N * CREATOR_AMOUNT, 'creator credited the exact aggregate');
  });

  // ── R6.C — TWO OS PROCESSES release the SAME earning → single credit ────────
  test('R6.C two separate processes release one earning — exactly one creator credit', async () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { spawn } = require('node:child_process');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const path = require('node:path');

    const creatorId = `${RUN}-C-creator`;
    const senderId = `${RUN}-C-sender`;
    await ensureUser(creatorId);
    await ensureUser(senderId);
    const currency = 'NGN';
    const CREATOR_AMOUNT = 6;
    const walletKey = `${creatorId}::creator::${currency}`;

    await prisma.creatorEarningsEntry.deleteMany({ where: { recipientId: creatorId } });
    await prisma.tip.deleteMany({ where: { recipientId: creatorId } });
    const cWallet = await prisma.wallet.findFirst({ where: { userId: creatorId, accountType: 'creator', currency } });
    if (cWallet) {
      await prisma.ledgerEntry.deleteMany({ where: { walletId: cWallet.id } });
    }
    await prisma.walletBalanceMutation.deleteMany({ where: { walletKey } });
    await prisma.wallet.deleteMany({ where: { userId: creatorId } });

    const past = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const tip = await prisma.tip.create({
      data: {
        senderId, recipientId: creatorId, recipientType: 'creator',
        amount: '10', currency, platformFee: '4', creatorAmount: String(CREATOR_AMOUNT),
        reference: `${RUN}-C-tip`, idempotencyKey: `${RUN}-C-k`, status: 'accepted',
      },
    });
    const earning = await prisma.creatorEarningsEntry.create({
      data: {
        tipId: tip.id, recipientId: creatorId, recipientType: 'creator',
        grossAmount: '10', platformFee: '4', creatorAmount: String(CREATOR_AMOUNT), currency,
        status: 'pending', holdUntil: past, receipt: {},
      },
    });

    const workerJs = path.join(__dirname, 'creator-earnings-release-mp-worker.js');
    const runWorker = (label: string): Promise<{ code: number; out: string }> =>
      new Promise((resolve) => {
        const cp = spawn(process.execPath, [workerJs], {
          env: { ...process.env, MP_DSN: url, MP_EARNING_ID: earning.id, MP_LABEL: label },
          stdio: ['ignore', 'pipe', 'inherit'],
        });
        let out = '';
        cp.stdout.on('data', (d: Buffer) => { out += d.toString(); });
        cp.on('close', (code: number) => resolve({ code, out }));
      });

    const [a, b] = await Promise.all([runWorker('A'), runWorker('B')]);

    // Read the AUTHORITATIVE balance from Postgres — the credits happened in child
    // processes, so a fresh in-memory WalletService here would (correctly) show 0.
    const releaseCredits = await prisma.ledgerEntry.count({ where: { wallet: { userId: creatorId }, reference: { contains: ':release' } } });
    const mutationCount = await prisma.walletBalanceMutation.count({ where: { walletKey } });
    const finalRow = await prisma.creatorEarningsEntry.findUnique({ where: { id: earning.id } });
    const walletRow = await prisma.wallet.findFirst({ where: { userId: creatorId, accountType: 'creator', currency } });
    const finalBalance = walletRow ? Number(walletRow.availableBalance) : 0;

    console.log(JSON.stringify({
      test: 'R6.C', workerA: a.out.trim(), workerB: b.out.trim(), exitA: a.code, exitB: b.code,
      finalBalance, releaseCredits, mutationCount,
      balanceVersion: walletRow ? Number(walletRow.balanceVersion) : 0, status: finalRow.status,
    }));

    assert.equal(a.code, 0, 'worker A exited cleanly');
    assert.equal(b.code, 0, 'worker B exited cleanly');
    assert.equal(releaseCredits, 1, 'exactly one release credit despite two processes');
    assert.equal(mutationCount, 1, 'exactly one durable wallet mutation marker');
    assert.equal(finalBalance, CREATOR_AMOUNT, 'creator credited exactly once (durable balance)');
    assert.equal(finalRow.status, 'released', 'earning ends released');
  });
}
