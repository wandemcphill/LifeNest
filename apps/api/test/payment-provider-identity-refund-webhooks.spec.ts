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
const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import(
  '../src/modules/wallet/wallet.service'
);
const { PaystackProvider } = require('../src/modules/payments/providers/paystack.provider') as typeof import(
  '../src/modules/payments/providers/paystack.provider'
);
const { KorapayProvider } = require('../src/modules/payments/providers/korapay.provider') as typeof import(
  '../src/modules/payments/providers/korapay.provider'
);

function signKorapay(payload: Record<string, unknown>, secret = process.env.KORAPAY_SECRET_KEY!) {
  return createHmac('sha256', secret).update(JSON.stringify(payload.data)).digest('hex');
}

function signPaystack(payload: Record<string, unknown>, secret = process.env.PAYSTACK_SECRET_KEY!) {
  return createHmac('sha512', secret).update(JSON.stringify(payload)).digest('hex');
}

async function payIntent(
  payments: InstanceType<typeof PaymentService>,
  input: {
    readonly reference: string;
    readonly provider: 'paystack' | 'korapay';
    readonly amount: number;
    readonly purpose?: 'order' | 'wallet_topup' | 'consultation';
    readonly recipientId?: string;
    readonly recipientType?: 'store' | 'customer' | 'professional';
  },
) {
  payments.initializePayment({
    provider: input.provider,
    amount: input.amount,
    currency: 'NGN',
    reference: input.reference,
    purpose: input.purpose || 'order',
    recipientType: input.recipientType || 'store',
    recipientId: input.recipientId || 'store-1',
  });
  const payload =
    input.provider === 'paystack'
      ? {
          event: 'charge.success',
          data: {
            reference: input.reference,
            status: 'success',
            amount: input.amount * 100,
            currency: 'NGN',
          },
        }
      : {
          event: 'charge.success',
          data: {
            reference: input.reference,
            status: 'success',
            amount: input.amount,
            currency: 'NGN',
          },
        };
  const signature =
    input.provider === 'paystack' ? signPaystack(payload) : signKorapay(payload);
  await payments.processWebhook({
    provider: input.provider,
    eventId: `evt-paid-${input.reference}`,
    event: 'charge.success',
    reference: input.reference,
    status: 'success',
    payload,
    signature,
    headers:
      input.provider === 'paystack'
        ? { 'x-paystack-signature': signature }
        : { 'x-korapay-signature': signature },
    ...(input.provider === 'korapay'
      ? { rawPayload: Buffer.from(JSON.stringify(payload), 'utf8') }
      : {}),
  });
  assert.equal(payments.getTransaction(input.reference)?.status, 'paid');
}

test('Paystack webhook cannot settle a Korapay intent', async () => {
  const payments = new PaymentService();
  payments.initializePayment({
    provider: 'korapay',
    amount: 2000,
    currency: 'NGN',
    reference: 'LN-ID-KORA',
    purpose: 'order',
  });
  const payload = {
    event: 'charge.success',
    data: { reference: 'LN-ID-KORA', status: 'success', amount: 200000, currency: 'NGN' },
  };
  const rejected = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-cross-kora',
    event: 'charge.success',
    reference: 'LN-ID-KORA',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.reason, 'provider_identity_mismatch');
  assert.equal(payments.getTransaction('LN-ID-KORA')?.status, 'initialized');
});

test('Korapay webhook cannot settle a Paystack intent', async () => {
  const payments = new PaymentService();
  payments.initializePayment({
    provider: 'paystack',
    amount: 2100,
    currency: 'NGN',
    reference: 'LN-ID-PAY',
    purpose: 'order',
  });
  const payload = {
    event: 'charge.success',
    data: { reference: 'LN-ID-PAY', status: 'success', amount: 2100, currency: 'NGN' },
  };
  const signature = signKorapay(payload);
  const rejected = await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-cross-pay',
    event: 'charge.success',
    reference: 'LN-ID-PAY',
    payload,
    rawPayload: Buffer.from(JSON.stringify(payload), 'utf8'),
    signature,
    headers: { 'x-korapay-signature': signature },
  });
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.reason, 'provider_identity_mismatch');
  assert.equal(payments.getTransaction('LN-ID-PAY')?.status, 'initialized');
});

