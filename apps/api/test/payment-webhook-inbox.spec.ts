import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  Injectable: () => () => undefined,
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

  return originalLoad(request, parent, isMain);
};

const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);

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

  await assert.rejects(
    payments.processWebhook({
      provider: 'paystack',
      eventId: 'evt-inbox-resume',
      reference: 'pay-inbox-resume',
      status: 'success',
      payload: {},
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
    payload: {},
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
    payload: {},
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

  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-monotonic-paid',
    reference: 'pay-monotonic',
    status: 'success',
    payload: {},
  });
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-monotonic-failed-late',
    reference: 'pay-monotonic',
    status: 'failed',
    payload: {},
  });
  assert.equal(payments.getTransaction('pay-monotonic')?.status, 'paid');

  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-monotonic-refund',
    reference: 'pay-monotonic',
    status: 'refunded',
    payload: {},
  });
  assert.equal(payments.getTransaction('pay-monotonic')?.status, 'refunded');

  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-monotonic-paid-late',
    reference: 'pay-monotonic',
    status: 'success',
    payload: {},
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

  const results = await Promise.all([
    workerA.processWebhook({
      provider: 'paystack',
      eventId: 'evt-claim-race',
      reference: 'pay-claim-race',
      status: 'success',
      payload: {},
    }),
    workerB.processWebhook({
      provider: 'paystack',
      eventId: 'evt-claim-race',
      reference: 'pay-claim-race',
      status: 'success',
      payload: {},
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

  await assert.rejects(
    payments.processWebhook({
      provider: 'paystack',
      eventId: 'evt-missing-reference',
      reference: 'pay-late-intent',
      status: 'success',
      payload: {},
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
    payload: {},
  });

  assert.equal(replay.accepted, true);
  assert.equal(replay.duplicate, true);
  assert.equal(prisma.transactions.get('pay-late-intent').status, 'completed');
  assert.equal(prisma.webhookReceipts.get('paystack:evt-missing-reference').processingStatus, 'applied');
});
