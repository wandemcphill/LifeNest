import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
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
  if (request === '../realtime' || request.endsWith('/realtime')) {
    return { RealtimeEventService: class RealtimeEventService {} };
  }
  return originalLoad(request, parent, isMain);
};

process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'test-paystack-secret-key';

const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);

function signPaystack(payload: Record<string, unknown>, secret = process.env.PAYSTACK_SECRET_KEY!) {
  return createHmac('sha512', secret).update(JSON.stringify(payload)).digest('hex');
}

function createCasPrismaMock(initialStatus: 'pending' | 'processing' | 'succeeded' | 'failed') {
  const row = {
    id: 'refund-row-1',
    refundReference: 'LN-REFUND-CAS-UNIT',
    idempotencyKey: 'cas-unit-key',
    paymentReference: 'LN-PAY-CAS-UNIT',
    paymentTransactionId: 'pay-1',
    provider: 'paystack',
    amount: 2000,
    currency: 'NGN',
    status: initialStatus,
    reason: null,
    providerRefundId: '42',
    providerPayload: null,
    requestedByUserId: null,
    failureReason: null,
    metadata: { providerSubmitClaimed: true },
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const reconciliationCases: any[] = [];
  const payment = {
    id: 'pay-1',
    provider: 'paystack',
    reference: 'LN-PAY-CAS-UNIT',
    amount: 5000,
    currency: 'NGN',
    purpose: 'order',
    status: 'completed',
    metadata: {},
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const prisma = {
    paymentTransaction: {
      findUnique: async ({ where }: any) =>
        where.reference === payment.reference || where.id === payment.id ? { ...payment } : null,
      findFirst: async () => ({ ...payment }),
      updateMany: async () => ({ count: 1 }),
      update: async () => ({ ...payment }),
    },
    paymentRefund: {
      findUnique: async ({ where }: any) => {
        if (where.refundReference === row.refundReference || where.idempotencyKey === row.idempotencyKey) {
          return { ...row };
        }
        return null;
      },
      findFirst: async () => ({ ...row }),
      findMany: async () => [{ ...row }],
      create: async ({ data }: any) => {
        Object.assign(row, data);
        return { ...row };
      },
      upsert: async ({ create, update }: any) => {
        Object.assign(row, update || create);
        return { ...row };
      },
      updateMany: async ({ where, data }: any) => {
        const allowed = where.status?.in || [where.status];
        if (!allowed.includes(row.status)) {
          return { count: 0 };
        }
        Object.assign(row, data);
        if (data.status) {
          row.status = data.status;
        }
        row.updatedAt = new Date();
        return { count: 1 };
      },
      update: async ({ data }: any) => {
        Object.assign(row, data);
        return { ...row };
      },
    },
    paymentRefundReconciliationCase: {
      create: async ({ data }: any) => {
        reconciliationCases.push(data);
        return data;
      },
      findMany: async () => reconciliationCases.slice(),
    },
    paymentWebhookReceipt: {
      findUnique: async () => null,
      create: async ({ data }: any) => data,
      update: async ({ data }: any) => data,
      updateMany: async () => ({ count: 1 }),
    },
  };

  return { prisma, row, reconciliationCases, payment };
}

async function payIntent(payments: InstanceType<typeof PaymentService>, reference: string) {
  payments.initializePayment({
    provider: 'paystack',
    amount: 5000,
    currency: 'NGN',
    reference,
    purpose: 'order',
    recipientType: 'store',
    recipientId: 'store-1',
  });
  const payload = {
    event: 'charge.success',
    data: { reference, status: 'success', amount: 500000, currency: 'NGN' },
  };
  await payments.processWebhook({
    provider: 'paystack',
    eventId: `evt-paid-${reference}`,
    event: 'charge.success',
    reference,
    status: 'success',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
}

test('CAS persist rejects failed overwrite after succeeded and records recon case', async () => {
  const { prisma, row, reconciliationCases } = createCasPrismaMock('succeeded');
  const payments = new PaymentService(undefined, prisma as any);

  // Seed in-memory maps to match DB succeeded row.
  (payments as any).storeRefund({
    id: row.id,
    refundReference: row.refundReference,
    idempotencyKey: row.idempotencyKey,
    paymentReference: row.paymentReference,
    paymentTransactionId: row.paymentTransactionId,
    provider: 'paystack',
    amount: 2000,
    currency: 'NGN',
    status: 'succeeded',
    providerRefundId: '42',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    metadata: { providerSubmitClaimed: true },
  });
  await payIntent(payments, 'LN-PAY-CAS-UNIT');

  const payload = {
    event: 'refund.failed',
    data: {
      id: 42,
      status: 'failed',
      transaction_reference: 'LN-PAY-CAS-UNIT',
      amount: 200000,
      currency: 'NGN',
      refund_reference: 'LN-REFUND-CAS-UNIT',
    },
  };
  const result = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-cas-unit-fail',
    event: 'refund.failed',
    reference: 'LN-PAY-CAS-UNIT',
    status: 'failed',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });

  assert.equal(row.status, 'succeeded');
  assert.equal(result.refund?.status, 'succeeded');
  assert.ok(reconciliationCases.length >= 1);
  assert.equal(reconciliationCases[0].classification, 'contradictory_webhook');
  assert.equal(reconciliationCases[0].incomingStatus, 'failed');
  assert.equal(reconciliationCases[0].previousStatus, 'succeeded');
  assert.equal(reconciliationCases[0].status, 'open');
});

test('CAS persist allows processing→succeeded when DB still processing', async () => {
  const { prisma, row, reconciliationCases } = createCasPrismaMock('processing');
  const payments = new PaymentService(undefined, prisma as any);
  (payments as any).storeRefund({
    id: row.id,
    refundReference: row.refundReference,
    idempotencyKey: row.idempotencyKey,
    paymentReference: row.paymentReference,
    paymentTransactionId: row.paymentTransactionId,
    provider: 'paystack',
    amount: 2000,
    currency: 'NGN',
    status: 'processing',
    providerRefundId: '42',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    metadata: { providerSubmitClaimed: true },
  });
  await payIntent(payments, 'LN-PAY-CAS-UNIT');

  const payload = {
    event: 'refund.processed',
    data: {
      id: 42,
      status: 'processed',
      transaction_reference: 'LN-PAY-CAS-UNIT',
      amount: 200000,
      currency: 'NGN',
      refund_reference: 'LN-REFUND-CAS-UNIT',
    },
  };
  const result = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-cas-unit-ok',
    event: 'refund.processed',
    reference: 'LN-PAY-CAS-UNIT',
    status: 'processed',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });

  assert.equal(row.status, 'succeeded');
  assert.equal(result.refund?.status, 'succeeded');
  assert.equal(reconciliationCases.length, 0);
});