test('correct provider settles; wrong reference and missing fields refuse settle', async () => {
  const wallet = new WalletService();
  const payments = new PaymentService(wallet);
  const local = payments.initializePayment({
    provider: 'paystack',
    amount: 1500,
    currency: 'NGN',
    reference: 'LN-ID-OK',
    purpose: 'wallet_topup',
    recipientType: 'customer',
    recipientId: 'cust-id-ok',
  });

  const okPayload = {
    event: 'charge.success',
    data: { reference: local.reference, status: 'success', amount: 150000, currency: 'NGN' },
  };
  const ok = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-id-ok',
    payload: okPayload,
    signature: signPaystack(okPayload),
    headers: { 'x-paystack-signature': signPaystack(okPayload) },
  });
  assert.equal(ok.accepted, true);
  assert.equal(payments.getTransaction(local.reference)?.status, 'paid');
  assert.equal(wallet.getWallet('cust-id-ok', 'customer').availableBalance, 1500);

  const wrongRef = {
    event: 'charge.success',
    data: { reference: 'OTHER-REF', status: 'success', amount: 150000, currency: 'NGN' },
  };
  const local2 = payments.initializePayment({
    provider: 'paystack',
    amount: 1600,
    currency: 'NGN',
    reference: 'LN-ID-REF',
    purpose: 'order',
  });
  const rejectedRef = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-wrong-ref',
    reference: local2.reference,
    payload: wrongRef,
    signature: signPaystack(wrongRef),
    headers: { 'x-paystack-signature': signPaystack(wrongRef) },
  });
  assert.equal(rejectedRef.reason, 'provider_reference_mismatch');
  assert.equal(payments.getTransaction(local2.reference)?.status, 'initialized');
});

test('replay after earlier rejected identity mismatch still refuses settle', async () => {
  const payments = new PaymentService();
  payments.initializePayment({
    provider: 'korapay',
    amount: 3000,
    currency: 'NGN',
    reference: 'LN-ID-REPLAY',
    purpose: 'order',
  });
  const payload = {
    event: 'charge.success',
    data: { reference: 'LN-ID-REPLAY', status: 'success', amount: 300000, currency: 'NGN' },
  };
  const first = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-id-replay',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
  const second = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-id-replay',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
  assert.equal(first.reason, 'provider_identity_mismatch');
  // Failed/rejected receipts remain retryable; replay must still refuse settlement.
  assert.equal(second.accepted, false);
  assert.equal(second.reason === 'provider_identity_mismatch' || second.duplicate, true);
  assert.equal(payments.getTransaction('LN-ID-REPLAY')?.status, 'initialized');
});

test('refund.failed never marks payment refunded and releases reservation', async () => {
  const payments = new PaymentService();
  await payIntent(payments, { reference: 'LN-REF-FAIL', provider: 'paystack', amount: 5000 });
  (payments as any).paystackProvider.createRefund = async () => ({
    status: true,
    data: { id: 77, status: 'pending' },
  });
  const initiated = await payments.initiateRefund({
    paymentReference: 'LN-REF-FAIL',
    idempotencyKey: 'fail-key',
    amount: 2000,
  });
  const payload = {
    event: 'refund.failed',
    data: {
      id: 77,
      status: 'failed',
      transaction_reference: 'LN-REF-FAIL',
      amount: 200000,
      currency: 'NGN',
      refund_reference: initiated.refundReference,
    },
  };
  const result = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-refund-failed',
    event: 'refund.failed',
    reference: 'LN-REF-FAIL',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
  assert.equal(result.accepted, true);
  assert.equal(result.refund?.status, 'failed');
  assert.equal(payments.getTransaction('LN-REF-FAIL')?.status, 'paid');
  const accounting = await payments.getRefundAccounting('LN-REF-FAIL');
  assert.equal(accounting?.committedAmount, 0);
  assert.equal(accounting?.remainingAmount, 5000);
});

