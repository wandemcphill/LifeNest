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
  assert.equal(enabled, true);
  assert.ok(expectedDatabase);
  const parsed = new URL(databaseUrl);
  const actualDatabase = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  assert.equal(actualDatabase, expectedDatabase);
  assert.match(actualDatabase, /test|integration|ci/i);
}

function signPaystack(payload: Record<string, unknown>, secret = 'test-paystack-secret-key') {
  return createHmac('sha512', secret).update(JSON.stringify(payload)).digest('hex');
}

async function seedPaidPayment(prisma: PrismaClient, reference: string, amount: number) {
  await prisma.paymentTransaction.create({
    data: {
      id: randomUUID(),
      provider: 'paystack',
      reference,
      amount,
      currency: 'NGN',
      purpose: 'order',
      status: 'completed',
      metadata: {},
    },
  });
}

async function completeRefundWebhook(
  service: InstanceType<typeof PaymentService>,
  input: {
    readonly eventId: string;
    readonly paymentReference: string;
    readonly refundReference: string;
    readonly providerRefundId: string;
    readonly amount: number;
  },
) {
  const payload = {
    event: 'refund.processed',
    data: {
      id: Number(String(input.providerRefundId).replace(/\D/g, '') || '1') || 1,
      status: 'processed',
      amount: input.amount * 100,
      currency: 'NGN',
      transaction_reference: input.paymentReference,
      refund_reference: input.refundReference,
      reference: input.refundReference,
    },
  };
  const signature = signPaystack(payload);
  return service.processWebhook({
    provider: 'paystack',
    eventId: input.eventId,
    event: 'refund.processed',
    reference: input.paymentReference,
    status: 'processed',
    payload,
    signature,
    headers: { 'x-paystack-signature': signature },
  });
}

test('PostgreSQL: cross-instance partial refunds aggregate to fully refunded', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'test-paystack-secret-key';

  const prismaA = new PrismaClient();
  const prismaB = new PrismaClient();
  const suffix = randomUUID().slice(0, 8);
  const paymentReference = `LN-PAY-AGG-${suffix}`;

  try {
    await prismaA.$connect();
    await prismaB.$connect();
    await seedPaidPayment(prismaA, paymentReference, 10000);

    const serviceA = new PaymentService(undefined, prismaA as any);
    const serviceB = new PaymentService(undefined, prismaB as any);
    // No shared hydration: each instance only knows what it creates/loads from DB.
    (serviceA as any).paystackProvider.createRefund = async (input: any) => ({
      status: true,
      data: { id: 71001, status: 'pending', reference: input.reference },
    });
    (serviceB as any).paystackProvider.createRefund = async (input: any) => ({
      status: true,
      data: { id: 71002, status: 'pending', reference: input.reference },
    });

    const refundA = await serviceA.initiateRefund({
      paymentReference,
      idempotencyKey: `agg-a-${suffix}`,
      amount: 4000,
    });
    const refundB = await serviceB.initiateRefund({
      paymentReference,
      idempotencyKey: `agg-b-${suffix}`,
      amount: 6000,
    });

    await completeRefundWebhook(serviceA, {
      eventId: `evt-agg-a-${suffix}`,
      paymentReference,
      refundReference: refundA.refundReference,
      providerRefundId: '71001',
      amount: 4000,
    });
    // Instance B completes its partial refund without A's in-memory map.
    await completeRefundWebhook(serviceB, {
      eventId: `evt-agg-b-${suffix}`,
      paymentReference,
      refundReference: refundB.refundReference,
      providerRefundId: '71002',
      amount: 6000,
    });

    const payment = await prismaA.paymentTransaction.findUnique({
      where: { reference: paymentReference },
    });
    assert.ok(payment);
    assert.equal(String(payment.status).toLowerCase(), 'refunded');

    const accounting = await serviceB.getRefundAccounting(paymentReference);
    assert.equal(accounting?.succeededAmount, 10000);
    assert.equal(accounting?.pendingAmount, 0);
    assert.equal(accounting?.remainingAmount, 0);

    // Pending/failed must not contribute; duplicate success must not double-count.
    await completeRefundWebhook(serviceA, {
      eventId: `evt-agg-a-dup-${suffix}`,
      paymentReference,
      refundReference: refundA.refundReference,
      providerRefundId: '71001',
      amount: 4000,
    });
    const accountingAfterDup = await serviceA.getRefundAccounting(paymentReference);
    assert.equal(accountingAfterDup?.succeededAmount, 10000);
  } finally {
    await prismaA.paymentRefund.deleteMany({ where: { paymentReference } }).catch(() => undefined);
    await prismaA.paymentTransaction.deleteMany({ where: { reference: paymentReference } }).catch(() => undefined);
    await prismaA.paymentWebhookReceipt.deleteMany({
      where: { transactionReference: paymentReference },
    }).catch(() => undefined);
    await prismaA.$disconnect();
    await prismaB.$disconnect();
  }
});
