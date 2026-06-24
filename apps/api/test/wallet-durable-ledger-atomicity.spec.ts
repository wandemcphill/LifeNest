/**
 * P0-1 — Single wallet authority: the LedgerEntry is written INSIDE the balance
 * mutation transaction, so balance and ledger can never diverge.
 *
 * These exercise PrismaWalletDurableBalanceStore against a fake transactional client
 * that ACTUALLY rolls back (snapshots the tables on entry, restores them on throw),
 * proving:
 *   - the ledger row is inserted in the same transaction as the balance/version,
 *   - a ledger-insert failure rolls back the balance AND the idempotency marker,
 *   - a marker-insert failure rolls back the balance AND the ledger,
 *   - the Wallet row is the SOLE writer of availableBalance (no second write),
 *   - an idempotent replay does not insert a second ledger row.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PrismaWalletDurableBalanceStore,
  type WalletDurableLedgerRow,
} from '../src/modules/wallet/wallet-durable-balance-store';

interface FakeWalletRow {
  id: string;
  userId: string;
  accountType: string;
  currency: string;
  availableBalance: number;
  balanceVersion: number;
  lastEntryHash?: string;
}

function createFakePrisma(options: { failLedger?: boolean; failMarker?: boolean } = {}) {
  const wallets = new Map<string, FakeWalletRow>();
  const mutations = new Map<string, any>();
  const ledger = new Map<string, any>();
  let walletSeq = 0;

  const keyOf = (where: any) => {
    const k = where.userId_accountType_currency;
    return `${k.userId}::${k.accountType}::${k.currency}`;
  };

  const client = {
    $queryRawUnsafe: async () => [],
    wallet: {
      findUnique: async ({ where }: any) => wallets.get(keyOf(where)) ?? null,
      findMany: async () => Array.from(wallets.values()),
      upsert: async ({ where, update, create }: any) => {
        const k = keyOf(where);
        const existing = wallets.get(k);
        const row: FakeWalletRow = existing
          ? { ...existing, ...update }
          : { id: `wallet-${++walletSeq}`, ...create };
        wallets.set(k, row);
        return row;
      },
    },
    walletBalanceMutation: {
      findUnique: async ({ where }: any) => mutations.get(where.businessKey) ?? null,
      create: async ({ data }: any) => {
        if (options.failMarker) {
          throw new Error('simulated marker insert failure');
        }
        if (mutations.has(data.businessKey)) {
          const error: any = new Error('Unique constraint failed');
          error.code = 'P2002';
          throw error;
        }
        mutations.set(data.businessKey, { ...data });
        return data;
      },
    },
    ledgerEntry: {
      create: async ({ data }: any) => {
        if (options.failLedger) {
          throw new Error('simulated ledger insert failure');
        }
        if (ledger.has(data.businessKey)) {
          const error: any = new Error('Unique constraint failed');
          error.code = 'P2002';
          throw error;
        }
        ledger.set(data.businessKey, { ...data });
        return data;
      },
    },
    // A transaction that genuinely rolls back: snapshot the tables on entry,
    // restore them verbatim if the body throws.
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      const snapshot = {
        wallets: new Map(wallets),
        mutations: new Map(mutations),
        ledger: new Map(ledger),
      };
      try {
        return await fn(client);
      } catch (error) {
        wallets.clear();
        snapshot.wallets.forEach((v, k) => wallets.set(k, v));
        mutations.clear();
        snapshot.mutations.forEach((v, k) => mutations.set(k, v));
        ledger.clear();
        snapshot.ledger.forEach((v, k) => ledger.set(k, v));
        throw error;
      }
    },
  };

  return { client, wallets, mutations, ledger };
}

const WALLET_KEY = 'user-1::customer::NGN';

function ledgerRowFor(amount: number, balanceAfter: number, hash: string): WalletDurableLedgerRow {
  return {
    businessKey: `user-1|customer|credit|NGN|manual_credit|ref-${hash}`,
    reference: `ref-${hash}:entry-${hash}`,
    idempotencyKey: `entry-${hash}`,
    entryType: 'manual_credit',
    direction: 'credit',
    amount,
    currency: 'NGN',
    runningBalance: balanceAfter,
    metadata: { source: 'test' },
    previousHash: 'genesis',
    entryHash: hash,
    walletLastEntryHash: hash,
  };
}

test('ledger row is inserted inside the same transaction and advances lastEntryHash', async () => {
  const { client, wallets, ledger } = createFakePrisma();
  const store = new PrismaWalletDurableBalanceStore(client as any);

  let ctxSeen: { balanceAfter: number; version: number } | undefined;
  const result = await store.applyMutation({
    walletKey: WALLET_KEY,
    accountId: 'user-1',
    accountType: 'customer',
    currency: 'NGN',
    direction: 'credit',
    amount: 5000,
    businessKey: 'bk-1',
    buildLedgerRow: (ctx) => {
      ctxSeen = ctx;
      return ledgerRowFor(5000, ctx.balanceAfter, 'h1');
    },
  });

  assert.equal(result.applied, true);
  assert.deepEqual(ctxSeen, { balanceAfter: 5000, version: 1 });
  assert.equal(wallets.get(WALLET_KEY)?.availableBalance, 5000);
  assert.equal(wallets.get(WALLET_KEY)?.balanceVersion, 1);
  assert.equal(wallets.get(WALLET_KEY)?.lastEntryHash, 'h1', 'hash chain head advances with the entry');
  assert.equal(ledger.size, 1, 'exactly one ledger row written, atomically');
});

test('ledger insertion failure rolls back the balance AND the marker (fail closed)', async () => {
  const { client, wallets, mutations, ledger } = createFakePrisma({ failLedger: true });
  const store = new PrismaWalletDurableBalanceStore(client as any);

  await assert.rejects(
    () =>
      store.applyMutation({
        walletKey: WALLET_KEY,
        accountId: 'user-1',
        accountType: 'customer',
        currency: 'NGN',
        direction: 'credit',
        amount: 5000,
        businessKey: 'bk-1',
        buildLedgerRow: (ctx) => ledgerRowFor(5000, ctx.balanceAfter, 'h1'),
      }),
    /ledger insert failure/i,
  );

  assert.equal(wallets.get(WALLET_KEY), undefined, 'balance must NOT move when the ledger insert fails');
  assert.equal(mutations.size, 0, 'no idempotency marker may survive a rolled-back mutation');
  assert.equal(ledger.size, 0, 'no ledger row persisted');
});

test('marker insertion failure rolls back the balance AND the ledger (fail closed)', async () => {
  const { client, wallets, mutations, ledger } = createFakePrisma({ failMarker: true });
  const store = new PrismaWalletDurableBalanceStore(client as any);

  await assert.rejects(
    () =>
      store.applyMutation({
        walletKey: WALLET_KEY,
        accountId: 'user-1',
        accountType: 'customer',
        currency: 'NGN',
        direction: 'credit',
        amount: 5000,
        businessKey: 'bk-1',
        buildLedgerRow: (ctx) => ledgerRowFor(5000, ctx.balanceAfter, 'h1'),
      }),
    /marker insert failure/i,
  );

  assert.equal(wallets.get(WALLET_KEY), undefined, 'balance must NOT move when the marker insert fails');
  assert.equal(ledger.size, 0, 'the ledger row written earlier in the tx must roll back too');
  assert.equal(mutations.size, 0);
});

test('missing wallet owner (FK violation on the wallet write) fails the mutation closed (P1-3)', async () => {
  // The Wallet.userId -> User relation is onDelete: Restrict. A deleted/unknown
  // owner makes the wallet write throw; the whole mutation must roll back rather
  // than silently moving a balance without a ledger entry.
  const { client, wallets, mutations, ledger } = createFakePrisma();
  const original = client.wallet.upsert;
  client.wallet.upsert = async (args: any) => {
    throw Object.assign(new Error('Foreign key constraint failed on the field: `userId`'), { code: 'P2003' });
  };
  void original;
  const store = new PrismaWalletDurableBalanceStore(client as any);

  await assert.rejects(
    () =>
      store.applyMutation({
        walletKey: 'ghost::customer::NGN',
        accountId: 'ghost',
        accountType: 'customer',
        currency: 'NGN',
        direction: 'credit',
        amount: 5000,
        businessKey: 'bk-ghost',
        buildLedgerRow: (ctx) => ledgerRowFor(5000, ctx.balanceAfter, 'h1'),
      }),
    /foreign key/i,
  );

  assert.equal(wallets.size, 0, 'no wallet balance written for a missing owner');
  assert.equal(ledger.size, 0, 'no ledger row');
  assert.equal(mutations.size, 0, 'no idempotency marker');
});

test('idempotent replay does not insert a second ledger row or call buildLedgerRow', async () => {
  const { client, wallets, ledger } = createFakePrisma();
  const store = new PrismaWalletDurableBalanceStore(client as any);

  let builds = 0;
  const input = {
    walletKey: WALLET_KEY,
    accountId: 'user-1',
    accountType: 'customer',
    currency: 'NGN',
    direction: 'credit' as const,
    amount: 5000,
    businessKey: 'bk-replay',
    buildLedgerRow: (ctx: { balanceAfter: number; version: number }) => {
      builds += 1;
      return ledgerRowFor(5000, ctx.balanceAfter, 'h1');
    },
  };

  const first = await store.applyMutation(input);
  const replay = await store.applyMutation(input);

  assert.equal(first.replayed, false);
  assert.equal(replay.replayed, true);
  assert.equal(builds, 1, 'buildLedgerRow must run once; replays never re-insert');
  assert.equal(ledger.size, 1, 'no duplicate ledger row on replay');
  assert.equal(wallets.get(WALLET_KEY)?.availableBalance, 5000, 'replay must not double-credit');
  assert.equal(wallets.get(WALLET_KEY)?.balanceVersion, 1);
});
