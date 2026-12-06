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

function signKorapay(payload: Record<string, unknown>, secret = process.env.KORAPAY_SECRET_KEY!) {
  const material = JSON.stringify(payload.data);
  return createHmac('sha256', secret).update(material).digest('hex');
}

function signPaystack(payload: Record<string, unknown>, secret = process.env.PAYSTACK_SECRET_KEY!) {
  return createHmac('sha512', secret).update(JSON.stringify(payload)).digest('hex');
}

test('refreshPaymentStatus refuses amount, currency, and reference mismatches before settlement', async () => {
  const payments = new PaymentService();
  const local = payments.initializeTransaction({
    amount: 1500,
    provider: 'paystack',
    purpose: 'order',
    currency: 'NGN',
    recipientType: 'store',
    recipientId: 'store-1',
  });

  (payments as any).paystackProvider = {
    verifyTransaction: async () => ({
      status: true,
      data: {
        status: 'success',
        reference: local.reference,
        amount: 999999,
        currency: 'NGN',
      },
    }),
  };

  const amountMismatch = await payments.refreshPaymentStatus(local.reference);
  assert.equal(amountMismatch.transaction?.status, 'initialized');
  assert.equal(amountMismatch.walletCredited, false);
  assert.equal(amountMismatch.reason, 'provider_amount_mismatch');

  (payments as any).paystackProvider = {
    verifyTransaction: async () => ({
      status: true,
      data: {
        status: 'success',
        reference: local.reference,
        amount: 150000,
        currency: 'USD',
      },
    }),
  };
  const currencyMismatch = await payments.refreshPaymentStatus(local.reference);
  assert.equal(currencyMismatch.reason, 'provider_currency_mismatch');
  assert.equal(currencyMismatch.transaction?.status, 'initialized');

  (payments as any).paystackProvider = {
    verifyTransaction: async () => ({
      status: true,
      data: {
        status: 'success',
        reference: 'other-reference',
        amount: 150000,
        currency: 'NGN',
      },
    }),
  };
  const referenceMismatch = await payments.refreshPaymentStatus(local.reference);
  assert.equal(referenceMismatch.reason, 'provider_reference_mismatch');
  assert.equal(payments.getTransaction(local.reference)?.status, 'initialized');
});

test('refreshPaymentStatus fails closed when verification fields are missing', async () => {
  const payments = new PaymentService();
  const local = payments.initializeTransaction({
    amount: 1500,
    provider: 'paystack',
    purpose: 'order',
    currency: 'NGN',
    recipientType: 'store',
    recipientId: 'store-1',
  });

  (payments as any).paystackProvider = {
    verifyTransaction: async () => ({
      status: true,
      data: {
        status: 'success',
        amount: 150000,
        currency: 'NGN',
      },
    }),
  };
  assert.equal((await payments.refreshPaymentStatus(local.reference)).reason, 'provider_reference_missing');

  (payments as any).paystackProvider = {
    verifyTransaction: async () => ({
      status: true,
      data: {
        status: 'success',
        reference: local.reference,
        amount: 150000,
      },
    }),
  };
  assert.equal((await payments.refreshPaymentStatus(local.reference)).reason, 'provider_currency_missing');

  (payments as any).paystackProvider = {
    verifyTransaction: async () => ({
      status: true,
      data: {
        status: 'success',
        reference: local.reference,
        currency: 'NGN',
      },
    }),
  };
  assert.equal((await payments.refreshPaymentStatus(local.reference)).reason, 'provider_amount_missing');
  assert.equal(payments.getTransaction(local.reference)?.status, 'initialized');
});

test('refreshPaymentStatus settles only when Paystack subunits match the local amount', async () => {
  const payments = new PaymentService();
  const local = payments.initializeTransaction({
    amount: 1500,
    provider: 'paystack',
    purpose: 'order',
    currency: 'NGN',
    recipientType: 'store',
    recipientId: 'store-1',
  });

  (payments as any).paystackProvider = {
    verifyTransaction: async () => ({
      status: true,
      data: {
        status: 'success',
        reference: local.reference,
        amount: 150000,
        currency: 'NGN',
      },
    }),
  };

  const refreshed = await payments.refreshPaymentStatus(local.reference);
  assert.equal(refreshed.reason, 'paid');
  assert.equal(refreshed.transaction?.status, 'paid');
  assert.equal(payments.getTransaction(local.reference)?.status, 'paid');
});

