import assert from 'node:assert/strict';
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

const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);
installSignedPaymentWebhooks(PaymentService);

const { createHmac } = require('node:crypto') as typeof import('node:crypto');

function webhookMaterial(provider: string, payload: any) {
  if (provider === 'korapay') {
    let record = payload;
    if (Buffer.isBuffer(payload) || typeof payload === 'string') {
      record = JSON.parse(Buffer.isBuffer(payload) ? payload.toString('utf8') : payload);
    }
    if (!record || typeof record.data !== 'object' || !record.data || Array.isArray(record.data)) {
      throw new Error('Korapay webhook fixture requires a data object');
    }
    return JSON.stringify(record.data);
  }
  if (Buffer.isBuffer(payload) || typeof payload === 'string') {
    return payload;
  }
  return JSON.stringify(payload ?? {});
}

function signPaymentWebhook(input: any) {
  if (!input || input.allowUnsigned) {
    if (!input) return input;
    const { allowUnsigned, ...rest } = input;
    return rest;
  }
  if (input.signature) return input;
  const provider = input.provider || 'paystack';
  const payload = input.rawPayload ?? input.payload ?? {};
  const secret =
    input.secret ||
    (provider === 'korapay'
      ? process.env.KORAPAY_SECRET_KEY ||
        process.env.KORA_SECRET_KEY ||
        process.env.KORAPAY_WEBHOOK_SECRET
      : process.env.PAYSTACK_SECRET_KEY);
  if (!secret) return input;
  const signature = createHmac(provider === 'korapay' ? 'sha256' : 'sha512', secret)
    .update(webhookMaterial(provider, payload))
    .digest('hex');
  const header = provider === 'korapay' ? 'x-korapay-signature' : 'x-paystack-signature';
  return { ...input, signature, headers: { ...(input.headers || {}), [header]: signature } };
}

function installSignedPaymentWebhooks(service: { prototype: { processWebhook: Function } }) {
  if (!process.env.PAYSTACK_SECRET_KEY) {
    process.env.PAYSTACK_SECRET_KEY = 'test-paystack-secret-key';
  }
  if (!process.env.PAYSTACK_WEBHOOK_SECRET) {
    process.env.PAYSTACK_WEBHOOK_SECRET = 'whsec_test_paystack_webhook_secret';
  }
  if (
    !process.env.KORAPAY_SECRET_KEY &&
    !process.env.KORA_SECRET_KEY &&
    !process.env.KORAPAY_WEBHOOK_SECRET
  ) {
    process.env.KORAPAY_SECRET_KEY = 'test-korapay-merchant-secret';
  }
  const original = service.prototype.processWebhook;
  const wrapped = async function (this: unknown, input: any) {
    return original.call(this, signPaymentWebhook(input));
  };
  service.prototype.processWebhook = wrapped;
}

async function paidPayment(
  payments: InstanceType<typeof PaymentService>,
  input: {
    readonly reference: string;
    readonly provider: 'paystack' | 'korapay';
    readonly amount: number;
  },
) {
  payments.initializePayment({
    provider: input.provider,
    amount: input.amount,
    currency: 'NGN',
    reference: input.reference,
    purpose: 'order',
    recipientType: 'storefront',
    recipientId: 'store-1',
  });

  await payments.processWebhook({
    provider: input.provider,
    eventId: `evt-paid-${input.reference}`,
    payload: {
      event: 'charge.success',
      data: {
        reference: input.reference,
        status: 'success',
        amount: input.provider === 'paystack' ? input.amount * 100 : input.amount,
        currency: 'NGN',
      },
    },
  });

  assert.equal(payments.getTransaction(input.reference)?.status, 'paid');
}

test('admin refund orchestration is idempotent and tracks durable references', async () => {
  const payments = new PaymentService();
  const calls: any[] = [];
  await paidPayment(payments, {
    reference: 'LN-REFUND-ORCH-1',
    provider: 'paystack',
    amount: 5000,
  });

  (payments as any).paystackProvider.createRefund = async (input: any) => {
    calls.push(input);
    return {
      status: true,
      message: 'Refund has been queued for processing',
      data: { id: 991, status: 'pending', transaction: input.transaction, amount: 500000 },
    };
  };

  const first = await payments.initiateRefund({
    paymentReference: 'LN-REFUND-ORCH-1',
    idempotencyKey: 'refund-key-1',
    reason: 'customer request',
    requestedByUserId: 'admin-1',
  });
  const second = await payments.initiateRefund({
    paymentReference: 'LN-REFUND-ORCH-1',
    idempotencyKey: 'refund-key-1',
    reason: 'customer request',
  });

  assert.equal(calls.length, 1);
  assert.equal(first.refundReference, second.refundReference);
  assert.equal(first.idempotencyKey, 'refund-key-1');
  assert.equal(first.status, 'processing');
  assert.equal(first.amount, 5000);
  assert.equal(first.providerRefundId, '991');
  assert.equal(first.paymentReference, 'LN-REFUND-ORCH-1');
  assert.match(first.refundReference, /^LN-REFUND-/);

  const loaded = await payments.getRefundResolved(first.refundReference);
  assert.equal(loaded?.id, first.id);
  assert.equal(payments.listRefunds({ paymentReference: 'LN-REFUND-ORCH-1' }).length, 1);
});

