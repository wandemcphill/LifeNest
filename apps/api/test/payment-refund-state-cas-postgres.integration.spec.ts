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
  assert.equal(enabled, true, 'Set LIFENEST_POSTGRES_INTEGRATION=1 to run this suite.');
  assert.ok(expectedDatabase, 'LIFENEST_TEST_DATABASE_NAME must identify the disposable database.');
  const parsed = new URL(databaseUrl);
  const actualDatabase = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  assert.equal(actualDatabase, expectedDatabase, 'DATABASE_URL must point to the named test database.');
  assert.match(actualDatabase, /test|integration|ci/i, 'Refusing non-test database names.');
}

function signPaystack(payload: Record<string, unknown>, secret = 'test-paystack-secret-key') {
  return createHmac('sha512', secret).update(JSON.stringify(payload)).digest('hex');
}

async function seedPaidPayment(
  prisma: PrismaClient,
  input: { readonly reference: string; readonly amount: number },
) {
  await prisma.paymentTransaction.create({
    data: {
      id: randomUUID(),
      provider: 'paystack',
      reference: input.reference,
      amount: input.amount,
      currency: 'NGN',
      purpose: 'order',
      status: 'completed',
      metadata: {},
    },
  });
}

async function seedProcessingRefund(
  prisma: PrismaClient,
  input: {
    readonly paymentReference: string;
    readonly refundReference: string;
    readonly amount: number;
    readonly providerRefundId?: string;
  },
) {
  const id = randomUUID();
  await prisma.paymentRefund.create({
    data: {
      id,
      refundReference: input.refundReference,
      idempotencyKey: `idem-${input.refundReference}`,
      paymentReference: input.paymentReference,
      provider: 'paystack',
      amount: input.amount,
      currency: 'NGN',
      status: 'processing',
      providerRefundId: input.providerRefundId || `prv-${input.refundReference}`,
      metadata: { providerSubmitClaimed: true },
    },
  });
  return id;
}

function refundSuccessPayload(input: {
  readonly paymentReference: string;
  readonly refundReference: string;
  readonly providerRefundId: string;
  readonly amount: number;
}) {
  return {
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
}

function refundFailedPayload(input: {
  readonly paymentReference: string;
  readonly refundReference: string;
  readonly providerRefundId: string;
  readonly amount: number;
}) {
  return {
    event: 'refund.failed',
    data: {
      id: Number(String(input.providerRefundId).replace(/\D/g, '') || '1') || 1,
      status: 'failed',
      message: 'provider_refund_failed',
      amount: input.amount * 100,
      currency: 'NGN',
      transaction_reference: input.paymentReference,
      refund_reference: input.refundReference,
      reference: input.refundReference,
    },
  };
}

async function deliverRefundWebhook(
  service: InstanceType<typeof PaymentService>,
  input: {
    readonly eventId: string;
    readonly payload: Record<string, unknown>;
    readonly paymentReference: string;
    readonly outcomeHint?: string;
  },
) {
  const signature = signPaystack(input.payload);
  return service.processWebhook({
    provider: 'paystack',
    eventId: input.eventId,
    event: String(input.payload.event || 'refund.processed'),
    reference: input.paymentReference,
    status: String((input.payload.data as any)?.status || 'processed'),
    payload: input.payload,
    signature,
    headers: { 'x-paystack-signature': signature },
  });
}

test('PostgreSQL: concurrent contradictory refund terminals use DB CAS', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'test-paystack-secret-key';

  const prismaA = new PrismaClient();
  const prismaB = new PrismaClient();
  const suffix = randomUUID().slice(0, 8);
  const paymentReference = `LN-PAY-CAS-${suffix}`;
  const refundReference = `LN-REFUND-CAS-${suffix}`;
  const providerRefundId = `9001${suffix.replace(/\D/g, '').slice(0, 4) || '42'}`;
  const amount = 5000;

  try {
    await prismaA.$connect();
    await prismaB.$connect();
    await seedPaidPayment(prismaA, { reference: paymentReference, amount });
    await seedProcessingRefund(prismaA, {
      paymentReference,
      refundReference,
      amount,
      providerRefundId,
    });

    const serviceA = new PaymentService(undefined, prismaA as any);
    const serviceB = new PaymentService(undefined, prismaB as any);
    // Intentionally skip onModuleInit hydration so each instance resolves via DB.

    const successPayload = refundSuccessPayload({
      paymentReference,
      refundReference,
      providerRefundId,
      amount,
    });
    const failedPayload = refundFailedPayload({
      paymentReference,
      refundReference,
      providerRefundId,
      amount,
    });

    const [resultA, resultB] = await Promise.all([
      deliverRefundWebhook(serviceA, {
        eventId: `evt-cas-ok-${suffix}`,
        payload: successPayload,
        paymentReference,
      }),
      deliverRefundWebhook(serviceB, {
        eventId: `evt-cas-fail-${suffix}`,
        payload: failedPayload,
        paymentReference,
      }),
    ]);

    const persisted = await prismaA.paymentRefund.findUnique({
      where: { refundReference },
    });
    assert.ok(persisted);
    assert.ok(
      persisted.status === 'succeeded' || persisted.status === 'failed',
      `expected terminal status, got ${persisted.status}`,
    );

    const winnerStatus = persisted.status;
    const loserDesired = winnerStatus === 'succeeded' ? 'failed' : 'succeeded';
    const cases = await prismaA.paymentRefundReconciliationCase.findMany({
      where: { refundReference },
    });
    assert.ok(
      cases.length >= 1,
      'losing contradictory transition must create a durable reconciliation case',
    );
    assert.ok(
      cases.some(
        (row) =>
          row.classification === 'contradictory_webhook' &&
          String(row.incomingStatus) === loserDesired &&
          row.status === 'open',
      ),
      'conflict case must record the losing incoming status',
    );

    // Neither response may claim the losing terminal status as applied on the refund.
    const statusesFromResponses = [resultA.refund?.status, resultB.refund?.status];
    assert.ok(
      statusesFromResponses.every((status) => status === winnerStatus || status === 'processing'),
      `responses must not advertise the overwritten terminal; got ${statusesFromResponses.join(',')}`,
    );
  } finally {
    await prismaA.paymentRefundReconciliationCase.deleteMany({ where: { refundReference } }).catch(() => undefined);
    await prismaA.paymentRefund.deleteMany({ where: { paymentReference } }).catch(() => undefined);
    await prismaA.paymentTransaction.deleteMany({ where: { reference: paymentReference } }).catch(() => undefined);
    await prismaA.paymentWebhookReceipt.deleteMany({
      where: { transactionReference: paymentReference },
    }).catch(() => undefined);
    await prismaA.$disconnect();
    await prismaB.$disconnect();
  }
});

