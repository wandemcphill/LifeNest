/**
 * P0-3 — A failed/cancelled payout refund MUST flow through the durable balance
 * authority (same path as the original debit), not a detached in-memory append.
 *
 * Before the fix the reversal credited only the in-process projection, so the
 * durable store (the real authority, and what a second pod reads) stayed debited —
 * money silently stuck. These assert the durable store balance itself is restored,
 * and that duplicate failure transitions never double-credit.
 */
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
  return { events: [] as any[], log(e: any) { this.events.push(e); return e; } };
}

function makeWallet(store: InstanceType<typeof InMemoryWalletDurableBalanceStore>) {
  return new WalletService(undefined, createAuditStub() as any, undefined, undefined, undefined, store as any);
}

const key = (accountId: string, accountType: string, currency = 'NGN') =>
  `${accountId}::${accountType}::${currency}`;

test('failed payout reverses the debit against the DURABLE store, not just memory', async () => {
  const store = new InMemoryWalletDurableBalanceStore();
  const wallet = makeWallet(store);

  await wallet.recordCredit({ accountId: 'creator-1', accountType: 'creator', amount: 5000, reference: 'earn-1' });
  const payout = await wallet.requestPayout({
    accountId: 'creator-1',
    accountType: 'creator',
    amount: 5000,
    reference: 'payout-1',
  });
  assert.ok(!('success' in payout), 'payout should be reserved');

  // Debit reserved: durable balance drained.
  assert.equal((await store.readBalance(key('creator-1', 'creator')))?.balance, 0);

  await wallet.transitionPayout({ payoutId: (payout as any).id, status: 'processing' });
  await wallet.transitionPayout({ payoutId: (payout as any).id, status: 'failed', failureReason: 'provider_rejected' });

  // The reversal MUST have credited the durable authority back to 5000.
  const durable = await store.readBalance(key('creator-1', 'creator'));
  assert.equal(durable?.balance, 5000, 'failed payout must refund the durable balance');
  assert.equal(durable?.version, 3, 'credit + debit + reversal = three committed durable mutations');
});

test('duplicate failed transition does not double-credit the refund', async () => {
  const store = new InMemoryWalletDurableBalanceStore();
  const wallet = makeWallet(store);

  await wallet.recordCredit({ accountId: 'creator-2', accountType: 'creator', amount: 8000, reference: 'earn-2' });
  const payout = await wallet.requestPayout({
    accountId: 'creator-2',
    accountType: 'creator',
    amount: 8000,
    reference: 'payout-2',
  });
  const payoutId = (payout as any).id;

  await wallet.transitionPayout({ payoutId, status: 'processing' });
  await wallet.transitionPayout({ payoutId, status: 'failed', failureReason: 'provider_rejected' });
  // A duplicate provider failure webhook re-driving the same terminal transition.
  await wallet.transitionPayout({ payoutId, status: 'failed', failureReason: 'provider_rejected' });

  const durable = await store.readBalance(key('creator-2', 'creator'));
  assert.equal(durable?.balance, 8000, 'refund applied exactly once');
  assert.equal(durable?.version, 3, 'no fourth mutation from the duplicate failure');
});

test('reversal businessKey is deterministic — replaying it through the store is idempotent', async () => {
  const store = new InMemoryWalletDurableBalanceStore();
  const wallet = makeWallet(store);

  await wallet.recordCredit({ accountId: 'creator-3', accountType: 'creator', amount: 4000, reference: 'earn-3' });
  const payout = await wallet.requestPayout({
    accountId: 'creator-3',
    accountType: 'creator',
    amount: 4000,
    reference: 'payout-3',
  });
  const payoutId = (payout as any).id;
  await wallet.transitionPayout({ payoutId, status: 'processing' });
  await wallet.transitionPayout({ payoutId, status: 'failed', failureReason: 'provider_rejected' });

  // Independently replay the SAME deterministic reversal businessKey at the store:
  // it must be recognised as already-applied (no extra credit).
  const replay = await store.applyMutation({
    walletKey: key('creator-3', 'creator'),
    accountId: 'creator-3',
    accountType: 'creator',
    currency: 'NGN',
    direction: 'credit',
    amount: 4000,
    businessKey: 'creator-3|creator|credit|NGN|refund|payout-3:reversal',
  });

  assert.equal(replay.replayed, true, 'the reversal businessKey was already applied by the failed transition');
  assert.equal((await store.readBalance(key('creator-3', 'creator')))?.balance, 4000);
});
