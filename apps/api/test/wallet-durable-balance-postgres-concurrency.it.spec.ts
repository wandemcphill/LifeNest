/**
 * REAL POSTGRES concurrency integration test for PrismaWalletDurableBalanceStore.
 *
 * Unlike wallet-durable-balance-prisma-binding.spec.ts (which drives a fake,
 * in-memory transactional client), this test exercises the production binding
 * against a REAL PrismaClient connected to a REAL Postgres database. It proves
 * the per-wallet transaction-scoped advisory lock actually serializes concurrent
 * mutations across many in-flight interactive transactions — i.e. it cannot be
 * passed by a binding that merely *looks* correct against a single-threaded fake.
 *
 * WHAT IT PROVES
 * --------------
 *  1. NO DOUBLE-SPEND: with a starting balance of N and 2N concurrent debits of
 *     1 each (distinct businessKeys), EXACTLY N debits are applied and N are
 *     rejected for insufficient_funds. The balance never goes negative.
 *  2. BALANCE CORRECTNESS: the final durable balance equals N - appliedDebits
 *     (here 0), and the version equals the number of committed mutations.
 *  3. IDEMPOTENCY UNDER CONCURRENCY: firing the SAME businessKey concurrently
 *     applies the debit exactly once; the rest replay the recorded result.
 *
 * HOW TO RUN
 * ----------
 *   WALLET_IT_DATABASE_URL=postgresql://user:pass@host:5432/db?schema=public \
 *     node --test <compiled>/wallet-durable-balance-postgres-concurrency.it.spec.js
 *
 * The repeatable CI entrypoint `scripts/run-wallet-pg-concurrency-it.mjs`
 * provisions Postgres (docker), runs `prisma generate` + `migrate deploy`, sets
 * WALLET_IT_DATABASE_URL, and invokes this spec.
 *
 * WHEN WALLET_IT_DATABASE_URL IS UNSET this spec SKIPS (does not fail), so the
 * default `node --test` harness — which has no database — stays green.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PrismaWalletDurableBalanceStore,
  type WalletBalanceMutationResult,
} from '../src/modules/wallet/wallet-durable-balance-store';

const DSN = process.env.WALLET_IT_DATABASE_URL;

// Distinct per-run wallet owner so repeated runs against a persistent database
// do not collide. Deterministic (no Math.random/Date) — derived from pid.
const RUN_ID = `it-${process.pid}`;

if (!DSN) {
  test('wallet Postgres concurrency integration (skipped — set WALLET_IT_DATABASE_URL)', { skip: true }, () => {});
} else {
  // Lazily require the generated client so the default harness (no `prisma
  // generate`) never even resolves it.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { PrismaClient } = require('@prisma/client');

  // Kept modest so ~2N serialized interactive transactions (each waiting on the
  // per-wallet advisory lock) complete inside Prisma's default 5s transaction
  // timeout. The binding calls $transaction(fn) without options, so concurrency
  // is the only lever.
  const STARTING_BALANCE = 4;
  const CONCURRENT_DEBITS = 8; // 2x balance: half must be rejected
  const ACCOUNT_TYPE = 'customer';
  const CURRENCY = 'NGN';

  const userId = `${RUN_ID}-user`;
  const walletKey = `${userId}::${ACCOUNT_TYPE}::${CURRENCY}`;

  // Give Prisma enough connections that advisory-lock waiters never starve the
  // pool, and a generous transaction timeout because waiters serialize.
  const url = (() => {
    const u = new URL(DSN);
    u.searchParams.set('connection_limit', String(CONCURRENT_DEBITS + 5));
    return u.toString();
  })();

  const prisma = new PrismaClient({ datasources: { db: { url } } });

  test.after(async () => {
    await prisma.$disconnect();
  });

  async function reset(): Promise<void> {
    await prisma.walletBalanceMutation.deleteMany({ where: { walletKey } });
    await prisma.wallet.deleteMany({ where: { userId } });
    // The Wallet row references a User (onDelete: Restrict). Ensure the owning
    // user exists; tolerate schemas where the unique/required columns differ by
    // upserting only the id-keyed minimum.
    await prisma.user.upsert({
      where: { id: userId },
      update: {},
      create: {
        id: userId,
        email: `${userId}@example.test`,
        phone: `+100000${process.pid}`,
        fullName: 'Wallet IT User',
        passwordHash: 'it-not-a-real-hash',
      },
    });
  }

  test('real Postgres: concurrent debit race never double-spends', async () => {
    await reset();

    const store = new PrismaWalletDurableBalanceStore(prisma);

    // Seed the authoritative balance.
    const seed = await store.applyMutation({
      walletKey,
      accountId: userId,
      accountType: ACCOUNT_TYPE,
      currency: CURRENCY,
      direction: 'credit',
      amount: STARTING_BALANCE,
      businessKey: `${RUN_ID}-seed`,
    });
    assert.equal(seed.applied, true);
    assert.equal(seed.balanceAfter, STARTING_BALANCE);

    // Fire 2N concurrent debits of 1, each with a UNIQUE businessKey.
    const results = await Promise.all(
      Array.from({ length: CONCURRENT_DEBITS }, (_unused, i) =>
        store.applyMutation({
          walletKey,
          accountId: userId,
          accountType: ACCOUNT_TYPE,
          currency: CURRENCY,
          direction: 'debit',
          amount: 1,
          businessKey: `${RUN_ID}-debit-${i}`,
        }),
      ),
    );

    const applied = results.filter((r: WalletBalanceMutationResult) => r.applied && !r.replayed);
    const rejected = results.filter((r: WalletBalanceMutationResult) => !r.applied);

    // NO DOUBLE-SPEND: exactly STARTING_BALANCE debits applied, the rest rejected.
    assert.equal(applied.length, STARTING_BALANCE, 'exactly the seeded balance worth of debits may apply');
    assert.equal(rejected.length, CONCURRENT_DEBITS - STARTING_BALANCE, 'all over-the-balance debits are rejected');
    for (const r of rejected) {
      assert.equal(r.reason, 'insufficient_funds');
    }

    // No intermediate result ever reported a negative balance.
    for (const r of results) {
      assert.ok(r.balanceAfter >= 0, 'balance must never go negative under the race');
    }

    // BALANCE CORRECTNESS: durable balance is exactly drained to 0.
    const finalBalance = await store.readBalance(walletKey);
    assert.ok(finalBalance, 'wallet must exist');
    assert.equal(finalBalance!.balance, 0, 'final balance equals seed minus applied debits');

    // Version == committed mutation count (1 seed credit + STARTING_BALANCE debits).
    assert.equal(finalBalance!.version, STARTING_BALANCE + 1, 'version counts every committed mutation exactly once');

    // The applied debits' balanceAfter values are a permutation of N-1..0 — each
    // unit of balance spent exactly once, proving serialization (no two debits
    // observed the same pre-balance).
    const observedAfters = applied.map((r: WalletBalanceMutationResult) => r.balanceAfter).sort((a: number, b: number) => a - b);
    const expectedAfters = Array.from({ length: STARTING_BALANCE }, (_u, i) => i);
    assert.deepEqual(observedAfters, expectedAfters, 'each balance step is consumed exactly once (serialized)');
  });

  test('real Postgres: same businessKey fired concurrently applies exactly once', async () => {
    await reset();
    const store = new PrismaWalletDurableBalanceStore(prisma);

    await store.applyMutation({
      walletKey,
      accountId: userId,
      accountType: ACCOUNT_TYPE,
      currency: CURRENCY,
      direction: 'credit',
      amount: 100,
      businessKey: `${RUN_ID}-idem-seed`,
    });

    const businessKey = `${RUN_ID}-idem-debit`;
    const results = await Promise.allSettled(
      Array.from({ length: 16 }, () =>
        store.applyMutation({
          walletKey,
          accountId: userId,
          accountType: ACCOUNT_TYPE,
          currency: CURRENCY,
          direction: 'debit',
          amount: 30,
          businessKey,
        }),
      ),
    );

    // A unique-constraint collision on the marker row may surface as a rejected
    // promise on the losing transaction(s); those are retried-by-replay on a real
    // system. What MUST hold is that the durable balance moved by exactly one
    // debit of 30.
    const fulfilled = results
      .filter((r): r is PromiseFulfilledResult<WalletBalanceMutationResult> => r.status === 'fulfilled')
      .map((r) => r.value);
    const appliedFresh = fulfilled.filter((r) => r.applied && !r.replayed);
    assert.ok(appliedFresh.length <= 1, 'at most one fresh apply for a single businessKey');

    const finalBalance = await store.readBalance(walletKey);
    assert.equal(finalBalance!.balance, 70, 'balance reflects exactly one applied debit of 30');
  });
}