test('PostgreSQL: concurrent duplicate succeeded is idempotent', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'test-paystack-secret-key';

  const prismaA = new PrismaClient();
  const prismaB = new PrismaClient();
  const suffix = randomUUID().slice(0, 8);
  const paymentReference = `LN-PAY-DUP-OK-${suffix}`;
  const refundReference = `LN-REFUND-DUP-OK-${suffix}`;
  const providerRefundId = `9101${suffix.replace(/\D/g, '').slice(0, 4) || '11'}`;
  const amount = 2500;

  try {
    await prismaA.$connect();
    await prismaB.$connect();
    await seedPaidPayment(prismaA, { reference: paymentReference, amount });
    await seedProcessingRefund(prismaA, {
      paymentReference,
      refundReference,
      amount,
      providerRefundId,
    });

    const serviceA = new PaymentService(undefined, prismaA as any);
    const serviceB = new PaymentService(undefined, prismaB as any);
    const payload = refundSuccessPayload({
      paymentReference,
      refundReference,
      providerRefundId,
      amount,
    });

    await Promise.all([
      deliverRefundWebhook(serviceA, {
        eventId: `evt-dup-ok-a-${suffix}`,
        payload,
        paymentReference,
      }),
      deliverRefundWebhook(serviceB, {
        eventId: `evt-dup-ok-b-${suffix}`,
        payload: { ...payload, event: 'refund.processed' },
        paymentReference,
      }),
    ]);

    const persisted = await prismaA.paymentRefund.findUnique({ where: { refundReference } });
    assert.equal(persisted?.status, 'succeeded');
    const cases = await prismaA.paymentRefundReconciliationCase.findMany({
      where: { refundReference },
    });
    assert.equal(cases.length, 0, 'duplicate same-terminal should not open a conflict case');
  } finally {
    await prismaA.paymentRefundReconciliationCase.deleteMany({ where: { refundReference } }).catch(() => undefined);
    await prismaA.paymentRefund.deleteMany({ where: { paymentReference } }).catch(() => undefined);
    await prismaA.paymentTransaction.deleteMany({ where: { reference: paymentReference } }).catch(() => undefined);
    await prismaA.paymentWebhookReceipt.deleteMany({
      where: { transactionReference: paymentReference },
    }).catch(() => undefined);
    await prismaA.$disconnect();
    await prismaB.$disconnect();
  }
});

