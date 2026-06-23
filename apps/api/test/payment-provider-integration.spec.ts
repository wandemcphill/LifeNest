import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';
import { KorapayProvider } from '../src/modules/payments/providers/korapay.provider';
import { PaystackProvider } from '../src/modules/payments/providers/paystack.provider';

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  SetMetadata: () => () => undefined,
  Global: () => () => undefined,
  Inject: () => () => undefined,
  Injectable: () => () => undefined,
  Module: () => () => undefined,
  Optional: () => () => undefined,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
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
const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import(
  '../src/modules/wallet/wallet.service'
);

test('Paystack live initialization calls provider API with subunit amount and bearer auth', async () => {
  const calls: any[] = [];
  const provider = new PaystackProvider({
    secretKey: 'sk_test_paystack',
    baseUrl: 'https://paystack.test',
    fetch: async (url, init) => {
      calls.push({ url, init, body: JSON.parse(String(init.body || '{}')) });
      return jsonResponse({
        status: true,
        message: 'Authorization URL created',
        data: {
          authorization_url: 'https://checkout.paystack.test/auth',
          access_code: 'access-code',
          reference: 'paystack-provider-ref',
        },
      });
    },
  });

  const result = await provider.initializeTransactionLive({
    amount: 1234.56,
    currency: 'NGN',
    reference: 'LN-PAYSTACK-1',
    email: 'patient@example.test',
    callbackUrl: 'https://api.example.test/callback',
    metadata: { purpose: 'wallet_topup' },
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://paystack.test/transaction/initialize');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer sk_test_paystack');
  assert.equal(calls[0].body.amount, 123456);
  assert.equal(calls[0].body.reference, 'LN-PAYSTACK-1');
  assert.equal(calls[0].body.email, 'patient@example.test');
  assert.equal(result.authorizationUrl, 'https://checkout.paystack.test/auth');
  assert.equal(result.providerExecution, 'live');
});

test('Korapay live initialization calls provider API with customer and notification URL', async () => {
  const calls: any[] = [];
  const provider = new KorapayProvider({
    secretKey: 'sk_test_kora',
    baseUrl: 'https://kora.test/merchant',
    fetch: async (url, init) => {
      calls.push({ url, init, body: JSON.parse(String(init.body || '{}')) });
      return jsonResponse({
        status: true,
        message: 'Charge created successfully',
        data: {
          checkout_url: 'https://checkout.kora.test/LN-KORA-1/pay',
          reference: 'LN-KORA-1',
        },
      });
    },
  });

  const result = await provider.initializeTransactionLive({
    amount: 5000,
    currency: 'NGN',
    reference: 'LN-KORA-1',
    email: 'patient@example.test',
    callbackUrl: 'https://api.example.test/payments/callback',
    webhookUrl: 'https://api.example.test/payments/webhooks/korapay',
    metadata: { purpose: 'consultation', unsafe_nested: { dropped: true } },
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://kora.test/merchant/api/v1/charges/initialize');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer sk_test_kora');
  assert.equal(calls[0].body.amount, 5000);
  assert.equal(calls[0].body.customer.email, 'patient@example.test');
  assert.equal(calls[0].body.notification_url, 'https://api.example.test/payments/webhooks/korapay');
  assert.deepEqual(calls[0].body.metadata, { purpose: 'consultation' });
  assert.equal(result.checkoutUrl, 'https://checkout.kora.test/LN-KORA-1/pay');
  assert.equal(result.providerExecution, 'live');
});

test('Korapay disburse posts a bank transfer with idempotency reference, subunit-safe amount and bearer auth', async () => {
  const calls: any[] = [];
  const provider = new KorapayProvider({
    secretKey: 'sk_test_kora',
    baseUrl: 'https://kora.test/merchant',
    fetch: async (url, init) => {
      calls.push({ url, init, body: JSON.parse(String(init.body || '{}')) });
      return jsonResponse({
        status: true,
        message: 'Disbursement queued successfully',
        data: { reference: 'payout:wp-1', status: 'success' },
      });
    },
  });

  const result = await provider.disburse({
    amount: 4200,
    currency: 'ngn',
    reference: 'payout:wp-1',
    narration: 'LifeNest creator payout',
    accountNumber: '0123456789',
    bankCode: '058',
    accountName: 'Ada Creator',
    email: 'ada@example.test',
  });

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://kora.test/merchant/api/v1/transactions/disburse');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers.Authorization, 'Bearer sk_test_kora');
  // `reference` is the provider idempotency key — replays must not double-send.
  assert.equal(calls[0].body.reference, 'payout:wp-1');
  assert.equal(calls[0].body.destination.type, 'bank_account');
  assert.equal(calls[0].body.destination.amount, 4200);
  assert.equal(calls[0].body.destination.currency, 'NGN');
  assert.equal(calls[0].body.destination.narration, 'LifeNest creator payout');
  assert.equal(calls[0].body.destination.bank_account.bank, '058');
  assert.equal(calls[0].body.destination.bank_account.account, '0123456789');
  assert.equal(calls[0].body.destination.customer.name, 'Ada Creator');
  assert.equal(result.provider, 'korapay');
  assert.equal(result.status, 'success');
  assert.equal(result.providerReference, 'payout:wp-1');
});

test('Korapay disburse throws on provider rejection so the payout stays reserved/retryable', async () => {
  const provider = new KorapayProvider({
    secretKey: 'sk_test_kora',
    baseUrl: 'https://kora.test/merchant',
    fetch: async () => jsonResponse({ status: false, message: 'insufficient balance' }, 400),
  });

  await assert.rejects(
    provider.disburse({
      amount: 100,
      currency: 'NGN',
      reference: 'payout:wp-2',
      accountNumber: '0123456789',
      bankCode: '058',
    }),
    /Korapay disbursement failed \(400\): insufficient balance/,
  );
});

test('provider-backed payment initialization suppresses duplicate charges by reference', async () => {
  let providerCalls = 0;
  const payments = new PaymentService();
  (payments as any).paystackProvider = new PaystackProvider({
    secretKey: 'sk_test_paystack',
    baseUrl: 'https://paystack.test',
    fetch: async () => {
      providerCalls += 1;
      return jsonResponse({
        status: true,
        message: 'Authorization URL created',
        data: {
          authorization_url: 'https://checkout.paystack.test/auth',
          access_code: 'access-code',
          reference: 'LN-DUPE',
        },
      });
    },
  });

  const first = await payments.initializePaymentProviderBacked({
    provider: 'paystack',
    amount: 7500,
    currency: 'NGN',
    reference: 'LN-DUPE',
    email: 'patient@example.test',
    purpose: 'wallet_topup',
  });
  const second = await payments.initializePaymentProviderBacked({
    provider: 'paystack',
    amount: 7500,
    currency: 'NGN',
    reference: 'LN-DUPE',
    email: 'patient@example.test',
    purpose: 'wallet_topup',
  });

  assert.equal(providerCalls, 1);
  assert.equal(first.id, second.id);
  assert.equal(second.providerPayload.providerExecution, 'live');
});

test('provider-backed payment initialization checks persisted references before provider calls', async () => {
  let providerCalls = 0;
  const now = new Date();
  const prisma = {
    paymentTransaction: {
      findUnique: async ({ where }: any) => {
        if (where.reference !== 'LN-PERSISTED-DUPE') {
          return null;
        }

        return {
          id: 'payment-persisted-dupe',
          provider: 'paystack',
          reference: 'LN-PERSISTED-DUPE',
          amount: 9000,
          currency: 'NGN',
          purpose: 'wallet_topup',
          status: 'pending',
          metadata: {
            recipientType: 'customer',
            recipientId: 'patient-persisted',
            split: {
              grossAmount: 9000,
              platformAmount: 3600,
              recipientAmount: 5400,
              platformPercentage: 40,
              recipientPercentage: 60,
            },
            providerPayload: {
              providerExecution: 'live',
              authorizationUrl: 'https://checkout.paystack.test/persisted',
            },
            localPaymentStatus: 'initialized',
          },
          createdAt: now,
          updatedAt: now,
        };
      },
    },
  };
  const payments = new PaymentService(undefined, prisma as any);
  (payments as any).paystackProvider = new PaystackProvider({
    secretKey: 'sk_test_paystack',
    baseUrl: 'https://paystack.test',
    fetch: async () => {
      providerCalls += 1;
      return jsonResponse({
        status: true,
        data: {
          authorization_url: 'https://checkout.paystack.test/should-not-run',
          reference: 'LN-PERSISTED-DUPE',
        },
      });
    },
  });

  const result = await payments.initializePaymentProviderBacked({
    provider: 'paystack',
    amount: 9000,
    currency: 'NGN',
    reference: 'LN-PERSISTED-DUPE',
    email: 'patient@example.test',
    purpose: 'wallet_topup',
    recipientType: 'customer',
    recipientId: 'patient-persisted',
  });

  assert.equal(providerCalls, 0);
  assert.equal(result.id, 'payment-persisted-dupe');
  assert.equal(result.providerPayload.authorizationUrl, 'https://checkout.paystack.test/persisted');
});

test('wallet funding success webhooks credit the customer wallet once across replayed event ids', async () => {
  const wallet = new WalletService();
  const payments = new PaymentService(wallet);

  payments.initializePayment({
    provider: 'paystack',
    amount: 2500,
    currency: 'NGN',
    reference: 'LN-WALLET-TOPUP',
    purpose: 'wallet_topup',
    recipientType: 'customer',
    recipientId: 'patient-1',
  });

  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-wallet-topup-1',
    payload: {
      event: 'charge.success',
      data: {
        reference: 'LN-WALLET-TOPUP',
        status: 'success',
      },
    },
  });
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-wallet-topup-2',
    payload: {
      event: 'charge.success',
      data: {
        reference: 'LN-WALLET-TOPUP',
        status: 'success',
      },
    },
  });

  const entries = wallet
    .getLedger('patient-1')
    .filter((entry) => entry.reference === 'LN-WALLET-TOPUP');
  assert.equal(entries.length, 1);
  assert.equal(entries[0].amount, 2500);
  assert.equal(entries[0].reason, 'manual_credit');
  assert.equal(entries[0].metadata?.paymentPurpose, 'wallet_topup');
  assert.equal(wallet.getWallet('patient-1', 'customer').availableBalance, 2500);
});

