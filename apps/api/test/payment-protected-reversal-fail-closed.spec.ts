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

async function payProtected(
  payments: InstanceType<typeof PaymentService>,
  reference: string,
  amount = 10000,
) {
  payments.initializePayment({
    provider: 'paystack',
    amount,
    currency: 'NGN',
    reference,
    purpose: 'order',
    recipientType: 'store',
    recipientId: 'store-1',
    metadata: { protectedTransactionId: `prot-${reference}`, protectedCheckout: true },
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

async function completeFullRefund(
  payments: InstanceType<typeof PaymentService>,
  paymentReference: string,
  amount: number,
  key: string,
) {
  (payments as any).paystackProvider.createRefund = async () => ({
    status: true,
    data: { id: 4242, status: 'pending', reference: `ref-${key}` },
  });
  const refund = await payments.initiateRefund({
    paymentReference,
    idempotencyKey: key,
    amount,
  });
  const payload = {
    event: 'refund.processed',
    data: {
      id: 4242,
      status: 'processed',
      transaction_reference: paymentReference,
      amount: amount * 100,
      currency: 'NGN',
      refund_reference: refund.refundReference,
    },
  };
  return payments.processWebhook({
    provider: 'paystack',
    eventId: `evt-ref-${key}`,
    event: 'refund.processed',
    reference: paymentReference,
    status: 'processed',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
}

test('missing protected reversal handler fails closed and does not mark completed', async () => {
  const payments = new PaymentService();
  await payProtected(payments, 'LN-PROT-MISS', 5000);
  await assert.rejects(
    () => completeFullRefund(payments, 'LN-PROT-MISS', 5000, 'prot-miss'),
    /Protected reversal handler is required/,
  );
  const refunds = payments.listRefunds({ paymentReference: 'LN-PROT-MISS' });
  assert.equal(refunds.length, 1);
  assert.equal(refunds[0].status, 'succeeded');
  assert.notEqual(refunds[0].metadata?.ledgerReversalCompleted, true);
});

test('protected handler throw leaves reversal incomplete', async () => {
  const payments = new PaymentService();
  payments.registerProtectedReversalHandler(async () => {
    throw new Error('escrow_backend_down');
  });
  await payProtected(payments, 'LN-PROT-THROW', 5000);
  await assert.rejects(
    () => completeFullRefund(payments, 'LN-PROT-THROW', 5000, 'prot-throw'),
    /escrow_backend_down/,
  );
  const refund = payments.listRefunds({ paymentReference: 'LN-PROT-THROW' })[0];
  assert.notEqual(refund.metadata?.ledgerReversalCompleted, true);
});

test('unsuccessful protected handler result fails closed', async () => {
  const payments = new PaymentService();
  payments.registerProtectedReversalHandler(async () => ({ ok: false }));
  await payProtected(payments, 'LN-PROT-BAD', 5000);
  await assert.rejects(
    () => completeFullRefund(payments, 'LN-PROT-BAD', 5000, 'prot-bad'),
    /unsuccessful result/,
  );
  const refund = payments.listRefunds({ paymentReference: 'LN-PROT-BAD' })[0];
  assert.notEqual(refund.metadata?.ledgerReversalCompleted, true);
});

test('successful protected handler marks ledger reversal completed', async () => {
  const payments = new PaymentService();
  let calls = 0;
  payments.registerProtectedReversalHandler(async () => {
    calls += 1;
    return { ok: true, reversed: true, reversedAmount: 5000 };
  });
  await payProtected(payments, 'LN-PROT-OK', 5000);
  const result = await completeFullRefund(payments, 'LN-PROT-OK', 5000, 'prot-ok');
  assert.equal(result.accepted, true);
  const refund = payments.listRefunds({ paymentReference: 'LN-PROT-OK' })[0];
  assert.equal(refund.metadata?.ledgerReversalCompleted, true);
  assert.equal(calls, 1);

  // Duplicate success webhook remains idempotent.
  const payload = {
    event: 'refund.processed',
    data: {
      id: 4242,
      status: 'processed',
      transaction_reference: 'LN-PROT-OK',
      amount: 500000,
      currency: 'NGN',
      refund_reference: refund.refundReference,
    },
  };
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-ref-prot-ok-dup',
    event: 'refund.processed',
    reference: 'LN-PROT-OK',
    status: 'processed',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
  assert.equal(calls, 1, 'duplicate must not re-invoke protected handler after completion');
});
