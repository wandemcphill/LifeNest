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

function createAuditStub() {
  const events: any[] = [];
  return {
    events,
    log(event: any) {
      const auditEvent = {
        id: `audit-${events.length + 1}`,
        createdAt: new Date().toISOString(),
        ...event,
      };
      events.push(auditEvent);
      return auditEvent;
    },
  };
}

function createWalletPrismaStub(userIds: string[] = []) {
  const users = new Map(userIds.map((id) => [id, { id }]));
  const wallets = new Map<string, any>();
  const ledgerEntries = new Map<string, any>();
  const payouts = new Map<string, any>();

  const walletKey = (input: { userId: string; accountType: string; currency: string }) =>
    `${input.userId}:${input.accountType}:${input.currency}`;

  const walletWithDefaults = (data: any) => ({
    id: data.id || `wallet-${wallets.size + 1}`,
    userId: data.userId,
    accountType: data.accountType || 'customer',
    currency: data.currency || 'NGN',
    availableBalance: data.availableBalance ?? 0,
    pendingBalance: data.pendingBalance ?? 0,
    heldBalance: data.heldBalance ?? 0,
    lastEntryHash: data.lastEntryHash,
    createdAt: data.createdAt || new Date(),
    updatedAt: data.updatedAt || new Date(),
  });

  const includeWallet = (row: any) => ({
    ...row,
    wallet: row.walletId ? wallets.get(row.walletId) : undefined,
  });

  return {
    users,
    wallets,
    ledgerEntries,
    payouts,
    user: {
      async findUnique(args: any) {
        return users.get(args.where.id) || null;
      },
      async upsert(args: any) {
        const existing = users.get(args.where.id);
        const user = existing || { id: args.create.id };
        users.set(user.id, user);
        return args.select?.id ? { id: user.id } : user;
      },
    },
    wallet: {
      async upsert(args: any) {
        const key = walletKey(args.where.userId_accountType_currency);
        const existing = wallets.get(key);
        const row = walletWithDefaults({
          ...(existing || {}),
          ...(existing ? args.update : args.create),
          updatedAt: new Date(),
        });
        wallets.set(key, row);
        return row;
      },
      async findUnique(args: any) {
        const key = walletKey(args.where.userId_accountType_currency);
        const row = wallets.get(key);
        return row && args.select?.id ? { id: row.id } : row || null;
      },
      async findMany() {
        return Array.from(wallets.values()).sort(
          (left, right) => Number(left.createdAt) - Number(right.createdAt),
        );
      },
    },
    ledgerEntry: {
      async upsert(args: any) {
        const key = args.where.businessKey || args.where.idempotencyKey;
        const existing = ledgerEntries.get(key);
        const row = {
          ...(existing || {}),
          ...(existing ? args.update : args.create),
          id: existing?.id || `ledger-row-${ledgerEntries.size + 1}`,
          businessKey: key,
          createdAt: existing?.createdAt || new Date(),
        };
        ledgerEntries.set(key, row);
        return row;
      },
      async findMany() {
        return Array.from(ledgerEntries.values())
          .map(includeWallet)
          .sort((left, right) => Number(left.createdAt) - Number(right.createdAt));
      },
    },
    payout: {
      async upsert(args: any) {
        const reference = args.where.reference;
        const existing = payouts.get(reference);
        const row = {
          ...(existing || {}),
          ...(existing ? args.update : args.create),
          id: existing?.id || `payout-row-${payouts.size + 1}`,
          reference,
          createdAt: existing?.createdAt || new Date(),
          updatedAt: new Date(),
        };
        payouts.set(reference, row);
        return row;
      },
      async findMany() {
        return Array.from(payouts.values())
          .map(includeWallet)
          .sort((left, right) => Number(left.createdAt) - Number(right.createdAt));
      },
    },
  };
}