test('wallet top-up refund webhooks reverse the customer credit idempotently', async () => {
  const wallet = new WalletService();
  const payments = new PaymentService(wallet);

  payments.initializePayment({
    provider: 'korapay',
    amount: 3200,
    currency: 'NGN',
    reference: 'LN-WALLET-REFUND',
    purpose: 'wallet_topup',
    recipientType: 'customer',
    recipientId: 'patient-refund',
  });

  await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-wallet-refund-paid',
    payload: {
      event: 'charge.success',
      data: {
        reference: 'LN-WALLET-REFUND',
        status: 'success',
      },
    },
  });
  const firstRefund = await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-wallet-refund-1',
    payload: {
      event: 'refund.success',
      data: {
        reference: 'KORA-WALLET-REFUND-1',
        payment_reference: 'LN-WALLET-REFUND',
        status: 'success',
      },
    },
  });
  const replayedRefund = await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-wallet-refund-2',
    payload: {
      event: 'refund.success',
      data: {
        reference: 'KORA-WALLET-REFUND-2',
        payment_reference: 'LN-WALLET-REFUND',
        status: 'success',
      },
    },
  });

  const entries = wallet.getLedger('patient-refund');
  assert.equal(entries.length, 2);
  assert.equal(entries[0].direction, 'credit');
  assert.equal(entries[1].direction, 'debit');
  assert.equal(entries[1].reason, 'refund');
  assert.equal(entries[1].amount, 3200);
  assert.equal((firstRefund.reversal as any)?.reversedAmount, 3200);
  assert.equal((replayedRefund.reversal as any)?.reversedAmount, 3200);
  assert.equal(wallet.getWallet('patient-refund', 'customer').availableBalance, 0);
});

