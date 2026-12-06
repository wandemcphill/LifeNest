import assert from 'node:assert/strict';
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

const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);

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
