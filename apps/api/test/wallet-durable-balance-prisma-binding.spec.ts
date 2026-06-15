/**
 * THREAD AF — Prisma binding certification for the wallet durable balance store.
 *
 * Exercises PrismaWalletDurableBalanceStore against a fake transactional client
 * that mimics the Postgres schema (Wallet.balanceVersion + WalletBalanceMutation):
 * - fail-closed when no transactional client is available,
 * - advisory lock taken inside the transaction,
 * - version-incrementing CAS commit,
 * - businessKey idempotent replay from the marker row,
 * - insufficient-funds rejection without state mutation.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PrismaWalletDurableBalanceStore,
} from '../src/modules/wallet/wallet-durable-balance-store';

interface FakeWalletRow {
  userId: string;
  accountType: string;
  currency: string;
  availableBalance: number;
  balanceVersion: number;
}

function createFakePrisma() {
  const wallets = new Map<string, FakeWalletRow>();
  const mutations = new Map<string, any>();
  const advisoryLocks: string[] = [];

  const keyOf = (where: any) => {
    const k = where.userId_accountType_currency;
    return `${k.userId}::${k.accountType}::${k.currency}`;
  };

  const client = {
    $queryRawUnsafe: async (query: string, ...values: unknown[]) => {
      if (query.includes('pg_advisory_xact_lock')) {
        advisoryLocks.push(String(values[0]));
      }
      return [];
    },
    wallet: {
      findUnique: async ({ where }: any) => wallets.get(keyOf(where)) ?? null,
      findMany: async () => Array.from(wallets.values()),
      upsert: async ({ where, update, create }: any) => {
        const k = keyOf(where);
        const existing = wallets.get(k);
        const row = existing
          ? { ...existing, ...update }
          : { ...create };
        wallets.set(k, row);
        return row;
      },
    },
    walletBalanceMutation: {
      findUnique: async ({ where }: any) => mutations.get(where.businessKey) ?? null,
      create: async ({ data }: any) => {
        if (mutations.has(data.businessKey)) {
          const error: any = new Error('Unique constraint failed');
          error.code = 'P2002';
          throw error;
        }
        mutations.set(data.businessKey, { ...data });
        return data;
      },
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(client),
  };

  return { client, wallets, mutations, advisoryLocks };
}

const WALLET_KEY = 'user-1::customer::NGN';

test('fails closed when the client has no $transaction', async () => {
  const { client } = createFakePrisma();
  const store = new PrismaWalletDurableBalanceStore({ ...client, $transaction: undefined } as any);

  await assert.rejects(
    () =>
      store.applyMutation({
        walletKey: WALLET_KEY,
        accountId: 'user-1',
        accountType: 'customer',
        currency: 'NGN',
        direction: 'credit',
        amount: 100,
        businessKey: 'bk-1',
      }),
    /transactional client/i,
  );
});

test('credit commits under the advisory lock with an incremented version', async () => {
  const { client, wallets, mutations, advisoryLocks } = createFakePrisma();
  const store = new PrismaWalletDurableBalanceStore(client as any);

  const result = await store.applyMutation({
    walletKey: WALLET_KEY,
    accountId: 'user-1',
    accountType: 'customer',
    currency: 'NGN',
    direction: 'credit',
    amount: 5000,
    businessKey: 'bk-credit-1',
  });

  assert.equal(result.applied, true);
  assert.equal(result.replayed, false);
  assert.equal(result.balanceAfter, 5000);
  assert.equal(result.version, 1);
  assert.deepEqual(advisoryLocks, [WALLET_KEY], 'advisory lock must be taken on the wallet key');
  assert.equal(wallets.get(WALLET_KEY)?.balanceVersion, 1);
  assert.equal(mutations.get('bk-credit-1')?.balanceAfter, 5000);

  const second = await store.applyMutation({
    walletKey: WALLET_KEY,
    accountId: 'user-1',
    accountType: 'customer',
    currency: 'NGN',
    direction: 'debit',
    amount: 2000,
    businessKey: 'bk-debit-1',
  });
  assert.equal(second.balanceAfter, 3000);
  assert.equal(second.version, 2, 'version is a monotonically increasing CAS token');
});

test('businessKey replay returns the original result without re-applying', async () => {
  const { client, wallets } = createFakePrisma();
  const store = new PrismaWalletDurableBalanceStore(client as any);

  const input = {
    walletKey: WALLET_KEY,
    accountId: 'user-1',
    accountType: 'customer',
    currency: 'NGN',
    direction: 'credit' as const,
    amount: 7000,
    businessKey: 'bk-replay',
  };
  const first = await store.applyMutation(input);
  const replay = await store.applyMutation(input);

  assert.equal(first.replayed, false);
  assert.equal(replay.replayed, true);
  assert.equal(replay.balanceAfter, first.balanceAfter);
  assert.equal(replay.version, first.version);
  assert.equal(wallets.get(WALLET_KEY)?.availableBalance, 7000, 'replay must not double-credit');
});

test('insufficient funds is rejected without mutating balance, version, or markers', async () => {
  const { client, wallets, mutations } = createFakePrisma();
  const store = new PrismaWalletDurableBalanceStore(client as any);

  await store.applyMutation({
    walletKey: WALLET_KEY,
    accountId: 'user-1',
    accountType: 'customer',
    currency: 'NGN',
    direction: 'credit',
    amount: 1000,
    businessKey: 'bk-seed',
  });

  const rejected = await store.applyMutation({
    walletKey: WALLET_KEY,
    accountId: 'user-1',
    accountType: 'customer',
    currency: 'NGN',
    direction: 'debit',
    amount: 5000,
    businessKey: 'bk-overdraw',
  });

  assert.equal(rejected.applied, false);
  assert.equal(rejected.reason, 'insufficient_funds');
  assert.equal(rejected.balanceAfter, 1000);
  assert.equal(wallets.get(WALLET_KEY)?.balanceVersion, 1, 'rejection must not bump the version');
  assert.equal(mutations.has('bk-overdraw'), false, 'rejection must not be cached, so a retry after top-up can succeed');

  // Top-up then retry the SAME businessKey: now it succeeds.
  await store.applyMutation({
    walletKey: WALLET_KEY,
    accountId: 'user-1',
    accountType: 'customer',
    currency: 'NGN',
    direction: 'credit',
    amount: 9000,
    businessKey: 'bk-topup',
  });
  const retried = await store.applyMutation({
    walletKey: WALLET_KEY,
    accountId: 'user-1',
    accountType: 'customer',
    currency: 'NGN',
    direction: 'debit',
    amount: 5000,
    businessKey: 'bk-overdraw',
  });
  assert.equal(retried.applied, true);
  assert.equal(retried.balanceAfter, 5000);
});

test('readBalance and snapshot expose the durable version token', async () => {
  const { client } = createFakePrisma();
  const store = new PrismaWalletDurableBalanceStore(client as any);

  await store.applyMutation({
    walletKey: WALLET_KEY,
    accountId: 'user-1',
    accountType: 'customer',
    currency: 'NGN',
    direction: 'credit',
    amount: 1234.56,
    businessKey: 'bk-read',
  });

  const read = await store.readBalance(WALLET_KEY);
  assert.deepEqual(read, { balance: 1234.56, version: 1 });

  const snapshot = await store.snapshot();
  assert.equal(snapshot.length, 1);
  assert.equal(snapshot[0].walletKey, WALLET_KEY);
  assert.equal(snapshot[0].balance, 1234.56);
  assert.equal(snapshot[0].version, 1);
});
