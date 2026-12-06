import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const nestCommonStub = {
  Injectable: () => () => undefined,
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

  return originalLoad(request, parent, isMain);
};

const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);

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
    if (!input) {
      return input;
    }
    const { allowUnsigned, ...rest } = input;
    return rest;
  }

  if (input.signature) {
    return input;
  }

  const provider = input.provider || 'paystack';
  const payload = input.rawPayload ?? input.payload ?? {};
  const secret =
    input.secret ||
    (provider === 'korapay'
      ? process.env.KORAPAY_SECRET_KEY ||
        process.env.KORA_SECRET_KEY ||
        process.env.KORAPAY_WEBHOOK_SECRET
      : process.env.PAYSTACK_SECRET_KEY);
  if (!secret) {
    return input;
  }

  const signature = createHmac(provider === 'korapay' ? 'sha256' : 'sha512', secret)
    .update(webhookMaterial(provider, payload))
    .digest('hex');
  const header = provider === 'korapay' ? 'x-korapay-signature' : 'x-paystack-signature';
  return {
    ...input,
    signature,
    headers: { ...(input.headers || {}), [header]: signature },
  };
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
  if ((original as any).__lifenestSigned) {
    return;
  }

  const wrapped = async function (this: unknown, input: any) {
    return original.call(this, signPaymentWebhook(input));
  };
  (wrapped as any).__lifenestSigned = true;
  service.prototype.processWebhook = wrapped;
}

installSignedPaymentWebhooks(PaymentService);

function paystackPaidPayload(reference: string, amountMajor: number, currency = 'NGN') {
  return {
    event: 'charge.success',
    data: {
      reference,
      status: 'success',
      amount: Math.round(amountMajor * 100),
      currency,
    },
  };
}

function createAuditStub() {
  const events: any[] = [];
  return {
    events,
    log(event: any) {
      events.push(event);
      return event;
    },
  };
}