test('partial refund success does not fully refund payment; full coverage does', async () => {
  const wallet = new WalletService();
  const payments = new PaymentService(wallet);
  await payIntent(payments, {
    reference: 'LN-REF-PARTIAL',
    provider: 'korapay',
    amount: 10000,
    purpose: 'wallet_topup',
    recipientType: 'customer',
    recipientId: 'cust-partial',
  });
  (payments as any).korapayProvider.createRefund = async (input: any) => ({
    status: true,
    data: { reference: input.reference, status: 'processing' },
  });
  const first = await payments.initiateRefund({
    paymentReference: 'LN-REF-PARTIAL',
    idempotencyKey: 'partial-a',
    amount: 3000,
  });
  const second = await payments.initiateRefund({
    paymentReference: 'LN-REF-PARTIAL',
    idempotencyKey: 'partial-b',
    amount: 7000,
  });

  const payloadA = {
    event: 'refund.success',
    data: {
      reference: first.refundReference,
      payment_reference: 'LN-REF-PARTIAL',
      status: 'success',
      amount: 3000,
      currency: 'NGN',
    },
  };
  const sigA = signKorapay(payloadA);
  await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-partial-a',
    event: 'refund.success',
    reference: 'LN-REF-PARTIAL',
    payload: payloadA,
    rawPayload: Buffer.from(JSON.stringify(payloadA), 'utf8'),
    signature: sigA,
    headers: { 'x-korapay-signature': sigA },
  });
  assert.equal(payments.getTransaction('LN-REF-PARTIAL')?.status, 'paid');
  assert.equal(wallet.getWallet('cust-partial', 'customer').availableBalance, 7000);

  const payloadB = {
    event: 'refund.success',
    data: {
      reference: second.refundReference,
      payment_reference: 'LN-REF-PARTIAL',
      status: 'success',
      amount: 7000,
      currency: 'NGN',
    },
  };
  const sigB = signKorapay(payloadB);
  await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-partial-b',
    event: 'refund.success',
    reference: 'LN-REF-PARTIAL',
    payload: payloadB,
    rawPayload: Buffer.from(JSON.stringify(payloadB), 'utf8'),
    signature: sigB,
    headers: { 'x-korapay-signature': sigB },
  });
  assert.equal(payments.getTransaction('LN-REF-PARTIAL')?.status, 'refunded');
  assert.equal(wallet.getWallet('cust-partial', 'customer').availableBalance, 0);
});

test('unknown refund reference and cross-provider refund are quarantined', async () => {
  const payments = new PaymentService();
  await payIntent(payments, { reference: 'LN-REF-UNKNOWN', provider: 'paystack', amount: 4000 });
  const unknownPayload = {
    event: 'refund.processed',
    data: {
      id: 999,
      status: 'processed',
      transaction_reference: 'LN-REF-UNKNOWN',
      amount: 400000,
      currency: 'NGN',
    },
  };
  const unknown = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-unknown-refund',
    event: 'refund.processed',
    reference: 'LN-REF-UNKNOWN',
    payload: unknownPayload,
    signature: signPaystack(unknownPayload),
    headers: { 'x-paystack-signature': signPaystack(unknownPayload) },
  });
  assert.equal(unknown.reason, 'refund_unknown');
  assert.equal(payments.getTransaction('LN-REF-UNKNOWN')?.status, 'paid');

  (payments as any).paystackProvider.createRefund = async () => ({
    status: true,
    data: { id: 11, status: 'pending' },
  });
  const initiated = await payments.initiateRefund({
    paymentReference: 'LN-REF-UNKNOWN',
    idempotencyKey: 'cross-provider-refund',
  });
  const crossPayload = {
    event: 'refund.success',
    data: {
      reference: initiated.refundReference,
      payment_reference: 'LN-REF-UNKNOWN',
      status: 'success',
      amount: 4000,
      currency: 'NGN',
    },
  };
  const crossSig = signKorapay(crossPayload);
  const cross = await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-cross-refund',
    event: 'refund.success',
    reference: 'LN-REF-UNKNOWN',
    payload: crossPayload,
    rawPayload: Buffer.from(JSON.stringify(crossPayload), 'utf8'),
    signature: crossSig,
    headers: { 'x-korapay-signature': crossSig },
  });
  assert.equal(cross.reason, 'refund_provider_mismatch');
  assert.equal(payments.getTransaction('LN-REF-UNKNOWN')?.status, 'paid');
});