test('partial refunds reserve remaining balance and reject over-refunds', async () => {
  const payments = new PaymentService();
  await paidPayment(payments, {
    reference: 'LN-REFUND-ORCH-PARTIAL',
    provider: 'korapay',
    amount: 10000,
  });

  (payments as any).korapayProvider.createRefund = async (input: any) => ({
    status: true,
    data: { reference: input.reference, status: 'processing', amount: input.amount },
  });

  const first = await payments.initiateRefund({
    paymentReference: 'LN-REFUND-ORCH-PARTIAL',
    idempotencyKey: 'partial-1',
    amount: 4000,
  });
  assert.equal(first.amount, 4000);
  assert.equal(first.status, 'processing');

  const accountingAfterFirst = await payments.getRefundAccounting('LN-REFUND-ORCH-PARTIAL');
  assert.equal(accountingAfterFirst?.committedAmount, 4000);
  assert.equal(accountingAfterFirst?.remainingAmount, 6000);

  const second = await payments.initiateRefund({
    paymentReference: 'LN-REFUND-ORCH-PARTIAL',
    idempotencyKey: 'partial-2',
    amount: 6000,
  });
  assert.equal(second.amount, 6000);

  await assert.rejects(
    () =>
      payments.initiateRefund({
        paymentReference: 'LN-REFUND-ORCH-PARTIAL',
        idempotencyKey: 'partial-3',
        amount: 1,
      }),
    /exceeds remaining refundable balance/,
  );

  const accounting = await payments.getRefundAccounting('LN-REFUND-ORCH-PARTIAL');
  assert.equal(accounting?.committedAmount, 10000);
  assert.equal(accounting?.remainingAmount, 0);
  assert.equal(accounting?.pendingAmount, 10000);
  assert.equal(accounting?.refunds.length, 2);
});

test('provider rejection marks refund failed without changing payment status', async () => {
  const payments = new PaymentService();
  await paidPayment(payments, {
    reference: 'LN-REFUND-ORCH-FAIL',
    provider: 'paystack',
    amount: 2500,
  });

  (payments as any).paystackProvider.createRefund = async () => ({
    status: false,
    message: 'Transaction cannot be refunded',
  });

  const refund = await payments.initiateRefund({
    paymentReference: 'LN-REFUND-ORCH-FAIL',
    idempotencyKey: 'fail-1',
  });

  assert.equal(refund.status, 'failed');
  assert.equal(refund.failureReason, 'Transaction cannot be refunded');
  assert.equal(payments.getTransaction('LN-REFUND-ORCH-FAIL')?.status, 'paid');

  const accounting = await payments.getRefundAccounting('LN-REFUND-ORCH-FAIL');
  assert.equal(accounting?.committedAmount, 0);
  assert.equal(accounting?.remainingAmount, 2500);
});

test('non-paid payments cannot start refunds', async () => {
  const payments = new PaymentService();
  payments.initializePayment({
    provider: 'paystack',
    amount: 1500,
    currency: 'NGN',
    reference: 'LN-REFUND-ORCH-PENDING',
    purpose: 'order',
  });

  await assert.rejects(
    () =>
      payments.initiateRefund({
        paymentReference: 'LN-REFUND-ORCH-PENDING',
        idempotencyKey: 'pending-1',
      }),
    /not refundable from status initialized/,
  );
});

test('idempotency key with different amount conflicts', async () => {
  const payments = new PaymentService();
  await paidPayment(payments, {
    reference: 'LN-REFUND-ORCH-CONFLICT',
    provider: 'paystack',
    amount: 5000,
  });
  (payments as any).paystackProvider.createRefund = async () => ({
    status: true,
    data: { id: 1, status: 'pending' },
  });
  await payments.initiateRefund({
    paymentReference: 'LN-REFUND-ORCH-CONFLICT',
    idempotencyKey: 'conflict-key',
    amount: 1000,
  });
  await assert.rejects(
    () =>
      payments.initiateRefund({
        paymentReference: 'LN-REFUND-ORCH-CONFLICT',
        idempotencyKey: 'conflict-key',
        amount: 2000,
      }),
    /Idempotency key conflict/,
  );
});

test('ambiguous provider timeout keeps reservation without failed status', async () => {
  const payments = new PaymentService();
  await paidPayment(payments, {
    reference: 'LN-REFUND-ORCH-TIMEOUT',
    provider: 'paystack',
    amount: 3000,
  });
  let calls = 0;
  (payments as any).paystackProvider.createRefund = async () => {
    calls += 1;
    throw new Error('network timeout talking to provider');
  };
  const first = await payments.initiateRefund({
    paymentReference: 'LN-REFUND-ORCH-TIMEOUT',
    idempotencyKey: 'timeout-key',
    amount: 1000,
  });
  assert.equal(first.status, 'processing');
  assert.equal(first.failureReason, 'provider_response_ambiguous');
  const second = await payments.initiateRefund({
    paymentReference: 'LN-REFUND-ORCH-TIMEOUT',
    idempotencyKey: 'timeout-key',
    amount: 1000,
  });
  assert.equal(second.refundReference, first.refundReference);
  assert.equal(calls, 1);
});