test('PostgreSQL: concurrent duplicate failed is idempotent', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'test-paystack-secret-key';

  const prismaA = new PrismaClient();
  const prismaB = new PrismaClient();
  const suffix = randomUUID().slice(0, 8);
  const paymentReference = `LN-PAY-DUP-FAIL-${suffix}`;
  const refundReference = `LN-REFUND-DUP-FAIL-${suffix}`;
  const providerRefundId = `9201${suffix.replace(/\D/g, '').slice(0, 4) || '22'}`;
  const amount = 1800;

  try {
    await prismaA.$connect();
    await prismaB.$connect();
    await seedPaidPayment(prismaA, { reference: paymentReference, amount });
    await seedProcessingRefund(prismaA, {
      paymentReference,
      refundReference,
      amount,
      providerRefundId,
    });

    const serviceA = new PaymentService(undefined, prismaA as any);
    const serviceB = new PaymentService(undefined, prismaB as any);
    const payload = refundFailedPayload({
      paymentReference,
      refundReference,
      providerRefundId,
      amount,
    });

    await Promise.all([
      deliverRefundWebhook(serviceA, {
        eventId: `evt-dup-fail-a-${suffix}`,
        payload,
        paymentReference,
      }),
      deliverRefundWebhook(serviceB, {
        eventId: `evt-dup-fail-b-${suffix}`,
        payload,
        paymentReference,
      }),
    ]);

    const persisted = await prismaA.paymentRefund.findUnique({ where: { refundReference } });
    assert.equal(persisted?.status, 'failed');
  } finally {
    await prismaA.paymentRefundReconciliationCase.deleteMany({ where: { refundReference } }).catch(() => undefined);
    await prismaA.paymentRefund.deleteMany({ where: { paymentReference } }).catch(() => undefined);
    await prismaA.paymentTransaction.deleteMany({ where: { reference: paymentReference } }).catch(() => undefined);
    await prismaA.paymentWebhookReceipt.deleteMany({
      where: { transactionReference: paymentReference },
    }).catch(() => undefined);
    await prismaA.$disconnect();
    await prismaB.$disconnect();
  }
});

test('PostgreSQL: delayed contradictory event after terminal opens recon case', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'test-paystack-secret-key';

  const prismaA = new PrismaClient();
  const prismaB = new PrismaClient();
  const suffix = randomUUID().slice(0, 8);
  const paymentReference = `LN-PAY-DELAY-${suffix}`;
  const refundReference = `LN-REFUND-DELAY-${suffix}`;
  const providerRefundId = `9301${suffix.replace(/\D/g, '').slice(0, 4) || '33'}`;
  const amount = 3200;

  try {
    await prismaA.$connect();
    await prismaB.$connect();
    await seedPaidPayment(prismaA, { reference: paymentReference, amount });
    await seedProcessingRefund(prismaA, {
      paymentReference,
      refundReference,
      amount,
      providerRefundId,
    });

    const serviceA = new PaymentService(undefined, prismaA as any);
    await deliverRefundWebhook(serviceA, {
      eventId: `evt-delay-ok-${suffix}`,
      payload: refundSuccessPayload({
        paymentReference,
        refundReference,
        providerRefundId,
        amount,
      }),
      paymentReference,
    });

    const afterSuccess = await prismaA.paymentRefund.findUnique({ where: { refundReference } });
    assert.equal(afterSuccess?.status, 'succeeded');

    // Fresh instance B with no in-memory hydration of the refund map.
    const serviceB = new PaymentService(undefined, prismaB as any);
    await deliverRefundWebhook(serviceB, {
      eventId: `evt-delay-fail-${suffix}`,
      payload: refundFailedPayload({
        paymentReference,
        refundReference,
        providerRefundId,
        amount,
      }),
      paymentReference,
    });

    const afterConflict = await prismaA.paymentRefund.findUnique({ where: { refundReference } });
    assert.equal(afterConflict?.status, 'succeeded', 'delayed failed must not overwrite succeeded');

    const cases = await prismaA.paymentRefundReconciliationCase.findMany({
      where: { refundReference },
    });
    assert.ok(cases.length >= 1);
    assert.equal(cases[0]?.incomingStatus, 'failed');
    assert.equal(cases[0]?.previousStatus, 'succeeded');
    assert.equal(cases[0]?.status, 'open');

    // Restart / re-hydration then another delayed event remains sticky.
    const restarted = new PaymentService(undefined, prismaA as any);
    await restarted.onModuleInit();
    await deliverRefundWebhook(restarted, {
      eventId: `evt-delay-fail-2-${suffix}`,
      payload: refundFailedPayload({
        paymentReference,
        refundReference,
        providerRefundId,
        amount,
      }),
      paymentReference,
    });
    const afterRestart = await prismaA.paymentRefund.findUnique({ where: { refundReference } });
    assert.equal(afterRestart?.status, 'succeeded');
  } finally {
    await prismaA.paymentRefundReconciliationCase.deleteMany({ where: { refundReference } }).catch(() => undefined);
    await prismaA.paymentRefund.deleteMany({ where: { paymentReference } }).catch(() => undefined);
    await prismaA.paymentTransaction.deleteMany({ where: { reference: paymentReference } }).catch(() => undefined);
    await prismaA.paymentWebhookReceipt.deleteMany({
      where: { transactionReference: paymentReference },
    }).catch(() => undefined);
    await prismaA.$disconnect();
    await prismaB.$disconnect();
  }
});
