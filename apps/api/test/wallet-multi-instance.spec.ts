import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,
  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  Injectable: () => () => undefined,
  Optional: () => () => undefined,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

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

const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import(
  '../src/modules/wallet/wallet.service'
);
const { InMemoryWalletDurableBalanceStore } = require('../src/modules/wallet/wallet-durable-balance-store') as typeof import(
  '../src/modules/wallet/wallet-durable-balance-store'
);

function createAuditStub() {
  const events: any[] = [];
  return {
    events,
    log(event: any) {
      events.push(event);
      return event;
    },
  };
}

/**
 * Build two WalletService instances that share ONE durable balance store.
 * This models two API pods sharing one database: prisma is omitted so the
 * durable store is the sole balance authority for the test.
 */
function twoInstancesSharingOneDatabase() {
  const store = new InMemoryWalletDurableBalanceStore();
  const makeInstance = () =>
    new WalletService(
      undefined,
      createAuditStub() as any,
      undefined,
      undefined,
      undefined,
      store as any,
    );
  return { store, api1: makeInstance(), api2: makeInstance() };
}

function key(accountId: string, accountType: string, currency = 'NGN') {
  return `${accountId}::${accountType}::${currency}`;
}

test('two simultaneous credits from different instances both apply with no lost update', async () => {
  const { store, api1, api2 } = twoInstancesSharingOneDatabase();

  // Fire both concurrently; the store serializes the per-wallet critical section.
  const [a, b] = await Promise.all([
    api1.recordCredit({ accountId: 'wallet-credit', accountType: 'customer', amount: 6000, reference: 'credit-a' }),
    api2.recordCredit({ accountId: 'wallet-credit', accountType: 'customer', amount: 4000, reference: 'credit-b' }),
  ]);

  assert.ok(a.id && b.id);
  const durable = await store.readBalance(key('wallet-credit', 'customer'));
  assert.equal(durable?.balance, 10000, 'both credits must land; no lost update');
  assert.equal(durable?.version, 2, 'two distinct committed mutations');
});

test('two simultaneous debits race — exactly one succeeds, no negative balance, no double-spend', async () => {
  const { store, api1, api2 } = twoInstancesSharingOneDatabase();

  // Fund exactly enough for ONE of the two debits.
  await api1.recordCredit({ accountId: 'wallet-debit', accountType: 'customer', amount: 5000, reference: 'fund-debit' });

  const results = await Promise.allSettled([
    api1.recordDebit({ accountId: 'wallet-debit', accountType: 'customer', amount: 5000, reference: 'debit-a' }),
    api2.recordDebit({ accountId: 'wallet-debit', accountType: 'customer', amount: 5000, reference: 'debit-b' }),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1, 'exactly one debit may succeed');
  assert.equal(rejected.length, 1, 'the losing debit must be refused');
  assert.match((rejected[0] as PromiseRejectedResult).reason.message, /negative available balance/i);

  const durable = await store.readBalance(key('wallet-debit', 'customer'));
  assert.equal(durable?.balance, 0, 'balance is exactly drained once — no double-spend, no negative');
});

test('two simultaneous payouts race — exactly one is funded, the other is rejected insufficient_funds', async () => {
  const { store, api1, api2 } = twoInstancesSharingOneDatabase();

  await api1.recordCredit({ accountId: 'wallet-payout', accountType: 'creator', amount: 5000, reference: 'fund-payout' });

  const [p1, p2] = await Promise.all([
    api1.requestPayout({ accountId: 'wallet-payout', accountType: 'creator', amount: 5000, reference: 'payout-a' }),
    api2.requestPayout({ accountId: 'wallet-payout', accountType: 'creator', amount: 5000, reference: 'payout-b' }),
  ]);

  const outcomes = [p1, p2];
  const funded = outcomes.filter((o: any) => !('success' in o));
  const rejected = outcomes.filter((o: any) => 'success' in o && o.success === false);
  assert.equal(funded.length, 1, 'exactly one payout may be funded');
  assert.equal(rejected.length, 1, 'the losing payout must be rejected');
  assert.equal((rejected[0] as any).reason, 'insufficient_funds');

  const durable = await store.readBalance(key('wallet-payout', 'creator'));
  assert.equal(durable?.balance, 0, 'only one payout drew the balance — no payout race');
});

test('replay after restart — duplicate businessKey does not double-apply across a fresh instance', async () => {
  const { store, api1 } = twoInstancesSharingOneDatabase();

  await api1.recordCredit({ accountId: 'wallet-replay', accountType: 'customer', amount: 7000, reference: 'replay-credit' });
  const afterFirst = await store.readBalance(key('wallet-replay', 'customer'));
  assert.equal(afterFirst?.balance, 7000);

  // Simulate a restart / second pod that never saw the in-memory entry: it must
  // replay idempotently against the durable store, NOT double-credit.
  const api3 = new WalletService(undefined, createAuditStub() as any, undefined, undefined, undefined, store as any);
  const replayed = await api3.recordCredit({
    accountId: 'wallet-replay',
    accountType: 'customer',
    amount: 7000,
    reference: 'replay-credit',
  });

  assert.ok(replayed.id);
  const afterReplay = await store.readBalance(key('wallet-replay', 'customer'));
  assert.equal(afterReplay?.balance, 7000, 'idempotent replay must not double-apply');
  assert.equal(afterReplay?.version, 1, 'no second committed mutation for the same businessKey');
});

test('durable store remains the financial authority — ledger integrity holds across partial per-instance ledgers', async () => {
  const { api1, api2 } = twoInstancesSharingOneDatabase();

  await api1.recordCredit({ accountId: 'wallet-auth', accountType: 'customer', amount: 3000, reference: 'auth-a' });
  await api2.recordCredit({ accountId: 'wallet-auth', accountType: 'customer', amount: 2000, reference: 'auth-b' });

  // Each instance holds only its own entry, yet the hash-chain integrity check
  // must still pass (balance integrity is delegated to the durable authority).
  assert.equal(api1.verifyLedgerIntegrity().valid, true);
  assert.equal(api2.verifyLedgerIntegrity().valid, true);
  assert.equal(api1.getLedger().length, 1);
  assert.equal(api2.getLedger().length, 1);
});