function createPaymentPrismaStub() {
  const transactions = new Map<string, any>();
  const webhookReceipts = new Map<string, any>();

  function applyData(existing: any, data: any) {
    const row = { ...existing };
    for (const [key, value] of Object.entries(data || {})) {
      if (
        value &&
        typeof value === 'object' &&
        !Array.isArray(value) &&
        'increment' in value
      ) {
        row[key] = Number(row[key] || 0) + Number((value as any).increment);
      } else {
        row[key] = value;
      }
    }
    return row;
  }

  function dateEquals(left: unknown, right: unknown) {
    if (!left || !right) {
      return left === right;
    }
    return new Date(left as any).getTime() === new Date(right as any).getTime();
  }

  function matchesLeaseCondition(row: any, condition: any): boolean {
    if ('leaseUntil' in condition) {
      const expected = condition.leaseUntil;
      if (expected === null) {
        return row.leaseUntil == null;
      }
      if (expected?.lte) {
        return row.leaseUntil != null && new Date(row.leaseUntil).getTime() <= new Date(expected.lte).getTime();
      }
    }
    return true;
  }

  function matchesWebhookWhere(row: any, where: any): boolean {
    if (where.key && row.key !== where.key) {
      return false;
    }
    if (where.processingStatus && row.processingStatus !== where.processingStatus) {
      return false;
    }
    if ('claimedAt' in where && !dateEquals(row.claimedAt, where.claimedAt)) {
      return false;
    }
    if (where.OR) {
      return where.OR.some((condition: any) => {
        if (condition.processingStatus && row.processingStatus !== condition.processingStatus) {
          return false;
        }
        if (condition.OR) {
          return condition.OR.some((inner: any) => matchesLeaseCondition(row, inner));
        }
        return matchesLeaseCondition(row, condition);
      });
    }
    return true;
  }

  return {
    transactions,
    webhookReceipts,
    user: {
      async findUnique() {
        return null;
      },
    },
    wallet: {
      async findFirst() {
        return null;
      },
    },
    paymentTransaction: {
      async upsert(args: any) {
        const reference = args.where.reference;
        const existing = transactions.get(reference);
        const row = {
          ...(existing || {}),
          ...(existing ? args.update : args.create),
          reference,
          createdAt: existing?.createdAt || new Date(),
          updatedAt: new Date(),
        };
        transactions.set(reference, row);
        return row;
      },
      async findUnique(args: any) {
        return transactions.get(args.where.reference) || null;
      },
      async updateMany(args: any) {
        let count = 0;
        for (const [reference, existing] of transactions.entries()) {
          if (args.where.reference && reference !== args.where.reference) {
            continue;
          }
          if (args.where.status?.in && !args.where.status.in.includes(existing.status)) {
            continue;
          }
          const row = {
            ...applyData(existing, args.data),
            reference,
            updatedAt: new Date(),
          };
          transactions.set(reference, row);
          count += 1;
        }
        return { count };
      },
      async findMany() {
        return Array.from(transactions.values());
      },
    },
    paymentWebhookReceipt: {
      async create(args: any) {
        if (webhookReceipts.has(args.data.key)) {
          throw new Error('duplicate webhook key');
        }
        const row = {
          id: `receipt-${webhookReceipts.size + 1}`,
          ...args.data,
          firstReceivedAt: args.data.firstReceivedAt || new Date(),
          lastReceivedAt: args.data.lastReceivedAt || new Date(),
        };
        webhookReceipts.set(row.key, row);
        return row;
      },
      async update(args: any) {
        const key = args.where.key;
        const existing = webhookReceipts.get(key);
        if (!existing) {
          throw new Error('missing webhook receipt');
        }
        const row = {
          ...applyData(existing, args.data),
          key,
          lastReceivedAt: args.data.lastReceivedAt || existing.lastReceivedAt,
        };
        webhookReceipts.set(key, row);
        return row;
      },
      async updateMany(args: any) {
        let count = 0;
        for (const [key, existing] of webhookReceipts.entries()) {
          if (!matchesWebhookWhere(existing, args.where || {})) {
            continue;
          }
          const row = {
            ...applyData(existing, args.data),
            key,
            lastReceivedAt: args.data.lastReceivedAt || existing.lastReceivedAt,
          };
          webhookReceipts.set(key, row);
          count += 1;
        }
        return { count };
      },
      async upsert(args: any) {
        const key = args.where.key;
        const existing = webhookReceipts.get(key);
        const row = {
          ...(existing || {}),
          ...(existing ? args.update : args.create),
          key,
          id: existing?.id || `receipt-${webhookReceipts.size + 1}`,
          firstReceivedAt: existing?.firstReceivedAt || args.create.firstReceivedAt || new Date(),
          lastReceivedAt: args.update?.lastReceivedAt || args.create.lastReceivedAt || new Date(),
        };
        webhookReceipts.set(key, row);
        return row;
      },
      async findUnique(args: any) {
        return webhookReceipts.get(args.where.key) || null;
      },
      async findMany() {
        return Array.from(webhookReceipts.values());
      },
    },
    paymentReconciliationReport: {
      async findMany() {
        return [];
      },
    },
  };
}

function seedPaymentTransaction(
  prisma: ReturnType<typeof createPaymentPrismaStub>,
  reference: string,
  status = 'pending',
) {
  const now = new Date();
  prisma.transactions.set(reference, {
    id: `payment-${reference}`,
    provider: 'paystack',
    reference,
    amount: 10000,
    currency: 'NGN',
    purpose: 'order',
    status,
    metadata: {
      providerPayload: {},
    },
    createdAt: now,
    updatedAt: now,
  });
}

function seedRetryableWebhook(
  prisma: ReturnType<typeof createPaymentPrismaStub>,
  eventId: string,
  reference: string,
) {
  const now = new Date();
  prisma.webhookReceipts.set(`paystack:${eventId}`, {
    id: `receipt-${eventId}`,
    provider: 'paystack',
    eventId,
    key: `paystack:${eventId}`,
    processingStatus: 'retryable',
    transactionReference: reference,
    receivedCount: 1,
    duplicateCount: 0,
    processingAttempts: 1,
    signatureVerified: true,
    payload: {},
    failedAt: now,
    firstReceivedAt: now,
    lastReceivedAt: now,
  });
}

