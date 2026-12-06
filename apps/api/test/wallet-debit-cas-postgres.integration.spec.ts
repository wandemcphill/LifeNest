import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import Module = require('node:module');
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';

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

const enabled = process.env.LIFENEST_POSTGRES_INTEGRATION === '1';
const databaseUrl = process.env.DATABASE_URL || '';
const expectedDatabase = process.env.LIFENEST_TEST_DATABASE_NAME || '';

function assertDisposableDatabase() {
  assert.equal(enabled, true);
  assert.ok(expectedDatabase);
  const parsed = new URL(databaseUrl);
  const actualDatabase = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  assert.equal(actualDatabase, expectedDatabase);
  assert.match(actualDatabase, /test|integration|ci/i);
}

async function ensureUser(prisma: PrismaClient, userId: string) {
  await prisma.user.upsert({
    where: { id: userId },
    update: {},
    create: {
      id: userId,
      email: `${userId}@example.test`,
      fullName: `Wallet Test ${userId}`,
      displayName: 'Wallet Test',
      passwordHash: 'test-account',
      role: 'user' as any,
      isVerified: true,
      onboardingCompleted: true,
    },
  });
}

test('PostgreSQL: concurrent distinct refunds cannot overspend wallet', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  const prismaA = new PrismaClient();
  const prismaB = new PrismaClient();
  const suffix = randomUUID().slice(0, 8);
  const userId = `wallet-user-${suffix}`;

  try {
    await prismaA.$connect();
    await prismaB.$connect();
    await ensureUser(prismaA, userId);

    const walletA = new WalletService(prismaA as any);
    const walletB = new WalletService(prismaB as any);

    await walletA.recordCredit({
      accountId: userId,
      accountType: 'customer',
      amount: 10000,
      currency: 'NGN',
      reference: `LN-CREDIT-${suffix}`,
      reason: 'manual_credit',
    });

    const results = await Promise.allSettled([
      walletA.reverseCredit({
        accountId: userId,
        accountType: 'customer',
        amount: 7000,
        currency: 'NGN',
        reference: `payment:p1:refund:r1-${suffix}:wallet_topup_reversal`,
        reason: 'refund',
      }),
      walletB.reverseCredit({
        accountId: userId,
        accountType: 'customer',
        amount: 7000,
        currency: 'NGN',
        reference: `payment:p2:refund:r2-${suffix}:wallet_topup_reversal`,
        reason: 'refund',
      }),
    ]);

    const walletRow = await prismaA.wallet.findUnique({
      where: {
        userId_accountType_currency: {
          userId,
          accountType: 'customer',
          currency: 'NGN',
        },
      },
    });
    assert.ok(walletRow);
    const balance = Number(walletRow.availableBalance);
    assert.ok(balance >= -0.0001, `balance must not go negative, got ${balance}`);
    assert.ok(balance <= 10000);

    const fulfilled = results.filter((item) => item.status === 'fulfilled') as PromiseFulfilledResult<any>[];
    const reversedTotal = fulfilled.reduce((sum, item) => sum + item.value.reversedAmount, 0);
    assert.ok(reversedTotal <= 10000 + 0.0001);
    assert.ok(
      balance + reversedTotal <= 10000 + 0.0001 && balance + reversedTotal >= 10000 - 0.0001,
      `balance ${balance} + reversed ${reversedTotal} should equal original 10000`,
    );

    const ledgerCount = await prismaA.ledgerEntry.count({
      where: { walletId: walletRow.id, direction: 'debit' },
    });
    assert.ok(ledgerCount >= 1);
    assert.ok(ledgerCount <= 2);
  } finally {
    const wallet = await prismaA.wallet.findFirst({ where: { userId } }).catch(() => null);
    if (wallet) {
      await prismaA.ledgerEntry.deleteMany({ where: { walletId: wallet.id } }).catch(() => undefined);
      await prismaA.walletReversalIntent.deleteMany({ where: { accountId: userId } }).catch(() => undefined);
      await prismaA.wallet.delete({ where: { id: wallet.id } }).catch(() => undefined);
    }
    await prismaA.user.delete({ where: { id: userId } }).catch(() => undefined);
    await prismaA.$disconnect();
    await prismaB.$disconnect();
  }
});

