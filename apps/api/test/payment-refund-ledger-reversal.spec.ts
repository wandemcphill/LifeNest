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

function signKorapay(payload: Record<string, unknown>) {
  return createHmac('sha256', process.env.KORAPAY_SECRET_KEY!)
    .update(JSON.stringify(payload.data))
    .digest('hex');
}

async function payWalletTopup(
  payments: InstanceType<typeof PaymentService>,
  reference: string,
  amount: number,
  customerId: string,
) {
  payments.initializePayment({
    provider: 'korapay',
    amount,
    currency: 'NGN',
    reference,
    purpose: 'wallet_topup',
    recipientType: 'customer',
    recipientId: customerId,
  });
  const payload = {
    event: 'charge.success',
    data: { reference, status: 'success', amount, currency: 'NGN' },
  };
  const signature = signKorapay(payload);
  await payments.processWebhook({
    provider: 'korapay',
    eventId: `paid-${reference}`,
    event: 'charge.success',
    reference,
    payload,
    rawPayload: Buffer.from(JSON.stringify(payload), 'utf8'),
    signature,
    headers: { 'x-korapay-signature': signature },
  });
}

test('duplicate refund success webhooks reverse wallet once', async () => {
  const wallet = new WalletService();
  const payments = new PaymentService(wallet);
  await payWalletTopup(payments, 'LN-REV-DUP', 5000, 'cust-rev-dup');
  assert.equal(wallet.getWallet('cust-rev-dup', 'customer').availableBalance, 5000);

  (payments as any).korapayProvider.createRefund = async (input: any) => ({
    status: true,
    data: { reference: input.reference, status: 'processing' },
  });
  const refund = await payments.initiateRefund({
    paymentReference: 'LN-REV-DUP',
    idempotencyKey: 'rev-dup',
    amount: 2000,
  });

  const payload = {
    event: 'refund.success',
    data: {
      reference: refund.refundReference,
      payment_reference: 'LN-REV-DUP',
      status: 'success',
      amount: 2000,
      currency: 'NGN',
    },
  };
  const signature = signKorapay(payload);
  await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-rev-dup-1',
    event: 'refund.success',
    reference: 'LN-REV-DUP',
    payload,
    rawPayload: Buffer.from(JSON.stringify(payload), 'utf8'),
    signature,
    headers: { 'x-korapay-signature': signature },
  });
  assert.equal(wallet.getWallet('cust-rev-dup', 'customer').availableBalance, 3000);

  await payments.processWebhook({
    provider: 'korapay',
    eventId: 'evt-rev-dup-2',
    event: 'refund.success',
    reference: 'LN-REV-DUP',
    payload,
    rawPayload: Buffer.from(JSON.stringify(payload), 'utf8'),
    signature,
    headers: { 'x-korapay-signature': signature },
  });
  assert.equal(wallet.getWallet('cust-rev-dup', 'customer').availableBalance, 3000);

  const refundAfter = await payments.getRefundResolved(refund.refundReference);
  assert.equal(refundAfter?.metadata?.ledgerReversalCompleted, true);
  const debitCount = wallet
    .getLedger('cust-rev-dup')
    .filter((entry) => entry.direction === 'debit' && entry.reason === 'refund').length;
  assert.equal(debitCount, 1);
});

test('fresh WalletService instance replays durable reverseCredit by business key', async () => {
  const durable = new Map<string, any>();
  const prismaStub = {
    ledgerEntry: {
      findUnique: async ({ where }: any) => durable.get(where.businessKey),
      upsert: async ({ where, create }: any) => {
        if (durable.has(where.businessKey)) {
          return durable.get(where.businessKey);
        }
        const row = {
          ...create,
          id: create.id || `le-${durable.size + 1}`,
          wallet: {
            userId: 'cust-rev-restart',
            accountType: 'customer',
            currency: 'NGN',
            availableBalance: 2500,
          },
        };
        durable.set(where.businessKey, row);
        return row;
      },
    },
    wallet: {
      upsert: async ({ create, update }: any) => ({
        id: 'wallet-1',
        userId: 'cust-rev-restart',
        accountType: 'customer',
        currency: 'NGN',
        availableBalance: update?.availableBalance ?? create.availableBalance ?? 0,
      }),
    },
    user: {
      findUnique: async () => ({ id: 'cust-rev-restart' }),
    },
  };

  const walletA = new WalletService(prismaStub as any);
  await walletA.recordCredit({
    accountId: 'cust-rev-restart',
    accountType: 'customer',
    amount: 4000,
    currency: 'NGN',
    reference: 'LN-REV-RESTART',
    reason: 'manual_credit',
  });
  const first = await walletA.reverseCredit({
    accountId: 'cust-rev-restart',
    accountType: 'customer',
    amount: 1500,
    currency: 'NGN',
    reference: 'payment:LN-REV-RESTART:refund:LN-REFUND-1:wallet_topup_reversal',
    reason: 'refund',
    originalReference: 'LN-REV-RESTART',
  });
  assert.equal(first.reversedAmount, 1500);
  assert.ok(durable.size >= 1);

  // New process: empty in-memory ledger, same Prisma business keys.
  const walletB = new WalletService(prismaStub as any);
  await walletB.recordCredit({
    accountId: 'cust-rev-restart',
    accountType: 'customer',
    amount: 2500,
    currency: 'NGN',
    reference: 'LN-REV-RESTART-SEED',
    reason: 'manual_credit',
  });
  const second = await walletB.reverseCredit({
    accountId: 'cust-rev-restart',
    accountType: 'customer',
    amount: 1500,
    currency: 'NGN',
    reference: 'payment:LN-REV-RESTART:refund:LN-REFUND-1:wallet_topup_reversal',
    reason: 'refund',
    originalReference: 'LN-REV-RESTART',
  });
  assert.equal(second.reversedAmount, first.reversedAmount);
  assert.equal(second.entry?.id, first.entry?.id);
});
