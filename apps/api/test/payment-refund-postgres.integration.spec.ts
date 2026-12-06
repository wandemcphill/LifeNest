import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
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
  if (request === '../realtime' || request.endsWith('/realtime')) {
    return { RealtimeEventService: class RealtimeEventService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);

const enabled = process.env.LIFENEST_POSTGRES_INTEGRATION === '1';
const databaseUrl = process.env.DATABASE_URL || '';
const expectedDatabase = process.env.LIFENEST_TEST_DATABASE_NAME || '';

function assertDisposableDatabase() {
  assert.equal(enabled, true, 'Set LIFENEST_POSTGRES_INTEGRATION=1 to run this destructive integration suite.');
  assert.ok(expectedDatabase, 'LIFENEST_TEST_DATABASE_NAME must explicitly identify the disposable database.');
  const parsed = new URL(databaseUrl);
  const actualDatabase = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  assert.equal(actualDatabase, expectedDatabase, 'DATABASE_URL must point to the explicitly named test database.');
  assert.match(actualDatabase, /test|integration|ci/i, 'Refusing to run against a database not clearly named for tests.');
}

async function seedPaidPayment(
  prisma: PrismaClient,
  input: { readonly reference: string; readonly amount: number; readonly provider?: 'paystack' | 'korapay' },
) {
  const id = randomUUID();
  await prisma.paymentTransaction.create({
    data: {
      id,
      provider: input.provider || 'paystack',
      reference: input.reference,
      amount: input.amount,
      currency: 'NGN',
      purpose: 'order',
      status: 'completed',
      metadata: {
        split: {
          grossAmount: input.amount,
          platformAmount: input.amount * 0.4,
          recipientAmount: input.amount * 0.6,
          platformPercentage: 40,
          recipientPercentage: 60,
        },
      },
    },
  });
  return id;
}

test('PostgreSQL integration: refund reservation concurrency and recovery', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  const prisma = new PrismaClient();
  const suffix = randomUUID().slice(0, 8);
  const refs = {
    race: `LN-REFUND-RACE-${suffix}`,
    sameKey: `LN-REFUND-SAME-${suffix}`,
    conflict: `LN-REFUND-CONF-${suffix}`,
    failed: `LN-REFUND-FAIL-${suffix}`,
    restart: `LN-REFUND-RESTART-${suffix}`,
    timeout: `LN-REFUND-TIMEOUT-${suffix}`,
  };
  const refundIds: string[] = [];

  try {
    await prisma.$connect();
    await Promise.all([
      seedPaidPayment(prisma, { reference: refs.race, amount: 10000 }),
      seedPaidPayment(prisma, { reference: refs.sameKey, amount: 10000 }),
      seedPaidPayment(prisma, { reference: refs.conflict, amount: 10000 }),
      seedPaidPayment(prisma, { reference: refs.failed, amount: 10000 }),
      seedPaidPayment(prisma, { reference: refs.restart, amount: 5000 }),
      seedPaidPayment(prisma, { reference: refs.timeout, amount: 8000 }),
    ]);

    // Scenario A — competing partial refunds
    const serviceA = new PaymentService(undefined, prisma as any);
    const serviceB = new PaymentService(undefined, prisma as any);
    await serviceA.onModuleInit();
    await serviceB.onModuleInit();
    let providerCallsA = 0;
    (serviceA as any).paystackProvider.createRefund = async (input: any) => {
      providerCallsA += 1;
      await new Promise((resolve) => setTimeout(resolve, 25));
      return { status: true, data: { id: providerCallsA, status: 'pending', reference: input.reference } };
    };
    (serviceB as any).paystackProvider.createRefund = async (input: any) => {
      providerCallsA += 1;
      await new Promise((resolve) => setTimeout(resolve, 25));
      return { status: true, data: { id: providerCallsA, status: 'pending', reference: input.reference } };
    };

    const raced = await Promise.allSettled([
      serviceA.initiateRefund({
        paymentReference: refs.race,
        idempotencyKey: `race-a-${suffix}`,
        amount: 7000,
      }),
      serviceB.initiateRefund({
        paymentReference: refs.race,
        idempotencyKey: `race-b-${suffix}`,
        amount: 7000,
      }),
    ]);
    const fulfilled = raced.filter((item) => item.status === 'fulfilled') as PromiseFulfilledResult<any>[];
    const rejected = raced.filter((item) => item.status === 'rejected');
    assert.equal(fulfilled.length + rejected.length, 2);
    assert.ok(fulfilled.length >= 1);
    assert.ok(rejected.length >= 1, 'one competing 7000 refund must fail reservation');
    const rowsRace = await prisma.paymentRefund.findMany({ where: { paymentReference: refs.race } });
    refundIds.push(...rowsRace.map((row) => row.id));
    const committed = rowsRace
      .filter((row) => row.status !== 'failed')
      .reduce((sum, row) => sum + Number(row.amount), 0);
    assert.ok(committed <= 10000 + 0.0001, `committed ${committed} must not exceed 10000`);

    // Scenario B — same idempotency key concurrent
    let sameKeyCalls = 0;
    (serviceA as any).paystackProvider.createRefund = async (input: any) => {
      sameKeyCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 30));
      return { status: true, data: { id: 9001, status: 'pending', reference: input.reference } };
    };
    (serviceB as any).paystackProvider.createRefund = async (input: any) => {
      sameKeyCalls += 1;
      await new Promise((resolve) => setTimeout(resolve, 30));
      return { status: true, data: { id: 9001, status: 'pending', reference: input.reference } };
    };
    const sameKeyResults = await Promise.all([
      serviceA.initiateRefund({
        paymentReference: refs.sameKey,
        idempotencyKey: `same-key-${suffix}`,
        amount: 2500,
      }),
      serviceB.initiateRefund({
        paymentReference: refs.sameKey,
        idempotencyKey: `same-key-${suffix}`,
        amount: 2500,
      }),
    ]);
    assert.equal(sameKeyResults[0].refundReference, sameKeyResults[1].refundReference);
    const sameRows = await prisma.paymentRefund.findMany({
      where: { idempotencyKey: `same-key-${suffix}` },
    });
    assert.equal(sameRows.length, 1);
    assert.ok(sameKeyCalls <= 1, `expected one provider submit, got ${sameKeyCalls}`);
    refundIds.push(sameRows[0].id);

    // Scenario C — same key different amount
    await serviceA.initiateRefund({
      paymentReference: refs.conflict,
      idempotencyKey: `conflict-${suffix}`,
      amount: 3000,
    });
    await assert.rejects(
      () =>
        serviceB.initiateRefund({
          paymentReference: refs.conflict,
          idempotencyKey: `conflict-${suffix}`,
          amount: 5000,
        }),
      /Idempotency key conflict/,
    );
    const conflictRows = await prisma.paymentRefund.findMany({
      where: { idempotencyKey: `conflict-${suffix}` },
    });
    assert.equal(conflictRows.length, 1);
    assert.equal(Number(conflictRows[0].amount), 3000);
    refundIds.push(conflictRows[0].id);

    // Scenario D — failed refund releases reservation
    (serviceA as any).paystackProvider.createRefund = async () => ({
      status: false,
      message: 'cannot refund',
    });
    const failed = await serviceA.initiateRefund({
      paymentReference: refs.failed,
      idempotencyKey: `failed-${suffix}`,
      amount: 4000,
    });
    assert.equal(failed.status, 'failed');
    (serviceA as any).paystackProvider.createRefund = async (input: any) => ({
      status: true,
      data: { id: 44, status: 'pending', reference: input.reference },
    });
    const afterFail = await serviceA.initiateRefund({
      paymentReference: refs.failed,
      idempotencyKey: `after-fail-${suffix}`,
      amount: 4000,
    });
    assert.notEqual(afterFail.status, 'failed');
    const failedRows = await prisma.paymentRefund.findMany({ where: { paymentReference: refs.failed } });
    refundIds.push(...failedRows.map((row) => row.id));

    // Scenario E — restart reconstructs accounting
    (serviceA as any).paystackProvider.createRefund = async (input: any) => ({
      status: true,
      data: { id: 55, status: 'pending', reference: input.reference },
    });
    const beforeRestart = await serviceA.initiateRefund({
      paymentReference: refs.restart,
      idempotencyKey: `restart-${suffix}`,
      amount: 2000,
    });
    const restarted = new PaymentService(undefined, prisma as any);
    await restarted.onModuleInit();
    const accounting = await restarted.getRefundAccounting(refs.restart);
    assert.equal(accounting?.committedAmount, 2000);
    assert.equal(accounting?.remainingAmount, 3000);
    assert.equal(
      (await restarted.getRefundResolved(beforeRestart.refundReference))?.refundReference,
      beforeRestart.refundReference,
    );
    refundIds.push(beforeRestart.id);

    // Scenario F — provider timeout must not double-submit
    let timeoutCalls = 0;
    (serviceA as any).paystackProvider.createRefund = async () => {
      timeoutCalls += 1;
      throw new Error('fetch failed: network timeout');
    };
    (serviceA as any).paystackProvider.fetchRefund = async () => ({
      status: true,
      data: { id: 66, status: 'pending', reference: `timeout-${suffix}` },
    });
    const timedOut = await serviceA.initiateRefund({
      paymentReference: refs.timeout,
      idempotencyKey: `timeout-${suffix}`,
      amount: 1500,
    });
    assert.equal(timedOut.status, 'processing');
    assert.equal(timedOut.failureReason, 'provider_response_ambiguous');
    const again = await serviceA.initiateRefund({
      paymentReference: refs.timeout,
      idempotencyKey: `timeout-${suffix}`,
      amount: 1500,
    });
    assert.equal(again.refundReference, timedOut.refundReference);
    assert.equal(timeoutCalls, 1, 'must not issue a second provider refund after ambiguous timeout');
    assert.match(String(again.failureReason || ''), /reconcil|pending/i);
    refundIds.push(timedOut.id);

    // Scenario G — idempotent retry after payment marked refunded
    const refundedRef = `LN-REFUND-REPLAY-${suffix}`;
    await seedPaidPayment(prisma, { reference: refundedRef, amount: 6000 });
    (serviceA as any).paystackProvider.createRefund = async (input: any) => ({
      status: true,
      data: { id: 77, status: 'processed', reference: input.reference },
    });
    const beforeRefunded = await serviceA.initiateRefund({
      paymentReference: refundedRef,
      idempotencyKey: `replay-${suffix}`,
      amount: 6000,
    });
    await prisma.paymentTransaction.update({
      where: { reference: refundedRef },
      data: { status: 'refunded' },
    });
    await prisma.paymentRefund.update({
      where: { refundReference: beforeRefunded.refundReference },
      data: { status: 'succeeded' },
    });
    const serviceReplay = new PaymentService(undefined, prisma as any);
    await serviceReplay.onModuleInit();
    const replayed = await serviceReplay.initiateRefund({
      paymentReference: refundedRef,
      idempotencyKey: `replay-${suffix}`,
      amount: 6000,
    });
    assert.equal(replayed.refundReference, beforeRefunded.refundReference);
    assert.equal(replayed.status, 'succeeded');
    refundIds.push(beforeRefunded.id);
    await prisma.paymentTransaction.deleteMany({ where: { reference: refundedRef } });
  } finally {
    if (refundIds.length) {
      await prisma.paymentRefund.deleteMany({ where: { id: { in: refundIds } } });
    }
    await prisma.paymentTransaction.deleteMany({
      where: { reference: { in: Object.values(refs) } },
    });
    await prisma.$disconnect();
  }
});

