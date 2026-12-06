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
  ServiceUnavailableException: class ServiceUnavailableException extends Error {
    constructor(public readonly response?: unknown) {
      super(typeof response === 'string' ? response : 'Service unavailable');
    }
  },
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

const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);

function signPaystack(payload: Record<string, unknown>) {
  return createHmac('sha512', process.env.PAYSTACK_SECRET_KEY!)
    .update(JSON.stringify(payload))
    .digest('hex');
}

async function payIntent(payments: InstanceType<typeof PaymentService>, reference: string, amount = 5000) {
  payments.initializePayment({
    provider: 'paystack',
    amount,
    currency: 'NGN',
    reference,
    purpose: 'order',
  });
  const payload = {
    event: 'charge.success',
    data: { reference, status: 'success', amount: amount * 100, currency: 'NGN' },
  };
  await payments.processWebhook({
    provider: 'paystack',
    eventId: `paid-${reference}`,
    event: 'charge.success',
    reference,
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
}

test('ambiguous timeout keeps claim and idempotent retry reconciles without resubmit', async () => {
  const payments = new PaymentService();
  await payIntent(payments, 'LN-REC-TIMEOUT', 5000);
  let calls = 0;
  (payments as any).paystackProvider.createRefund = async () => {
    calls += 1;
    throw new Error('fetch failed: network timeout');
  };
  (payments as any).paystackProvider.fetchRefund = async () => ({
    status: true,
    data: { id: 77, status: 'pending', reference: 'LN-REFUND-PENDING' },
  });

  const first = await payments.initiateRefund({
    paymentReference: 'LN-REC-TIMEOUT',
    idempotencyKey: 'rec-timeout',
    amount: 2000,
  });
  assert.equal(first.status, 'processing');
  assert.equal(first.failureReason, 'provider_response_ambiguous');
  assert.equal(first.metadata?.providerSubmitClaimed, true);
  assert.equal(first.metadata?.providerSubmitMayHaveAccepted, true);

  const second = await payments.initiateRefund({
    paymentReference: 'LN-REC-TIMEOUT',
    idempotencyKey: 'rec-timeout',
    amount: 2000,
  });
  assert.equal(second.refundReference, first.refundReference);
  assert.equal(calls, 1, 'must not blind-resubmit after ambiguous claim');
  assert.equal(second.status, 'processing');
  assert.match(String(second.failureReason || ''), /reconcil|pending/i);
});

test('reconciliation can confirm success from provider lookup', async () => {
  const payments = new PaymentService();
  await payIntent(payments, 'LN-REC-OK', 4000);
  (payments as any).paystackProvider.createRefund = async () => {
    throw new Error('fetch failed: socket hang up');
  };
  (payments as any).paystackProvider.fetchRefund = async () => ({
    status: true,
    data: { id: 88, status: 'processed', reference: 'ignored', amount: 400000, currency: 'NGN' },
  });

  const stuck = await payments.initiateRefund({
    paymentReference: 'LN-REC-OK',
    idempotencyKey: 'rec-ok',
  });
  assert.equal(stuck.status, 'processing');

  const reconciled = await payments.reconcileRefundSubmission(stuck.refundReference, undefined, {
    actorId: 'admin-1',
    reason: 'admin_reconcile',
  });
  assert.equal(reconciled.status, 'succeeded');
  assert.equal(reconciled.providerRefundId, '88');
  assert.equal(payments.getTransaction('LN-REC-OK')?.status, 'refunded');
});

test('idempotent retry after payment fully refunded returns original record', async () => {
  const payments = new PaymentService();
  await payIntent(payments, 'LN-REC-REPLAY', 3000);
  (payments as any).paystackProvider.createRefund = async () => ({
    status: true,
    data: { id: 91, status: 'processed' },
  });
  const created = await payments.initiateRefund({
    paymentReference: 'LN-REC-REPLAY',
    idempotencyKey: 'rec-replay',
  });
  // Force payment to refunded as if webhook completed accounting.
  (payments as any).transactions.set(
    'LN-REC-REPLAY',
    Object.freeze({
      ...(payments as any).transactions.get('LN-REC-REPLAY'),
      status: 'refunded',
      updatedAt: new Date().toISOString(),
    }),
  );
  (payments as any).storeRefund(
    Object.freeze({
      ...created,
      status: 'succeeded',
      updatedAt: new Date().toISOString(),
    }),
  );

  const replay = await payments.initiateRefund({
    paymentReference: 'LN-REC-REPLAY',
    idempotencyKey: 'rec-replay',
  });
  assert.equal(replay.refundReference, created.refundReference);
  assert.equal(replay.status, 'succeeded');
});

test('incomplete Prisma injection fails closed instead of memory fallback', async () => {
  const payments = new PaymentService(undefined, { paymentRefund: {} } as any);
  await assert.rejects(
    () =>
      payments.initiateRefund({
        paymentReference: 'LN-ANY',
        idempotencyKey: 'fail-closed',
      }),
    /Authoritative refund persistence is unavailable|Service unavailable/i,
  );
});

test('listUnresolvedRefunds surfaces claimed ambiguous submissions', async () => {
  const payments = new PaymentService();
  await payIntent(payments, 'LN-REC-LIST', 2500);
  (payments as any).paystackProvider.createRefund = async () => {
    throw new Error('timed out');
  };
  await payments.initiateRefund({
    paymentReference: 'LN-REC-LIST',
    idempotencyKey: 'rec-list',
    amount: 1000,
  });
  const unresolved = await payments.listUnresolvedRefunds();
  assert.ok(unresolved.some((refund) => refund.paymentReference === 'LN-REC-LIST'));
});