test('refreshPaymentStatus settles Korapay major-unit amounts and rejects mismatches', async () => {
  const payments = new PaymentService();
  const local = payments.initializeTransaction({
    amount: 2500,
    provider: 'korapay',
    purpose: 'order',
    currency: 'NGN',
    recipientType: 'store',
    recipientId: 'store-1',
  });

  (payments as any).korapayProvider = {
    verifyTransaction: async () => ({
      status: true,
      data: {
        status: 'success',
        reference: local.reference,
        amount: 9999,
        currency: 'NGN',
      },
    }),
  };
  assert.equal((await payments.refreshPaymentStatus(local.reference)).reason, 'provider_amount_mismatch');

  (payments as any).korapayProvider = {
    verifyTransaction: async () => ({
      status: true,
      data: {
        status: 'success',
        reference: local.reference,
        amount: 2500,
        currency: 'NGN',
      },
    }),
  };
  const refreshed = await payments.refreshPaymentStatus(local.reference);
  assert.equal(refreshed.reason, 'paid');
  assert.equal(payments.getTransaction(local.reference)?.status, 'paid');
});

test('paid webhooks refuse settlement on amount or currency mismatch', async () => {
  const payments = new PaymentService();
  const local = payments.initializeTransaction({
    amount: 1500,
    provider: 'paystack',
    purpose: 'order',
    currency: 'NGN',
    recipientType: 'store',
    recipientId: 'store-1',
  });

  const payload = {
    event: 'charge.success',
    data: {
      reference: local.reference,
      status: 'success',
      amount: 999999,
      currency: 'NGN',
    },
  };
  const rejected = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-amount-mismatch',
    event: 'charge.success',
    reference: local.reference,
    status: 'success',
    payload,
    signature: signPaystack(payload),
    headers: { 'x-paystack-signature': signPaystack(payload) },
  });
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.reason, 'provider_amount_mismatch');
  assert.equal(payments.getTransaction(local.reference)?.status, 'initialized');

  const currencyPayload = {
    event: 'charge.success',
    data: {
      reference: local.reference,
      status: 'success',
      amount: 150000,
      currency: 'USD',
    },
  };
  const currencyRejected = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-currency-mismatch',
    event: 'charge.success',
    reference: local.reference,
    status: 'success',
    payload: currencyPayload,
    signature: signPaystack(currencyPayload),
    headers: { 'x-paystack-signature': signPaystack(currencyPayload) },
  });
  assert.equal(currencyRejected.reason, 'provider_currency_mismatch');
  assert.equal(payments.getTransaction(local.reference)?.status, 'initialized');
});

test('Korapay webhook HMAC uses merchant secret and rejects missing amount before settle', async () => {
  const payments = new PaymentService();
  const local = payments.initializeTransaction({
    amount: 1800,
    provider: 'korapay',
    purpose: 'order',
    currency: 'NGN',
    recipientType: 'store',
    recipientId: 'store-1',
  });

  const incomplete = {
    event: 'charge.success',
    data: {
      reference: local.reference,
      status: 'success',
      currency: 'NGN',
    },
  };
  const incompleteSig = signKorapay(incomplete);
  const rejected = await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-kora-missing-amount',
    event: 'charge.success',
    reference: local.reference,
    status: 'success',
    payload: incomplete,
    rawPayload: Buffer.from(JSON.stringify(incomplete), 'utf8'),
    signature: incompleteSig,
    headers: { 'x-korapay-signature': incompleteSig },
  });
  assert.equal(rejected.accepted, false);
  assert.equal(rejected.reason, 'provider_amount_missing');
  assert.equal(payments.getTransaction(local.reference)?.status, 'initialized');

  const complete = {
    event: 'charge.success',
    data: {
      reference: local.reference,
      status: 'success',
      amount: 1800,
      currency: 'NGN',
    },
  };
  const completeSig = signKorapay(complete);
  const accepted = await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-kora-ok',
    event: 'charge.success',
    reference: local.reference,
    status: 'success',
    payload: complete,
    rawPayload: Buffer.from(JSON.stringify(complete), 'utf8'),
    signature: completeSig,
    headers: { 'x-korapay-signature': completeSig },
  });
  assert.equal(accepted.accepted, true);
  assert.equal(payments.getTransaction(local.reference)?.status, 'paid');
});