test('PostgreSQL integration: cross-instance refund webhook correlation', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'test-paystack-secret-key';
  const prismaA = new PrismaClient();
  const prismaB = new PrismaClient();
  const suffix = randomUUID().slice(0, 8);
  const paymentReference = `LN-REFUND-XINST-${suffix}`;
  let refundId: string | undefined;
  let refundReference: string | undefined;

  try {
    await prismaA.$connect();
    await prismaB.$connect();
    await seedPaidPayment(prismaA, { reference: paymentReference, amount: 7500 });

    const instanceA = new PaymentService(undefined, prismaA as any);
    await instanceA.onModuleInit();
    (instanceA as any).paystackProvider.createRefund = async (input: any) => ({
      status: true,
      data: { id: 88001, status: 'pending', reference: input.reference },
    });
    const created = await instanceA.initiateRefund({
      paymentReference,
      idempotencyKey: `xinst-${suffix}`,
      amount: 2500,
    });
    refundId = created.id;
    refundReference = created.refundReference;

    // Instance B must NOT hydrate the refund into memory before the webhook.
    // Use a separate Prisma client and skip onModuleInit.
    const instanceB = new PaymentService(undefined, prismaB as any);
    assert.equal(
      (instanceB as any).refundsByReference?.get?.(created.refundReference),
      undefined,
      'instance B must start without the refund cached',
    );
    const payload = {
      event: 'refund.processed',
      data: {
        id: 88001,
        status: 'processed',
        transaction_reference: paymentReference,
        amount: 250000,
        currency: 'NGN',
        refund_reference: created.refundReference,
      },
    };
    const signature = createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!)
      .update(JSON.stringify(payload))
      .digest('hex');
    const result = await instanceB.processWebhook({
      provider: 'paystack',
      eventId: `evt-xinst-${suffix}`,
      event: 'refund.processed',
      reference: paymentReference,
      payload,
      signature,
      headers: { 'x-paystack-signature': signature },
    });
    assert.equal(result.accepted, true);
    assert.equal(result.reason, undefined);
    assert.equal(result.refund?.status, 'succeeded');
    assert.equal(result.refund?.refundReference, created.refundReference);

    const durable = await prismaA.paymentRefund.findUnique({
      where: { refundReference: created.refundReference },
    });
    assert.equal(durable?.status, 'succeeded');
    assert.equal(String(durable?.providerRefundId), '88001');

    // Replay is idempotent.
    const replay = await instanceB.processWebhook({
      provider: 'paystack',
      eventId: `evt-xinst-replay-${suffix}`,
      event: 'refund.processed',
      reference: paymentReference,
      payload,
      signature,
      headers: { 'x-paystack-signature': signature },
    });
    assert.equal(replay.accepted, true);
    assert.equal(replay.refund?.status, 'succeeded');

    // Mismatched provider refund reference must not resolve an unrelated refund.
    const mismatchPayload = {
      event: 'refund.processed',
      data: {
        id: 99999,
        status: 'processed',
        transaction_reference: paymentReference,
        amount: 250000,
        currency: 'NGN',
        refund_reference: `LN-REFUND-OTHER-${suffix}`,
      },
    };
    const mismatchSig = createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!)
      .update(JSON.stringify(mismatchPayload))
      .digest('hex');
    const mismatch = await instanceB.processWebhook({
      provider: 'paystack',
      eventId: `evt-xinst-mismatch-${suffix}`,
      event: 'refund.processed',
      reference: paymentReference,
      payload: mismatchPayload,
      signature: mismatchSig,
      headers: { 'x-paystack-signature': mismatchSig },
    });
    assert.equal(mismatch.accepted, false);
  } finally {
    if (refundId) {
      await prismaA.paymentRefund.deleteMany({ where: { id: refundId } });
    }
    if (refundReference) {
      await prismaA.paymentRefundReconciliationCase.deleteMany({
        where: { refundReference },
      }).catch(() => undefined);
    }
    await prismaA.paymentTransaction.deleteMany({ where: { reference: paymentReference } });
    await prismaA.$disconnect();
    await prismaB.$disconnect();
  }
});
