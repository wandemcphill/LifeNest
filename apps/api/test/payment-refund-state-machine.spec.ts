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
  if (request.includes('healthcare-pilot-operations.service')) {
    return { HealthcarePilotOperationsService: class HealthcarePilotOperationsService {} };
  }
  return originalLoad(request, parent, isMain);
};

process.env.PAYSTACK_SECRET_KEY = process.env.PAYSTACK_SECRET_KEY || 'test-paystack-secret-key';
process.env.KORAPAY_SECRET_KEY = process.env.KORAPAY_SECRET_KEY || 'test-korapay-merchant-secret';

const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);

function signPaystack(payload: Record<string, unknown>, secret = process.env.PAYSTACK_SECRET_KEY!) {
  return createHmac('sha512', secret).update(JSON.stringify(payload)).digest('hex');
}

async function payIntent(
  payments: InstanceType<typeof PaymentService>,
  reference: string,
  amount = 10000,
  metadata?: Record<string, unknown>,
) {
  payments.initializePayment({
    provider: 'paystack',
    amount,
    currency: 'NGN',
    reference,
    purpose: 'order',
    recipientType: 'store',
    recipientId: 'store-1',
    metadata,
  });
  const payload = {
    event: 'charge.success',
    data: { reference, status: 'success', amount: amount * 100, currency: 'NGN' },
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

async function initiateOpenRefund(
  payments: InstanceType<typeof PaymentService>,
  paymentReference: string,
  amount: number,
  key: string,
) {
  (payments as any).paystackProvider.createRefund = async () => ({
    status: true,
    data: { id: Math.floor(Math.random() * 100000), status: 'pending' },
  });
  return payments.initiateRefund({
    paymentReference,
    idempotencyKey: key,
    amount,
  });
}

async function refundWebhook(
  payments: InstanceType<typeof PaymentService>,
  input: {
    readonly eventId: string;
    readonly event: string;
    readonly paymentReference: string;
    readonly refundReference: string;
    readonly amount: number;
    readonly status: string;
    readonly providerRefundId?: number | string;
  },
) {
  const payload = {
    event: input.event,
    data: {
      id: input.providerRefundId ?? 42,
      status: input.status,
      transaction_reference: input.paymentReference,
      amount: input.amount * 100,
      currency: 'NGN',
      refund_reference: input.refundReference,
    },
  };
  return payments.processWebhook({
    provider: 'paystack',
    eventId: input.eventId,
    event: input.event,
    reference: input.paymentReference,
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
}

test('refund state machine allows pending→processing→succeeded and pending→failed', async () => {
  const payments = new PaymentService();
  await payIntent(payments, 'LN-SM-OK', 5000);
  const refund = await initiateOpenRefund(payments, 'LN-SM-OK', 2000, 'sm-ok');
  assert.equal(refund.status, 'processing');

  const processing = await refundWebhook(payments, {
    eventId: 'evt-sm-proc',
    event: 'refund.pending',
    paymentReference: 'LN-SM-OK',
    refundReference: refund.refundReference,
    amount: 2000,
    status: 'pending',
    providerRefundId: 101,
  });
  assert.equal(processing.accepted, true);
  assert.equal(processing.refund?.status, 'processing');

  const succeeded = await refundWebhook(payments, {
    eventId: 'evt-sm-ok',
    event: 'refund.processed',
    paymentReference: 'LN-SM-OK',
    refundReference: refund.refundReference,
    amount: 2000,
    status: 'processed',
    providerRefundId: 101,
  });
  assert.equal(succeeded.accepted, true);
  assert.equal(succeeded.refund?.status, 'succeeded');

  const paymentsFail = new PaymentService();
  await payIntent(paymentsFail, 'LN-SM-FAIL', 5000);
  const failRefund = await initiateOpenRefund(paymentsFail, 'LN-SM-FAIL', 1500, 'sm-fail');
  const failed = await refundWebhook(paymentsFail, {
    eventId: 'evt-sm-fail',
    event: 'refund.failed',
    paymentReference: 'LN-SM-FAIL',
    refundReference: failRefund.refundReference,
    amount: 1500,
    status: 'failed',
    providerRefundId: 202,
  });
  assert.equal(failed.refund?.status, 'failed');
  const accounting = await paymentsFail.getRefundAccounting('LN-SM-FAIL');
  assert.equal(accounting?.remainingAmount, 5000);
});

test('succeeded refund ignores delayed failed and processing downgrades', async () => {
  const conflicts: any[] = [];
  const payments = new PaymentService(undefined, undefined, {
    log: (entry: any) => {
      if (entry?.action === 'payment.refund.status_conflict') {
        conflicts.push(entry);
      }
    },
  } as any);
  await payIntent(payments, 'LN-SM-TERM', 8000);
  const refund = await initiateOpenRefund(payments, 'LN-SM-TERM', 3000, 'sm-term');
  await refundWebhook(payments, {
    eventId: 'evt-sm-term-ok',
    event: 'refund.processed',
    paymentReference: 'LN-SM-TERM',
    refundReference: refund.refundReference,
    amount: 3000,
    status: 'processed',
    providerRefundId: 303,
  });
  assert.equal((await payments.getRefundResolved(refund.refundReference))?.status, 'succeeded');

  const delayedFail = await refundWebhook(payments, {
    eventId: 'evt-sm-term-fail',
    event: 'refund.failed',
    paymentReference: 'LN-SM-TERM',
    refundReference: refund.refundReference,
    amount: 3000,
    status: 'failed',
    providerRefundId: 303,
  });
  assert.equal(delayedFail.accepted, true);
  assert.equal(delayedFail.refund?.status, 'succeeded');

  const delayedProc = await refundWebhook(payments, {
    eventId: 'evt-sm-term-proc',
    event: 'refund.pending',
    paymentReference: 'LN-SM-TERM',
    refundReference: refund.refundReference,
    amount: 3000,
    status: 'pending',
    providerRefundId: 303,
  });
  assert.equal(delayedProc.refund?.status, 'succeeded');
  assert.ok(conflicts.length >= 2);

  const accounting = await payments.getRefundAccounting('LN-SM-TERM');
  assert.equal(accounting?.succeededAmount, 3000);
  assert.equal(accounting?.remainingAmount, 5000);
});

test('failed refund does not auto-reopen to succeeded from contradictory webhook', async () => {
  const conflicts: any[] = [];
  const payments = new PaymentService(undefined, undefined, {
    log: (entry: any) => {
      if (entry?.action === 'payment.refund.status_conflict') {
        conflicts.push(entry);
      }
    },
  } as any);
  await payIntent(payments, 'LN-SM-NOREOPEN', 6000);
  const refund = await initiateOpenRefund(payments, 'LN-SM-NOREOPEN', 2500, 'sm-noreopen');
  await refundWebhook(payments, {
    eventId: 'evt-sm-noreopen-fail',
    event: 'refund.failed',
    paymentReference: 'LN-SM-NOREOPEN',
    refundReference: refund.refundReference,
    amount: 2500,
    status: 'failed',
    providerRefundId: 404,
  });
  const lateSuccess = await refundWebhook(payments, {
    eventId: 'evt-sm-noreopen-ok',
    event: 'refund.processed',
    paymentReference: 'LN-SM-NOREOPEN',
    refundReference: refund.refundReference,
    amount: 2500,
    status: 'processed',
    providerRefundId: 404,
  });
  assert.equal(lateSuccess.refund?.status, 'failed');
  assert.ok(conflicts.length >= 1);
  assert.equal(payments.getTransaction('LN-SM-NOREOPEN')?.status, 'paid');
});

test('duplicate success webhooks are idempotent', async () => {
  const payments = new PaymentService();
  await payIntent(payments, 'LN-SM-DUP', 4000);
  const refund = await initiateOpenRefund(payments, 'LN-SM-DUP', 4000, 'sm-dup');
  const first = await refundWebhook(payments, {
    eventId: 'evt-sm-dup-1',
    event: 'refund.processed',
    paymentReference: 'LN-SM-DUP',
    refundReference: refund.refundReference,
    amount: 4000,
    status: 'processed',
    providerRefundId: 505,
  });
  const second = await refundWebhook(payments, {
    eventId: 'evt-sm-dup-2',
    event: 'refund.processed',
    paymentReference: 'LN-SM-DUP',
    refundReference: refund.refundReference,
    amount: 4000,
    status: 'processed',
    providerRefundId: 505,
  });
  assert.equal(first.refund?.status, 'succeeded');
  assert.equal(second.refund?.status, 'succeeded');
  assert.equal(payments.getTransaction('LN-SM-DUP')?.status, 'refunded');
});

test('Option A rejects partial protected/escrow refunds before provider submit', async () => {
  const payments = new PaymentService();
  await payIntent(payments, 'LN-SM-PROT', 10000, {
    protectedTransactionId: 'ptx-1',
    protectedCheckout: true,
    principalAmount: 9500,
    escrowFeeAmount: 500,
  });
  let providerCalls = 0;
  (payments as any).paystackProvider.createRefund = async () => {
    providerCalls += 1;
    return { status: true, data: { id: 1, status: 'pending' } };
  };

  await assert.rejects(
    () =>
      payments.initiateRefund({
        paymentReference: 'LN-SM-PROT',
        idempotencyKey: 'prot-partial',
        amount: 1000,
      }),
    /full remaining refund|partial protected/i,
  );
  assert.equal(providerCalls, 0);

  const full = await payments.initiateRefund({
    paymentReference: 'LN-SM-PROT',
    idempotencyKey: 'prot-full',
  });
  assert.equal(full.amount, 10000);
  assert.equal(providerCalls, 1);
});

test('ordinary non-protected partial refunds still work', async () => {
  const payments = new PaymentService();
  await payIntent(payments, 'LN-SM-ORD', 9000);
  (payments as any).paystackProvider.createRefund = async () => ({
    status: true,
    data: { id: 9, status: 'pending' },
  });
  const partial = await payments.initiateRefund({
    paymentReference: 'LN-SM-ORD',
    idempotencyKey: 'ord-partial',
    amount: 1000,
  });
  assert.equal(partial.amount, 1000);
  assert.equal(partial.status, 'processing');
});
