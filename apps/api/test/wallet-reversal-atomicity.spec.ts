import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const nestCommonStub = {
  Global: () => () => undefined,
  Inject: () => () => undefined,
  Injectable: () => () => undefined,
  Module: () => () => undefined,
  Optional: () => () => undefined,
  ServiceUnavailableException: class ServiceUnavailableException extends Error {},
};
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
    return nestCommonStub;
  }
  if (request.includes('operational-outbox.service')) {
    return { OperationalOutboxService: class OperationalOutboxService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import(
  '../src/modules/wallet/wallet.service'
);

test('replaying an older ledger entry does not regress current wallet balance', async () => {
  const wallet = new WalletService();
  await wallet.recordCredit({
    accountId: 'cust-replay',
    accountType: 'customer',
    amount: 1000,
    currency: 'NGN',
    reference: 'LN-OLD',
    reason: 'manual_credit',
  });
  const older = wallet.getLedger('cust-replay')[0];
  await wallet.recordCredit({
    accountId: 'cust-replay',
    accountType: 'customer',
    amount: 5000,
    currency: 'NGN',
    reference: 'LN-NEW',
    reason: 'manual_credit',
  });
  assert.equal(wallet.getWallet('cust-replay', 'customer').availableBalance, 6000);

  // Simulate cross-instance replay of the older entry.
  (wallet as any).rememberLedgerEntry({
    ...older,
    id: 'ledger-old-replay',
  });
  assert.equal(
    wallet.getWallet('cust-replay', 'customer').availableBalance,
    6000,
    'historical balanceAfter must not overwrite newer balance',
  );
});

test('partial reversal shortfall remains idempotent for the same operation key', async () => {
  const intents = new Map<string, any>();
  const prismaStub = {
    walletReversalIntent: {
      findUnique: async ({ where }: any) => intents.get(where.businessKey) || null,
      upsert: async ({ where, create, update }: any) => {
        const existing = intents.get(where.businessKey);
        const next = existing ? { ...existing, ...update } : create;
        intents.set(where.businessKey, next);
        return next;
      },
    },
  };
  const wallet = new WalletService(prismaStub as any);
  await wallet.recordCredit({
    accountId: 'cust-short',
    accountType: 'customer',
    amount: 1000,
    currency: 'NGN',
    reference: 'LN-SHORT-SEED',
    reason: 'manual_credit',
  });
  const first = await wallet.reverseCredit({
    accountId: 'cust-short',
    accountType: 'customer',
    amount: 2500,
    currency: 'NGN',
    reference: 'payment:pay:refund:ref1:wallet_topup_reversal',
    reason: 'refund',
    originalReference: 'pay',
  });
  assert.equal(first.reversedAmount, 1000);
  assert.equal(first.shortfallAmount, 1500);
  assert.equal(intents.size, 1);

  const restarted = new WalletService(prismaStub as any);
  const second = await restarted.reverseCredit({
    accountId: 'cust-short',
    accountType: 'customer',
    amount: 2500,
    currency: 'NGN',
    reference: 'payment:pay:refund:ref1:wallet_topup_reversal',
    reason: 'refund',
    originalReference: 'pay',
  });
  assert.equal(second.reversedAmount, 1000);
  assert.equal(second.shortfallAmount, 1500);
  assert.equal(intents.size, 1, 'retry must not create another intent/debit');
});

test('same-refund concurrent reverseCredit is idempotent in-process', async () => {
  const wallet = new WalletService();
  await wallet.recordCredit({
    accountId: 'cust-conc',
    accountType: 'customer',
    amount: 5000,
    currency: 'NGN',
    reference: 'LN-CONC-SEED',
    reason: 'manual_credit',
  });
  const results = await Promise.all([
    wallet.reverseCredit({
      accountId: 'cust-conc',
      accountType: 'customer',
      amount: 2000,
      currency: 'NGN',
      reference: 'payment:pay:refund:same:wallet_topup_reversal',
      reason: 'refund',
    }),
    wallet.reverseCredit({
      accountId: 'cust-conc',
      accountType: 'customer',
      amount: 2000,
      currency: 'NGN',
      reference: 'payment:pay:refund:same:wallet_topup_reversal',
      reason: 'refund',
    }),
  ]);
  assert.equal(results[0].reversedAmount, 2000);
  assert.equal(results[1].reversedAmount, 2000);
  assert.equal(wallet.getWallet('cust-conc', 'customer').availableBalance, 3000);
  assert.equal(
    wallet.getLedger('cust-conc').filter((entry) => entry.direction === 'debit').length,
    1,
  );
});