test('wallet ledger, balances, settlements, and payouts hydrate from durable Prisma rows', async () => {
  const prisma = createWalletPrismaStub(['creator-hydrate']);
  const audit = createAuditStub();
  const first = new WalletService(prisma as any, audit as any);

  await first.settlePayment({
    amount: 10000,
    recipientId: 'creator-hydrate',
    recipientType: 'creator',
    reference: 'payment-hydrate',
    actorId: 'admin-finance',
    metadata: { paymentReference: 'payment-hydrate' },
  });
  const requested = await first.requestPayout({
    accountId: 'creator-hydrate',
    accountType: 'creator',
    amount: 2000,
    reference: 'payout-hydrate',
    actorId: 'creator-hydrate',
  });
  assert.equal('success' in requested, false);
  await first.transitionPayout({
    reference: 'payout-hydrate',
    status: 'processing',
    actorId: 'admin-finance',
  });
  await first.transitionPayout({
    reference: 'payout-hydrate',
    status: 'failed',
    failureReason: 'provider_timeout',
    actorId: 'admin-finance',
  });

  const restarted = new WalletService(prisma as any, audit as any);
  const hydration = await restarted.hydrateDurableState();

  assert.equal(hydration.hydrated, true);
  assert.equal(hydration.ledgerEntryCount, 4);
  assert.equal(restarted.getLedger().length, 4);
  assert.equal(restarted.getWallet('creator-hydrate', 'creator').availableBalance, 6000);

  const payout = restarted.getPayout('payout-hydrate');
  assert.ok(payout);
  assert.equal(payout.status, 'failed');
  assert.equal(payout.reversalEntry?.reference, 'payout-hydrate:reversal');

  const reconciliation = await restarted.reconcileLedgerBalances(undefined, 'admin-finance');
  assert.equal(reconciliation.valid, true);
  assert.equal(reconciliation.mismatchedAccountCount, 0);

  await restarted.settlePayment({
    amount: 10000,
    recipientId: 'creator-hydrate',
    recipientType: 'creator',
    reference: 'payment-hydrate',
    actorId: 'admin-finance',
    metadata: { paymentReference: 'payment-hydrate' },
  });
  await restarted.requestPayout({
    accountId: 'creator-hydrate',
    accountType: 'creator',
    amount: 2000,
    reference: 'payout-hydrate',
    actorId: 'creator-hydrate',
  });

  assert.equal(restarted.getLedger().length, 4);
  assert.equal(prisma.ledgerEntries.size, 4);
  assert.ok(audit.events.some((event) => event.action === 'wallet.hydration.completed'));
  assert.ok(audit.events.some((event) => event.action === 'wallet.payout.transitioned'));
});

test('wallet ledger business keys prevent duplicate durable settlement rows after state loss', async () => {
  const prisma = createWalletPrismaStub(['recipient-duplicate']);
  const first = new WalletService(prisma as any, createAuditStub() as any);

  await first.settlePayment({
    amount: 12000,
    recipientId: 'recipient-duplicate',
    recipientType: 'professional',
    reference: 'payment-duplicate',
  });
  assert.equal(prisma.ledgerEntries.size, 2);

  const stateLost = new WalletService(prisma as any, createAuditStub() as any);
  await stateLost.settlePayment({
    amount: 12000,
    recipientId: 'recipient-duplicate',
    recipientType: 'professional',
    reference: 'payment-duplicate',
  });

  assert.equal(prisma.ledgerEntries.size, 2);
});

test('wallet reconciliation reports durable wallet balance drift from ledger replay', async () => {
  const prisma = createWalletPrismaStub(['recipient-drift']);
  const wallet = new WalletService(prisma as any, createAuditStub() as any);

  await wallet.settlePayment({
    amount: 10000,
    recipientId: 'recipient-drift',
    recipientType: 'professional',
    reference: 'payment-drift',
  });

  const recipientWallet = Array.from(prisma.wallets.values()).find(
    (row) => row.userId === 'recipient-drift',
  );
  assert.ok(recipientWallet);
  recipientWallet.availableBalance = 1;

  const report = await wallet.reconcileLedgerBalances('recipient-drift', 'admin-finance');

  assert.equal(report.valid, false);
  assert.equal(report.durableBalanceMismatchCount, 1);
  assert.match(report.durableBalanceMismatches[0], /stored balance 1 does not match replayed 6000/);
});