test('DB-first webhook inbox resumes retryable protected settlement and then suppresses applied duplicates', async () => {
  const prisma = createPaymentPrismaStub();
  const audit = createAuditStub();
  const payments = new PaymentService(undefined, prisma as any, audit as any);
  let attempts = 0;

  payments.registerProtectedSettlementHandler(async () => {
    attempts += 1;
    if (attempts === 1) {
      throw new Error('settlement worker interrupted');
    }
    return undefined;
  });
  payments.initializePayment({
    amount: 10000,
    reference: 'pay-inbox-resume',
    provider: 'paystack',
    purpose: 'consultation',
    metadata: { protectedTransactionId: 'escrow-inbox-resume' },
  });

  const paidPayload = paystackPaidPayload('pay-inbox-resume', 10000);
  await assert.rejects(
    payments.processWebhook({
      provider: 'paystack',
      eventId: 'evt-inbox-resume',
      reference: 'pay-inbox-resume',
      status: 'success',
      payload: paidPayload,
    }),
    /settlement worker interrupted/,
  );
  let row = prisma.webhookReceipts.get('paystack:evt-inbox-resume');
  assert.equal(row.processingStatus, 'retryable');
  assert.equal(row.processingAttempts, 1);

  const replay = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-inbox-resume',
    reference: 'pay-inbox-resume',
    status: 'success',
    payload: paidPayload,
  });
  assert.equal(replay.duplicate, true);
  assert.equal(attempts, 2);
  row = prisma.webhookReceipts.get('paystack:evt-inbox-resume');
  assert.equal(row.processingStatus, 'applied');
  assert.equal(row.processingAttempts, 2);

  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-inbox-resume',
    reference: 'pay-inbox-resume',
    status: 'success',
    payload: paidPayload,
  });
  assert.equal(attempts, 2);
});

test('payment state machine ignores regressions and allows explicit refund lineage', async () => {
  const prisma = createPaymentPrismaStub();
  const audit = createAuditStub();
  const payments = new PaymentService(undefined, prisma as any, audit as any);

  payments.initializePayment({
    amount: 10000,
    reference: 'pay-monotonic',
    provider: 'paystack',
    purpose: 'order',
  });

  const paidPayload = paystackPaidPayload('pay-monotonic', 10000);
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-monotonic-paid',
    reference: 'pay-monotonic',
    status: 'success',
    payload: paidPayload,
  });
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-monotonic-failed-late',
    reference: 'pay-monotonic',
    status: 'failed',
    payload: {},
  });
  assert.equal(payments.getTransaction('pay-monotonic')?.status, 'paid');

  (payments as any).paystackProvider.createRefund = async (input: any) => ({
    status: true,
    data: { id: 42, status: 'pending', transaction: input.transaction },
  });
  const initiated = await payments.initiateRefund({
    paymentReference: 'pay-monotonic',
    idempotencyKey: 'monotonic-refund-1',
  });
  const refundPayload = {
    event: 'refund.processed',
    data: {
      id: 42,
      status: 'processed',
      transaction_reference: 'pay-monotonic',
      amount: 1000000,
      currency: 'NGN',
      refund_reference: initiated.refundReference,
    },
  };
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-monotonic-refund',
    reference: 'pay-monotonic',
    event: 'refund.processed',
    status: 'processed',
    payload: refundPayload,
  });
  assert.equal(payments.getTransaction('pay-monotonic')?.status, 'refunded');
  assert.equal((await payments.getRefundResolved(initiated.refundReference))?.status, 'succeeded');

  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-monotonic-paid-late',
    reference: 'pay-monotonic',
    status: 'success',
    payload: paidPayload,
  });
  assert.equal(payments.getTransaction('pay-monotonic')?.status, 'refunded');
  assert.ok(
    audit.events.some((event) => event.action === 'payment.webhook.status_regression_ignored'),
  );
});

test('retryable webhook claim is owned by one worker under concurrent replay', async () => {
  const prisma = createPaymentPrismaStub();
  seedPaymentTransaction(prisma, 'pay-claim-race');
  seedRetryableWebhook(prisma, 'evt-claim-race', 'pay-claim-race');

  const workerA = new PaymentService(undefined, prisma as any, createAuditStub() as any);
  const workerB = new PaymentService(undefined, prisma as any, createAuditStub() as any);

  const paidPayload = paystackPaidPayload('pay-claim-race', 10000);
  const results = await Promise.all([
    workerA.processWebhook({
      provider: 'paystack',
      eventId: 'evt-claim-race',
      reference: 'pay-claim-race',
      status: 'success',
      payload: paidPayload,
    }),
    workerB.processWebhook({
      provider: 'paystack',
      eventId: 'evt-claim-race',
      reference: 'pay-claim-race',
      status: 'success',
      payload: paidPayload,
    }),
  ]);

  assert.equal(results.filter((result) => result.accepted).length, 1);
  assert.equal(results.filter((result) => result.duplicate).length, 2);

  const receipt = prisma.webhookReceipts.get('paystack:evt-claim-race');
  assert.equal(receipt.processingStatus, 'applied');
  assert.equal(receipt.processingAttempts, 2);
  assert.equal(receipt.receivedCount, 3);
  assert.equal(receipt.duplicateCount, 2);
});