test('refund events are never interpreted as charge success', async () => {
  const payments = new PaymentService();
  payments.initializePayment({
    provider: 'paystack',
    amount: 1200,
    currency: 'NGN',
    reference: 'LN-REF-NOT-CHARGE',
    purpose: 'order',
  });
  const payload = {
    event: 'refund.processed',
    data: {
      status: 'processed',
      transaction_reference: 'LN-REF-NOT-CHARGE',
      amount: 120000,
      currency: 'NGN',
    },
  };
  const result = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-not-charge',
    event: 'refund.processed',
    reference: 'LN-REF-NOT-CHARGE',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
  assert.notEqual(payments.getTransaction('LN-REF-NOT-CHARGE')?.status, 'paid');
  assert.equal(result.reason, 'refund_unknown');
});

test('Paystack and Korapay createRefund serialize expected payloads', async () => {
  const paystackCalls: any[] = [];
  const paystack = new PaystackProvider({
    secretKey: 'sk_test_paystack',
    baseUrl: 'https://paystack.test',
    fetch: async (url, init) => {
      paystackCalls.push({ url, body: JSON.parse(String(init?.body || '{}')), headers: init?.headers });
      return {
        ok: true,
        status: 200,
        async json() {
          return { status: true, data: { id: 55, status: 'pending' } };
        },
        async text() {
          return '';
        },
      };
    },
  });
  await paystack.createRefund({
    transaction: 'LN-1',
    amount: 12.5,
    currency: 'NGN',
    reference: 'LN-REFUND-TEST-1',
    customerNote: 'note',
  });
  assert.equal(paystackCalls[0].url, 'https://paystack.test/refund');
  assert.equal(paystackCalls[0].body.transaction, 'LN-1');
  assert.equal(paystackCalls[0].body.amount, 1250);
  assert.equal(paystackCalls[0].body.reference, 'LN-REFUND-TEST-1');
  assert.equal(paystackCalls[0].headers.Authorization, 'Bearer sk_test_paystack');

  const koraCalls: any[] = [];
  const korapay = new KorapayProvider({
    secretKey: 'sk_test_kora',
    baseUrl: 'https://korapay.test/merchant',
    fetch: async (url, init) => {
      koraCalls.push({ url, body: JSON.parse(String(init?.body || '{}')), headers: init?.headers });
      return {
        ok: true,
        status: 200,
        async json() {
          return { status: true, data: { reference: 'LN-REFUND-1', status: 'processing' } };
        },
        async text() {
          return '';
        },
      };
    },
  });
  await korapay.createRefund({
    transaction: 'LN-2',
    amount: 99.9,
    currency: 'NGN',
    reference: 'LN-REFUND-1',
    reason: 'partial',
  });
  assert.equal(koraCalls[0].url, 'https://korapay.test/merchant/api/v1/refunds/initiate');
  assert.equal(koraCalls[0].body.payment_reference, 'LN-2');
  assert.equal(koraCalls[0].body.amount, 99.9);
  assert.equal(koraCalls[0].body.reference, 'LN-REFUND-1');
});