test('PostgreSQL: same refund concurrent reverse is idempotent', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  const prismaA = new PrismaClient();
  const prismaB = new PrismaClient();
  const suffix = randomUUID().slice(0, 8);
  const userId = `wallet-same-${suffix}`;
  const reversalRef = `payment:p:refund:same-${suffix}:wallet_topup_reversal`;

  try {
    await prismaA.$connect();
    await prismaB.$connect();
    await ensureUser(prismaA, userId);

    const walletA = new WalletService(prismaA as any);
    await walletA.recordCredit({
      accountId: userId,
      accountType: 'customer',
      amount: 8000,
      currency: 'NGN',
      reference: `LN-SAME-CREDIT-${suffix}`,
      reason: 'manual_credit',
    });

    // Confirm credit is durable before racing reverseCredit across instances.
    const seeded = await prismaA.wallet.findUnique({
      where: {
        userId_accountType_currency: {
          userId,
          accountType: 'customer',
          currency: 'NGN',
        },
      },
    });
    assert.equal(Number(seeded?.availableBalance), 8000);

    const walletB = new WalletService(prismaB as any);
    const settled = await Promise.allSettled([
      walletA.reverseCredit({
        accountId: userId,
        accountType: 'customer',
        amount: 3000,
        currency: 'NGN',
        reference: reversalRef,
        reason: 'refund',
      }),
      walletB.reverseCredit({
        accountId: userId,
        accountType: 'customer',
        amount: 3000,
        currency: 'NGN',
        reference: reversalRef,
        reason: 'refund',
      }),
    ]);

    const fulfilled = settled.filter((item) => item.status === 'fulfilled') as PromiseFulfilledResult<any>[];
    assert.ok(fulfilled.length >= 1, 'at least one reverseCredit must succeed');
    assert.ok(
      fulfilled.some((item) => item.value.reversedAmount === 3000),
      'at least one response must report the durable reversed amount',
    );

    const walletRow = await prismaA.wallet.findUnique({
      where: {
        userId_accountType_currency: {
          userId,
          accountType: 'customer',
          currency: 'NGN',
        },
      },
    });
    assert.equal(Number(walletRow?.availableBalance), 5000, 'DB balance is authoritative');

    const debits = await prismaA.ledgerEntry.count({
      where: { walletId: walletRow!.id, direction: 'debit' },
    });
    assert.equal(debits, 1, 'same refund must debit once');

    const intents = await prismaA.walletReversalIntent.count({
      where: { reference: reversalRef },
    });
    assert.equal(intents, 1, 'same refund must create one reversal intent');

    // Restart replay must not debit again.
    const prismaC = new PrismaClient();
    try {
      await prismaC.$connect();
      const restarted = new WalletService(prismaC as any);
      const replay = await restarted.reverseCredit({
        accountId: userId,
        accountType: 'customer',
        amount: 3000,
        currency: 'NGN',
        reference: reversalRef,
        reason: 'refund',
      });
      assert.equal(replay.reversedAmount, 3000);
      assert.equal(
        Number(
          (
            await prismaA.wallet.findUnique({
              where: {
                userId_accountType_currency: {
                  userId,
                  accountType: 'customer',
                  currency: 'NGN',
                },
              },
            })
          )?.availableBalance,
        ),
        5000,
      );
    } finally {
      await prismaC.$disconnect();
    }
  } finally {
    const wallet = await prismaA.wallet.findFirst({ where: { userId } }).catch(() => null);
    if (wallet) {
      await prismaA.ledgerEntry.deleteMany({ where: { walletId: wallet.id } }).catch(() => undefined);
      await prismaA.walletReversalIntent.deleteMany({ where: { accountId: userId } }).catch(() => undefined);
      await prismaA.wallet.delete({ where: { id: wallet.id } }).catch(() => undefined);
    }
    await prismaA.user.delete({ where: { id: userId } }).catch(() => undefined);
    await prismaA.$disconnect();
    await prismaB.$disconnect();
  }
});