test('stale worker cannot regress a DB-paid transaction with a late failure', async () => {
  const prisma = createPaymentPrismaStub();
  const audit = createAuditStub();
  seedPaymentTransaction(prisma, 'pay-db-monotonic', 'completed');

  const staleWorker = new PaymentService(undefined, prisma as any, audit as any);
  (staleWorker as any).transactions.set(
    'pay-db-monotonic',
    Object.freeze({
      id: 'payment-pay-db-monotonic-stale',
      provider: 'paystack',
      reference: 'pay-db-monotonic',
      amount: 10000,
      currency: 'NGN',
      status: 'initialized',
      purpose: 'order',
      split: staleWorker.calculateSplit(10000),
      providerPayload: Object.freeze({}),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
  );

  await staleWorker.processWebhook({
    provider: 'paystack',
    eventId: 'evt-db-monotonic-failed',
    reference: 'pay-db-monotonic',
    status: 'failed',
    payload: {},
  });

  assert.equal(prisma.transactions.get('pay-db-monotonic').status, 'completed');
  assert.equal(staleWorker.getTransaction('pay-db-monotonic')?.status, 'paid');
  assert.ok(
    audit.events.some((event) => event.action === 'payment.webhook.status_regression_ignored'),
  );
});

test('webhook for missing payment remains retryable and replays after durable intent appears', async () => {
  const prisma = createPaymentPrismaStub();
  const payments = new PaymentService(undefined, prisma as any, createAuditStub() as any);

  const paidPayload = paystackPaidPayload('pay-late-intent', 10000);
  await assert.rejects(
    payments.processWebhook({
      provider: 'paystack',
      eventId: 'evt-missing-reference',
      reference: 'pay-late-intent',
      status: 'success',
      payload: paidPayload,
    }),
    /not found/,
  );
  assert.equal(prisma.webhookReceipts.get('paystack:evt-missing-reference').processingStatus, 'retryable');

  seedPaymentTransaction(prisma, 'pay-late-intent');
  const replay = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-missing-reference',
    reference: 'pay-late-intent',
    status: 'success',
    payload: paidPayload,
  });

  assert.equal(replay.accepted, true);
  assert.equal(replay.duplicate, true);
  assert.equal(prisma.transactions.get('pay-late-intent').status, 'completed');
  assert.equal(prisma.webhookReceipts.get('paystack:evt-missing-reference').processingStatus, 'applied');
});

test('unsigned webhook with no provider secret does not settle the payment', async () => {
  const previous = {
    PAYSTACK_WEBHOOK_SECRET: process.env.PAYSTACK_WEBHOOK_SECRET,
    PAYSTACK_SECRET_KEY: process.env.PAYSTACK_SECRET_KEY,
  };
  delete process.env.PAYSTACK_WEBHOOK_SECRET;
  delete process.env.PAYSTACK_SECRET_KEY;

  try {
    const prisma = createPaymentPrismaStub();
    const payments = new PaymentService(undefined, prisma as any, createAuditStub() as any);
    payments.initializePayment({
      amount: 10000,
      reference: 'pay-unsigned',
      provider: 'paystack',
      purpose: 'order',
    });
    const before = payments.getTransaction('pay-unsigned')?.status;
    const result = await payments.processWebhook({
      allowUnsigned: true,
      provider: 'paystack',
      eventId: 'evt-unsigned',
      reference: 'pay-unsigned',
      status: 'success',
      payload: {},
    } as any);

    assert.equal(result.accepted, false);
    assert.equal(result.reason, 'invalid_signature');
    assert.equal(result.signature.reason, 'secret_not_configured');
    assert.equal(payments.getTransaction('pay-unsigned')?.status, before);
  } finally {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
});

test('payment reads hydrate a transaction that is only in Prisma', async () => {
  const prisma = createPaymentPrismaStub();
  seedPaymentTransaction(prisma, 'pay-hydrated', 'completed');
  const payments = new PaymentService(undefined, prisma as any, createAuditStub() as any);

  assert.equal(payments.getTransaction('pay-hydrated'), undefined);
  const loaded = await payments.getTransactionResolved('pay-hydrated');
  assert.equal(loaded?.reference, 'pay-hydrated');
  assert.equal(loaded?.status, 'paid');

  const listed = await payments.listTransactionsResolved({});
  assert.equal(listed.some((transaction) => transaction.reference === 'pay-hydrated'), true);
});