test('chargeback webhooks reverse direct settlement without negative balances', async () => {
  const wallet = new WalletService();
  const payments = new PaymentService(wallet);

  payments.initializePayment({
    provider: 'paystack',
    amount: 10000,
    currency: 'NGN',
    reference: 'LN-DIRECT-CHARGEBACK',
    purpose: 'consultation',
    recipientType: 'professional',
    recipientId: 'provider-chargeback',
  });

  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-direct-paid',
    reference: 'LN-DIRECT-CHARGEBACK',
    status: 'success',
    payload: {},
  });
  await wallet.recordDebit({
    accountId: 'provider-chargeback',
    accountType: 'professional',
    amount: 6000,
    reference: 'provider-chargeback-drain',
    reason: 'withdrawal',
  });
  const chargeback = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-direct-chargeback',
    reference: 'LN-DIRECT-CHARGEBACK',
    status: 'reversed',
    payload: {},
  });
  const replayed = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-direct-chargeback-replay',
    reference: 'LN-DIRECT-CHARGEBACK',
    status: 'reversed',
    payload: {},
  });
  await wallet.recordCredit({
    accountId: 'provider-chargeback',
    accountType: 'professional',
    amount: 6000,
    reference: 'provider-chargeback-later-credit',
  });
  const lateReplay = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-direct-chargeback-late-replay',
    reference: 'LN-DIRECT-CHARGEBACK',
    status: 'reversed',
    payload: {},
  });

  assert.equal(payments.getTransaction('LN-DIRECT-CHARGEBACK')?.status, 'reversed');
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 0);
  assert.equal(wallet.getWallet('provider-chargeback', 'professional').availableBalance, 6000);
  assert.equal((chargeback.reversal as any).fullyReversed, false);
  assert.equal((chargeback.reversal as any).recipientShortfallAmount, 6000);
  assert.equal((replayed.reversal as any).recipientShortfallAmount, 6000);
  assert.equal((lateReplay.reversal as any).recipientShortfallAmount, 6000);
  assert.equal(
    wallet.getLedger('provider-chargeback').filter((entry) => entry.reason === 'refund').length,
    0,
  );
});

test('payouts cannot be marked paid without provider execution reference', async () => {
  const wallet = new WalletService();
  await wallet.recordCredit({
    accountId: 'provider-payout',
    accountType: 'professional',
    amount: 9000,
    reference: 'provider-payout-credit',
  });
  const payout = await wallet.requestPayout({
    accountId: 'provider-payout',
    accountType: 'professional',
    amount: 9000,
    reference: 'provider-payout-request',
    provider: 'paystack',
  });

  assert.ok('id' in payout);
  const processing = await wallet.transitionPayout({
    payoutId: payout.id,
    status: 'processing',
  });
  await assert.rejects(
    wallet.transitionPayout({
      payoutId: processing.id,
      status: 'paid',
    }),
    /provider reference/,
  );
  const paid = await wallet.transitionPayout({
    payoutId: processing.id,
    status: 'paid',
    providerReference: 'paystack-transfer-1',
  });
  assert.equal(paid.status, 'paid');
  assert.equal(paid.providerReference, 'paystack-transfer-1');
});

test('refund and chargeback webhooks update the original payment reference', async () => {
  const payments = new PaymentService();

  payments.initializePayment({
    provider: 'korapay',
    amount: 6000,
    currency: 'NGN',
    reference: 'LN-KORA-REFUND',
    purpose: 'consultation',
  });
  await payments.processWebhook({
    provider: 'korapay',
    payload: {
      event: 'charge.success',
      data: {
        reference: 'LN-KORA-REFUND',
        status: 'success',
      },
    },
  });
  await payments.processWebhook({
    provider: 'korapay',
    payload: {
      event: 'refund.success',
      data: {
        reference: 'KORA-REFUND-1',
        payment_reference: 'LN-KORA-REFUND',
        status: 'success',
      },
    },
  });
  assert.equal(payments.getTransaction('LN-KORA-REFUND')?.status, 'refunded');

  payments.initializePayment({
    provider: 'paystack',
    amount: 7000,
    currency: 'NGN',
    reference: 'LN-PAYSTACK-DISPUTE',
    purpose: 'consultation',
  });
  await payments.processWebhook({
    provider: 'paystack',
    payload: {
      event: 'charge.success',
      data: {
        reference: 'LN-PAYSTACK-DISPUTE',
        status: 'success',
      },
    },
  });
  await payments.processWebhook({
    provider: 'paystack',
    payload: {
      event: 'charge.dispute.create',
      data: {
        id: 'dispute-1',
        status: 'pending',
        transaction: {
          reference: 'LN-PAYSTACK-DISPUTE',
        },
      },
    },
  });
  assert.equal(payments.getTransaction('LN-PAYSTACK-DISPUTE')?.status, 'reversed');
});

function jsonResponse(body: Record<string, unknown>, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    },
    async text() {
      return JSON.stringify(body);
    },
  };
}
