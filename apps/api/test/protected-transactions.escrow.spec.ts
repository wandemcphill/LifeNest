import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';
import { createTestNotificationService } from './helpers/notification-test-repository';

class TestBadRequestException extends Error {
  constructor(message?: unknown) {
    super(typeof message === 'string' ? message : JSON.stringify(message));
    this.name = 'BadRequestException';
  }
}

class TestForbiddenException extends Error {
  constructor(message?: unknown) {
    super(typeof message === 'string' ? message : JSON.stringify(message));
    this.name = 'ForbiddenException';
  }
}

class TestNotFoundException extends Error {
  constructor(message?: unknown) {
    super(typeof message === 'string' ? message : JSON.stringify(message));
    this.name = 'NotFoundException';
  }
}

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  SetMetadata: () => () => undefined,
  BadRequestException: TestBadRequestException,
  ForbiddenException: TestForbiddenException,
  Global: () => () => undefined,
  Inject: () => () => undefined,
  Injectable: () => () => undefined,
  Module: () => () => undefined,
  NotFoundException: TestNotFoundException,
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

const { AnalyticsService } = require('../src/modules/analytics/analytics.service') as typeof import(
  '../src/modules/analytics/analytics.service'
);
const { AuditService } = require('../src/modules/audit/audit.service') as typeof import(
  '../src/modules/audit/audit.service'
);
const { NotificationService } = require('../src/modules/notifications/notification.service') as typeof import(
  '../src/modules/notifications/notification.service'
);
const { PaymentService } = require('../src/modules/payments/payment.service') as typeof import(
  '../src/modules/payments/payment.service'
);
const { ProtectedTransactionsService } = require('../src/modules/protected-transactions/protected-transactions.service') as typeof import(
  '../src/modules/protected-transactions/protected-transactions.service'
);
const { SecurityService } = require('../src/modules/security/security.service') as typeof import(
  '../src/modules/security/security.service'
);
const { StorageService } = require('../src/modules/storage/storage.service') as typeof import(
  '../src/modules/storage/storage.service'
);
const { VisitSafetyService } = require('../src/modules/visit-safety/visit-safety.service') as typeof import(
  '../src/modules/visit-safety/visit-safety.service'
);
const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import(
  '../src/modules/wallet/wallet.service'
);

function createServices(prisma?: unknown) {
  const audit = new AuditService();
  const analytics = new AnalyticsService();
  const notifications = createTestNotificationService(NotificationService);
  const security = new SecurityService(audit);
  const wallet = new WalletService();
  const payments = new PaymentService(wallet);
  const storage = new StorageService();
  const protectedTransactions = new ProtectedTransactionsService(
    payments,
    wallet,
    audit,
    analytics,
    notifications,
    security,
    storage,
    prisma as any,
  );
  const visitSafety = new VisitSafetyService(audit, analytics, notifications);

  return { audit, payments, protectedTransactions, visitSafety, wallet };
}

function createEscrowPrismaStub(input: { blockReleasePending?: boolean } = {}) {
  const rows = new Map<string, Record<string, unknown>>();

  return {
    rows,
    escrowTransaction: {
      async upsert(args: any) {
        const id = args.where.id;
        const existing = rows.get(id);
        const data = {
          ...(existing || {}),
          ...(existing ? args.update : args.create),
          id,
          createdAt: existing?.createdAt || new Date(),
          updatedAt: new Date(),
        };
        rows.set(id, data);
        return data;
      },
      async updateMany(args: any) {
        const row = rows.get(args.where.id);
        if (!row || row.status !== args.where.status) {
          return { count: 0 };
        }

        if (input.blockReleasePending && args.data.status === 'release_pending') {
          return { count: 0 };
        }

        rows.set(args.where.id, {
          ...row,
          ...args.data,
          updatedAt: new Date(),
        });
        return { count: 1 };
      },
      async findUnique(args: any) {
        return rows.get(args.where.id) || null;
      },
      async findMany(args: any = {}) {
        const records = Array.from(rows.values());
        const dueAt =
          args.where?.OR?.[0]?.paymentExpiresAt?.lte ||
          args.where?.OR?.[1]?.autoReleaseAt?.lte;
        if (!args.where?.OR || !dueAt) {
          return records;
        }

        return records.filter((row) => {
          if (
            row.status === 'awaiting_payment' &&
            row.paymentExpiresAt instanceof Date &&
            row.paymentExpiresAt <= dueAt
          ) {
            return true;
          }

          return (
            row.status === 'funded_held' &&
            row.autoReleaseAt instanceof Date &&
            row.autoReleaseAt <= dueAt
          );
        });
      },
    },
  };
}

function requiredTransaction(result: Awaited<ReturnType<InstanceType<typeof ProtectedTransactionsService>['checkout']>>) {
  assert.equal(result.mode, 'escrow');
  assert.ok(result.transaction);
  assert.ok(result.paymentIntent);
  return {
    transaction: result.transaction,
    paymentReference: result.paymentIntent.reference as string,
  };
}

test('escrow fee tiers are configurable and respect boundaries', () => {
  const { protectedTransactions } = createServices();

  assert.equal(protectedTransactions.quote({ amount: 9999, protectionPreference: 'escrow' }).escrowFeeAmount, 200);
  assert.equal(protectedTransactions.quote({ amount: 10000, protectionPreference: 'escrow' }).escrowFeeAmount, 500);
  assert.equal(protectedTransactions.quote({ amount: 50000, protectionPreference: 'escrow' }).escrowFeeAmount, 1000);
  assert.equal(protectedTransactions.quote({ amount: 200000, protectionPreference: 'escrow' }).escrowFeeAmount, 2000);
  assert.equal(protectedTransactions.quote({ amount: 500000, protectionPreference: 'escrow' }).escrowFeeAmount, 4000);

  protectedTransactions.configureFeeTiers([
    { id: 'test-small', minAmount: 0, maxAmount: 99, feeAmount: 1 },
    { id: 'test-large', minAmount: 100, feeAmount: 2 },
  ]);
  assert.equal(protectedTransactions.quote({ amount: 120, protectionPreference: 'escrow' }).escrowFeeAmount, 2);
});

test('direct checkout remains available by default', async () => {
  const { protectedTransactions } = createServices();

  const result = await protectedTransactions.checkout({
    amount: 24000,
    buyerId: 'buyer-direct',
    recipientId: 'provider-direct',
    recipientType: 'professional',
    protectionPreference: 'direct',
  });

  assert.equal(result.mode, 'direct');
  assert.equal(result.transaction, undefined);
  assert.equal(result.paymentIntent?.amount, 24000);
});

test('protected webhook funding holds escrow without wallet settlement', async () => {
  const { payments, protectedTransactions, wallet } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 24000,
      buyerId: 'buyer-held',
      recipientId: 'provider-held',
      recipientType: 'professional',
      entityType: 'provider_service',
      entityId: 'service-held',
      purpose: 'consultation',
    }),
  );

  const webhook = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-held',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });

  assert.equal(webhook.accepted, true);
  assert.equal(webhook.settlement, undefined);
  assert.equal(protectedTransactions.getTransaction(transaction.id)?.status, 'funded_held');
  assert.equal(wallet.getLedger().length, 0);
});

test('released escrow chargebacks reverse principal and fee accounting safely', async () => {
  const { payments, protectedTransactions, wallet } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 20000,
      buyerId: 'buyer-escrow-chargeback',
      recipientId: 'provider-escrow-chargeback',
      recipientType: 'professional',
      entityType: 'provider_service',
      entityId: 'service-escrow-chargeback',
      purpose: 'consultation',
    }),
  );

  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-escrow-chargeback-paid',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });
  const released = await protectedTransactions.release(transaction.id, {
    method: 'admin_override',
    actorId: 'admin-escrow-release',
    actorRole: 'admin',
    idempotencyKey: 'escrow-chargeback-release',
  });
  assert.equal(released.transaction.status, 'released');
  assert.equal(wallet.getWallet('provider-escrow-chargeback', 'professional').availableBalance, 12000);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 8500);

  const reversed = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-escrow-chargeback-reversed',
    reference: paymentReference,
    status: 'reversed',
    payload: {},
  });
  const replayed = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-escrow-chargeback-replayed',
    reference: paymentReference,
    status: 'reversed',
    payload: {},
  });

  assert.equal(protectedTransactions.getTransaction(transaction.id)?.status, 'refunded');
  assert.equal(wallet.getWallet('provider-escrow-chargeback', 'professional').availableBalance, 0);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 0);
  assert.equal((reversed.reversal as any).settlementReversal.fullyReversed, true);
  assert.equal((replayed.reversal as any).alreadyRefunded, true);
  assert.equal(
    wallet.getLedger('provider-escrow-chargeback').filter((entry) => entry.reason === 'refund').length,
    1,
  );
});

test('duplicate paid webhooks retry protected settlement after an interrupted first attempt', async () => {
  const wallet = new WalletService();
  const payments = new PaymentService(wallet);
  let attempts = 0;

  payments.registerProtectedSettlementHandler(async (transaction) => {
    attempts += 1;
    if (attempts === 1) {
      throw new Error('interrupted settlement');
    }

    return wallet.settlePayment({
      amount: transaction.amount,
      recipientId: 'provider-webhook-retry',
      recipientType: 'professional',
      reference: `retry:${transaction.reference}`,
    });
  });

  payments.initializePayment({
    amount: 24000,
    reference: 'pay-webhook-retry',
    provider: 'paystack',
    purpose: 'consultation',
    metadata: { protectedTransactionId: 'escrow-webhook-retry' },
  });

  await assert.rejects(
    payments.processWebhook({
      provider: 'paystack',
      eventId: 'evt-webhook-retry',
      reference: 'pay-webhook-retry',
      status: 'success',
      payload: {},
    }),
    /interrupted settlement/,
  );

  const duplicate = await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-webhook-retry',
    reference: 'pay-webhook-retry',
    status: 'success',
    payload: {},
  });

  assert.equal(duplicate.duplicate, true);
  assert.equal(attempts, 2);
  assert.equal(wallet.getLedger().length, 2);
});

test('late failed webhooks cannot regress a paid protected transaction', async () => {
  const { payments, protectedTransactions } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 25000,
      buyerId: 'buyer-late-fail',
      recipientId: 'provider-late-fail',
      recipientType: 'professional',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-late-success',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-late-failure',
    reference: paymentReference,
    status: 'failed',
    payload: {},
  });

  assert.equal(payments.getTransaction(paymentReference)?.status, 'paid');
  assert.equal(protectedTransactions.getTransaction(transaction.id)?.status, 'funded_held');
});

test('release validates PIN, settles principal once, and credits escrow fee idempotently', async () => {
  const { payments, protectedTransactions, wallet } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 50000,
      buyerId: 'buyer-release',
      recipientId: 'provider-release',
      recipientType: 'professional',
      entityType: 'provider_service',
      entityId: 'service-release',
      purpose: 'consultation',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-release',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });

  const challenge = await protectedTransactions.createReleaseChallenge(transaction.id, {
    method: 'pin',
    actorId: 'buyer-release',
  });
  const [first, second] = await Promise.all([
    protectedTransactions.release(transaction.id, {
      challengeId: challenge.id,
      code: challenge.secret,
      method: 'pin',
      actorId: 'buyer-release',
      idempotencyKey: 'release-once-a',
    }),
    protectedTransactions.release(transaction.id, {
      challengeId: challenge.id,
      code: challenge.secret,
      method: 'pin',
      actorId: 'buyer-release',
      idempotencyKey: 'release-once-b',
    }),
  ]);

  assert.equal(first.transaction.status, 'released');
  assert.equal(second.transaction.status, 'released');
  assert.equal(protectedTransactions.getTransaction(transaction.id)?.status, 'released');

  const feeEntries = wallet
    .getLedger()
    .filter((entry) => entry.reference === `escrow:${transaction.id}:fee`);
  assert.equal(feeEntries.length, 1);
  assert.equal(feeEntries[0].amount, 1000);
});

test('QR release and admin override release use protected release gates', async () => {
  const { payments, protectedTransactions } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const qrPaid = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 52000,
      buyerId: 'buyer-qr',
      recipientId: 'provider-qr',
      recipientType: 'professional',
      entityType: 'provider_service',
      entityId: 'service-qr',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-qr-release',
    reference: qrPaid.paymentReference,
    status: 'success',
    payload: {},
  });
  const qrChallenge = await protectedTransactions.createReleaseChallenge(qrPaid.transaction.id, {
    method: 'qr',
    actorId: 'buyer-qr',
  });
  assert.ok(qrChallenge.qrPayload?.includes(qrChallenge.id));
  const qrRelease = await protectedTransactions.release(qrPaid.transaction.id, {
    challengeId: qrChallenge.id,
    code: qrChallenge.secret,
    method: 'qr',
    actorId: 'buyer-qr',
    idempotencyKey: 'qr-release',
  });
  assert.equal(qrRelease.transaction.status, 'released');

  const adminPaid = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 33000,
      buyerId: 'buyer-admin-release',
      recipientId: 'provider-admin-release',
      recipientType: 'professional',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-admin-release',
    reference: adminPaid.paymentReference,
    status: 'success',
    payload: {},
  });
  await assert.rejects(
    protectedTransactions.release(adminPaid.transaction.id, {
      method: 'admin_override',
      actorId: 'buyer-admin-release',
      actorRole: 'member',
      idempotencyKey: 'admin-release-rejected',
    }),
    /admin or moderator/,
  );
  const adminRelease = await protectedTransactions.release(adminPaid.transaction.id, {
    method: 'admin_override',
    actorId: 'admin-release',
    actorRole: 'admin',
    idempotencyKey: 'admin-release-approved',
  });
  assert.equal(adminRelease.transaction.status, 'released');
});

test('auto-release timeout settles funded escrow after release window', async () => {
  const { payments, protectedTransactions } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });
  const paid = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 44000,
      buyerId: 'buyer-auto-release',
      recipientId: 'provider-auto-release',
      recipientType: 'professional',
      autoReleaseHours: 1,
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-auto-release',
    reference: paid.paymentReference,
    status: 'success',
    payload: {},
  });

  const result = await protectedTransactions.runTimeouts('2030-01-01T00:00:00.000Z');

  assert.equal(result.autoReleased.length, 1);
  assert.equal(protectedTransactions.getTransaction(paid.transaction.id)?.status, 'released');
});

test('stale database transition blocks release before wallet settlement', async () => {
  const prisma = createEscrowPrismaStub({ blockReleasePending: true });
  const { payments, protectedTransactions, wallet } = createServices(prisma);
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 22000,
      buyerId: 'buyer-stale-release',
      recipientId: 'provider-stale-release',
      recipientType: 'professional',
      entityType: 'provider_service',
      entityId: 'service-stale-release',
      purpose: 'consultation',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-stale-release',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });

  const challenge = await protectedTransactions.createReleaseChallenge(transaction.id, {
    method: 'pin',
    actorId: 'buyer-stale-release',
  });

  await assert.rejects(
    protectedTransactions.release(transaction.id, {
      challengeId: challenge.id,
      code: challenge.secret,
      method: 'pin',
      actorId: 'buyer-stale-release',
      idempotencyKey: 'release-stale-db',
    }),
    /status changed/,
  );

  assert.equal(wallet.getLedger().length, 0);
  assert.equal(protectedTransactions.getTransaction(transaction.id)?.status, 'funded_held');
});

test('cross-worker release pending state blocks duplicate settlement attempts', async () => {
  const prisma = createEscrowPrismaStub();
  const { payments, protectedTransactions, wallet } = createServices(prisma);
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 22000,
      buyerId: 'buyer-cross-worker',
      recipientId: 'provider-cross-worker',
      recipientType: 'professional',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-cross-worker',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });

  const challenge = await protectedTransactions.createReleaseChallenge(transaction.id, {
    method: 'pin',
    actorId: 'buyer-cross-worker',
  });
  const persisted = prisma.rows.get(transaction.id);
  assert.ok(persisted);
  persisted.status = 'release_pending';

  await assert.rejects(
    protectedTransactions.release(transaction.id, {
      challengeId: challenge.id,
      code: challenge.secret,
      method: 'pin',
      actorId: 'buyer-cross-worker',
      idempotencyKey: 'cross-worker-release',
    }),
    /already being processed/,
  );
  assert.equal(wallet.getLedger().length, 0);
});

test('timeout sweep resumes stale release-pending escrow with idempotent wallet settlement', async () => {
  const { payments, protectedTransactions, wallet } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 36000,
      buyerId: 'buyer-release-recovery',
      recipientId: 'provider-release-recovery',
      recipientType: 'professional',
      entityType: 'provider_service',
      entityId: 'service-release-recovery',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-release-recovery',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });
  await (protectedTransactions as any).transitionTransaction(transaction.id, 'release_pending', {
    reason: 'simulated_interrupted_release',
    idempotencyKey: 'simulated-release-pending',
  });

  const recovered = await protectedTransactions.runTimeouts('2030-01-01T00:00:00.000Z');

  assert.equal(recovered.recoveredReleasePending.length, 1);
  assert.equal(protectedTransactions.getTransaction(transaction.id)?.status, 'released');
  assert.equal(
    wallet.getLedger().filter((entry) => entry.reference === `escrow:${transaction.id}:principal`).length,
    2,
  );
  assert.equal(
    wallet.getLedger().filter((entry) => entry.reference === `escrow:${transaction.id}:fee`).length,
    1,
  );

  const replayed = await protectedTransactions.runTimeouts('2030-01-01T00:30:00.000Z');
  assert.equal(replayed.recoveredReleasePending.length, 0);
});

test('timeout sweep hydrates due escrow rows from persistence before expiring them', async () => {
  const prisma = createEscrowPrismaStub();
  const { protectedTransactions } = createServices(prisma);
  prisma.rows.set('escrow-timeout-hydrated', {
    id: 'escrow-timeout-hydrated',
    protectedReference: 'LN-ESCROW-TIMEOUT',
    paymentReference: 'pay-timeout-hydrated',
    buyerId: 'buyer-timeout',
    recipientId: 'provider-timeout',
    recipientType: 'professional',
    entityType: 'provider_service',
    entityId: 'service-timeout',
    status: 'awaiting_payment',
    protectionMode: 'escrow_required',
    principalAmount: 15000,
    escrowFeeAmount: 500,
    totalPaymentAmount: 15500,
    currency: 'NGN',
    paymentExpiresAt: new Date('2029-12-31T20:00:00.000Z'),
    metadata: {},
    createdAt: new Date('2029-12-31T19:00:00.000Z'),
    updatedAt: new Date('2029-12-31T19:00:00.000Z'),
  });

  const result = await protectedTransactions.runTimeouts('2030-01-01T00:00:00.000Z');

  assert.equal(result.expired.length, 1);
  assert.equal(result.expired[0].id, 'escrow-timeout-hydrated');
  assert.equal(protectedTransactions.getTransaction('escrow-timeout-hydrated')?.status, 'expired');
});

test('failed protected payments do not fund escrow', async () => {
  const { payments, protectedTransactions } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 12000,
      buyerId: 'buyer-failed',
      recipientId: 'provider-failed',
      recipientType: 'professional',
    }),
  );

  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-failed',
    reference: paymentReference,
    status: 'failed',
    payload: {},
  });

  assert.equal(protectedTransactions.getTransaction(transaction.id)?.status, 'awaiting_payment');
});

test('disputes freeze release and require funded participant disputes', async () => {
  const { payments, protectedTransactions } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const unpaid = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 16000,
      buyerId: 'buyer-unpaid-dispute',
      recipientId: 'provider-unpaid-dispute',
      recipientType: 'professional',
    }),
  );
  await assert.rejects(
    protectedTransactions.openDispute(unpaid.transaction.id, {
      openedById: 'buyer-unpaid-dispute',
      reason: 'too early',
    }),
    /after funding/,
  );

  const paid = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 18000,
      buyerId: 'buyer-dispute',
      recipientId: 'provider-dispute',
      recipientType: 'professional',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-dispute',
    reference: paid.paymentReference,
    status: 'success',
    payload: {},
  });
  const challenge = await protectedTransactions.createReleaseChallenge(paid.transaction.id, {
    method: 'pin',
    actorId: 'buyer-dispute',
  });
  const { dispute } = await protectedTransactions.openDispute(paid.transaction.id, {
    openedById: 'buyer-dispute',
    reason: 'completion evidence mismatch',
  });

  const evidenceIntent = protectedTransactions.createEvidenceUploadIntent(dispute.id, {
    submittedById: 'provider-dispute',
    evidenceType: 'completion_photo',
    sha256: 'a'.repeat(64),
    mimeType: 'application/pdf',
    metadata: { caseNote: 'arrival mismatch' },
  });
  assert.equal(evidenceIntent.evidence.evidenceType, 'completion_photo');
  assert.ok(evidenceIntent.uploadIntent);

  assert.throws(
    () =>
      protectedTransactions.createEvidenceUploadIntent(dispute.id, {
        submittedById: 'outsider-dispute',
        sha256: 'b'.repeat(64),
      }),
    /participants/,
  );

  await assert.rejects(
    protectedTransactions.transitionDispute(dispute.id, {
      status: 'under_review',
      actorId: 'buyer-dispute',
      actorRole: 'member',
    }),
    /admin or moderator/,
  );

  const transitioned = await protectedTransactions.transitionDispute(dispute.id, {
    status: 'under_review',
    actorId: 'moderator-dispute',
    actorRole: 'moderator',
    metadata: { queue: 'trust' },
  });
  assert.equal(transitioned.dispute.status, 'under_review');

  await assert.rejects(
    protectedTransactions.release(paid.transaction.id, {
      challengeId: challenge.id,
      code: challenge.secret,
      method: 'pin',
      actorId: 'buyer-dispute',
      idempotencyKey: 'disputed-release',
    }),
    /frozen/,
  );
});

test('dispute resolutions release or freeze accounting states through admin review', async () => {
  const { payments, protectedTransactions } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });

  const releasePaid = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 26000,
      buyerId: 'buyer-resolved-release',
      recipientId: 'provider-resolved-release',
      recipientType: 'professional',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-resolved-release',
    reference: releasePaid.paymentReference,
    status: 'success',
    payload: {},
  });
  const releaseDispute = await protectedTransactions.openDispute(releasePaid.transaction.id, {
    openedById: 'buyer-resolved-release',
    reason: 'resolve in favor of provider',
  });
  const released = await protectedTransactions.transitionDispute(releaseDispute.dispute.id, {
    status: 'resolved_released',
    actorId: 'admin-resolved-release',
    actorRole: 'admin',
    resolution: { outcome: 'provider_completed' },
  });
  assert.equal((released as any).release.transaction.status, 'released');

  for (const status of ['resolved_refunded', 'resolved_split'] as const) {
    const paid = requiredTransaction(
      await protectedTransactions.checkout({
        amount: status === 'resolved_refunded' ? 27000 : 28000,
        buyerId: `buyer-${status}`,
        recipientId: `provider-${status}`,
        recipientType: 'professional',
      }),
    );
    await payments.processWebhook({
      provider: 'paystack',
      eventId: `evt-${status}`,
      reference: paid.paymentReference,
      status: 'success',
      payload: {},
    });
    const dispute = await protectedTransactions.openDispute(paid.transaction.id, {
      openedById: paid.transaction.buyerId,
      reason: status,
    });
    await protectedTransactions.transitionDispute(dispute.dispute.id, {
      status,
      actorId: 'admin-refund',
      actorRole: 'admin',
      resolution: { outcome: status },
    });
    assert.equal(protectedTransactions.getTransaction(paid.transaction.id)?.status, 'refunded');
  }
});

test('persisted active dispute guard prevents duplicate active disputes', async () => {
  const prisma = {
    ...createEscrowPrismaStub(),
    escrowDispute: {
      async findFirst(args: any) {
        return {
          id: 'dispute-persisted-active',
          escrowId: args.where.escrowId,
          openedById: 'buyer-persisted-dispute',
          status: 'open',
          reason: 'already open elsewhere',
          severity: 'medium',
          createdAt: new Date('2030-01-01T00:00:00.000Z'),
          updatedAt: new Date('2030-01-01T00:00:00.000Z'),
        };
      },
      async upsert() {
        throw new Error('duplicate active dispute should not be inserted');
      },
    },
  };
  const { payments, protectedTransactions } = createServices(prisma);
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });
  const paid = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 19000,
      buyerId: 'buyer-persisted-dispute',
      recipientId: 'provider-persisted-dispute',
      recipientType: 'professional',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-persisted-dispute',
    reference: paid.paymentReference,
    status: 'success',
    payload: {},
  });

  const result = await protectedTransactions.openDispute(paid.transaction.id, {
    openedById: 'buyer-persisted-dispute',
    reason: 'new duplicate request',
  });

  assert.equal(result.dispute.id, 'dispute-persisted-active');
});

test('protected transaction actor access guards reject outsiders and non-buyer release', async () => {
  const { payments, protectedTransactions } = createServices();
  protectedTransactions.upsertPolicy({
    scope: 'platform',
    scopeId: 'default',
    mode: 'escrow_required',
  });
  const paid = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 21000,
      buyerId: 'buyer-access',
      recipientId: 'provider-access',
      recipientType: 'professional',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-access',
    reference: paid.paymentReference,
    status: 'success',
    payload: {},
  });

  assert.throws(
    () => protectedTransactions.getTransaction(paid.transaction.id, 'outsider-access'),
    /not visible/,
  );
  await assert.rejects(
    protectedTransactions.createReleaseChallenge(paid.transaction.id, {
      method: 'pin',
      actorId: 'provider-access',
    }),
    /buyer actor/,
  );
});

test('visit safety check-in, no-checkout detection, and checkout preserve flags', () => {
  const { visitSafety } = createServices();
  const session = visitSafety.createSession({
    participantId: 'patient-visit',
    providerId: 'provider-visit',
    expectedDurationMinutes: 1,
    metadata: {
      address: 'private address',
      latitude: 1,
      operationalNote: 'front desk notified',
    },
  });

  assert.equal(session.metadata?.address, undefined);
  assert.equal(session.metadata?.operationalNote, 'front desk notified');

  const checkedIn = visitSafety.checkIn(session.id, {
    actorId: 'patient-visit',
    latitude: 6.45,
    longitude: 3.39,
  });
  assert.equal(checkedIn.session.status, 'checked_in');

  const detection = visitSafety.detectNoCheckouts('2030-01-01T00:00:00.000Z');
  assert.equal(detection.flagged.length, 1);
  assert.equal(detection.flagged[0].status, 'no_checkout');

  const checkedOut = visitSafety.checkOut(session.id, { actorId: 'patient-visit' });
  assert.equal(checkedOut.session.suspicious, true);
  assert.ok(checkedOut.session.suspiciousReasons.includes('no_checkout_detected'));
});

test('visit safety GPS, admin notes, and participant visibility preserve privacy', () => {
  const { visitSafety } = createServices();
  const session = visitSafety.createSession({
    participantId: 'patient-gps',
    providerId: 'provider-gps',
    expectedDurationMinutes: 45,
  });

  assert.throws(
    () => visitSafety.getSession(session.id, 'outsider-gps'),
    /not visible/,
  );
  assert.throws(
    () => visitSafety.checkIn(session.id, { actorId: 'outsider-gps' }),
    /not available/,
  );

  visitSafety.checkIn(session.id, {
    actorId: 'patient-gps',
    latitude: 6.45,
    longitude: 3.39,
  });
  const gps = visitSafety.logGps(session.id, {
    actorId: 'patient-gps',
    latitude: 6.46,
    longitude: 3.4,
    metadata: {
      address: 'private street',
      operationalNote: 'gate opened',
    },
  });
  assert.equal(gps.log.metadata?.address, undefined);
  assert.equal(gps.log.metadata?.operationalNote, 'gate opened');

  const note = visitSafety.addAdminNote(session.id, {
    actorId: 'admin-gps',
    note: 'reviewed redacted path',
    escalate: true,
  });
  assert.equal(note.session.status, 'escalated');
  assert.ok(note.session.suspiciousReasons.includes('admin_escalated'));

  const visibleToModerator = visitSafety.getSession(session.id, 'moderator-gps', 'moderator');
  assert.equal(visibleToModerator.id, session.id);
});

test('visit safety hydrates persisted active sessions and logs for no-checkout scans', async () => {
  const prisma = {
    visitSafetySession: {
      async findMany() {
        return [
          {
            id: 'visit_safety_hydrated',
            participantId: 'patient-hydrated',
            providerId: 'provider-hydrated',
            entityType: 'consultation',
            entityId: 'consultation-hydrated',
            status: 'checked_in',
            expectedStartedAt: new Date('2029-12-31T20:00:00.000Z'),
            expectedDurationMinutes: 1,
            checkedInAt: new Date('2029-12-31T20:00:00.000Z'),
            checkedOutAt: null,
            durationSeconds: null,
            suspicious: false,
            suspiciousReasons: [],
            noCheckoutDetectedAt: null,
            metadata: {
              address: 'private address',
              operationalNote: 'night shift',
            },
            createdAt: new Date('2029-12-31T19:55:00.000Z'),
            updatedAt: new Date('2029-12-31T20:00:00.000Z'),
          },
        ];
      },
      async upsert() {
        return {};
      },
    },
    visitSafetyLog: {
      async findMany() {
        return [
          {
            id: 'visit_log_hydrated',
            sessionId: 'visit_safety_hydrated',
            eventType: 'arrival_check_in',
            latitude: '6.4500000',
            longitude: '3.3900000',
            accuracyMeters: '12.50',
            actorId: 'patient-hydrated',
            metadata: {
              latitude: 6.45,
              operationalNote: 'arrived',
            },
            createdAt: new Date('2029-12-31T20:00:00.000Z'),
          },
        ];
      },
      async upsert() {
        return {};
      },
    },
  };
  const visitSafety = new VisitSafetyService(undefined, undefined, undefined, prisma as any);

  await visitSafety.onModuleInit();

  const hydrated = visitSafety.getSession('visit_safety_hydrated', 'patient-hydrated');
  assert.equal(hydrated.status, 'checked_in');
  assert.equal(hydrated.metadata?.address, undefined);
  assert.equal(hydrated.metadata?.operationalNote, 'night shift');
  const hydratedLogs = visitSafety.listLogs('visit_safety_hydrated');
  assert.equal(hydratedLogs.length, 1);
  assert.equal(hydratedLogs[0].latitude, 6.45);
  assert.equal(hydratedLogs[0].metadata?.latitude, undefined);

  const detection = visitSafety.detectNoCheckouts('2030-01-01T00:00:00.000Z');
  assert.equal(detection.flagged.length, 1);
  assert.equal(detection.flagged[0].status, 'no_checkout');
  assert.ok(
    visitSafety
      .listLogs('visit_safety_hydrated')
      .some((log) => log.eventType === 'no_checkout_detected'),
  );
});

// --- P1-1 escrow durability regression suite -------------------------------
// Every escrow money-state transition (funded/released/refunded/disputed) must
// persist synchronously and fail closed. Before the fix the persistTransaction
// call was `void ...persistTransaction(x).catch(() => undefined)` — a
// fire-and-forget write that swallowed DB failures and could not be rehydrated.

function createFailingEscrowPrismaStub() {
  const base = createEscrowPrismaStub();
  const failUpsertStatuses = new Set<string>();
  const txn = base.escrowTransaction;

  return {
    rows: base.rows,
    failPersistForStatus(status: string) {
      failUpsertStatuses.add(status);
    },
    escrowTransaction: {
      ...txn,
      async upsert(args: any) {
        const status = args?.update?.status ?? args?.create?.status;
        if (failUpsertStatuses.has(status)) {
          throw new Error(`simulated escrow persistence failure for status ${status}`);
        }
        return txn.upsert(args);
      },
    },
  };
}

test('P1-1: a DB failure while persisting a release is not swallowed (fail closed)', async () => {
  const prisma = createFailingEscrowPrismaStub();
  const { payments, protectedTransactions } = createServices(prisma);
  protectedTransactions.upsertPolicy({ scope: 'platform', scopeId: 'default', mode: 'escrow_required' });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 20000,
      buyerId: 'buyer-rel-fail',
      recipientId: 'provider-rel-fail',
      recipientType: 'professional',
      entityType: 'provider_service',
      entityId: 'svc-rel-fail',
      purpose: 'consultation',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-rel-fail-paid',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });

  prisma.failPersistForStatus('released');
  await assert.rejects(
    protectedTransactions.release(transaction.id, {
      method: 'admin_override',
      actorId: 'admin-rel-fail',
      actorRole: 'admin',
      idempotencyKey: 'rel-fail-key',
    }),
    /simulated escrow persistence failure/,
  );
});

test('P1-1: a DB failure while persisting a refund is not swallowed (fail closed)', async () => {
  const prisma = createFailingEscrowPrismaStub();
  const { payments, protectedTransactions } = createServices(prisma);
  protectedTransactions.upsertPolicy({ scope: 'platform', scopeId: 'default', mode: 'escrow_required' });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 20000,
      buyerId: 'buyer-ref-fail',
      recipientId: 'provider-ref-fail',
      recipientType: 'professional',
      entityType: 'provider_service',
      entityId: 'svc-ref-fail',
      purpose: 'consultation',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-ref-fail-paid',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });
  await protectedTransactions.release(transaction.id, {
    method: 'admin_override',
    actorId: 'admin-ref',
    actorRole: 'admin',
    idempotencyKey: 'ref-rel-key',
  });

  prisma.failPersistForStatus('refunded');
  await assert.rejects(
    protectedTransactions.handleReversedPayment(
      {
        reference: paymentReference,
        provider: 'paystack',
        updatedAt: new Date().toISOString(),
        metadata: { protectedTransactionId: transaction.id },
      } as any,
      'reversed',
    ),
    /simulated escrow persistence failure/,
  );
});

test('P1-1: concurrent release attempts settle the escrow exactly once', async () => {
  const prisma = createEscrowPrismaStub();
  const { payments, protectedTransactions, wallet } = createServices(prisma);
  protectedTransactions.upsertPolicy({ scope: 'platform', scopeId: 'default', mode: 'escrow_required' });

  const { transaction, paymentReference } = requiredTransaction(
    await protectedTransactions.checkout({
      amount: 20000,
      buyerId: 'buyer-conc',
      recipientId: 'provider-conc',
      recipientType: 'professional',
      entityType: 'provider_service',
      entityId: 'svc-conc',
      purpose: 'consultation',
    }),
  );
  await payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-conc-paid',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });

  const results = await Promise.allSettled([
    protectedTransactions.release(transaction.id, {
      method: 'admin_override',
      actorId: 'admin-conc-1',
      actorRole: 'admin',
      idempotencyKey: 'conc-1',
    }),
    protectedTransactions.release(transaction.id, {
      method: 'admin_override',
      actorId: 'admin-conc-2',
      actorRole: 'admin',
      idempotencyKey: 'conc-2',
    }),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  assert.ok(fulfilled.length >= 1, 'at least one release must succeed');
  assert.equal(protectedTransactions.getTransaction(transaction.id)?.status, 'released');
  // Settlement is idempotent per reference, so the provider is paid exactly once.
  assert.equal(wallet.getWallet('provider-conc', 'professional').availableBalance, 12000);
  assert.equal(wallet.getWallet('platform:fees', 'platform').availableBalance, 8500);
});

test('P1-1: released state survives a restart via durable rehydrate', async () => {
  const prisma = createEscrowPrismaStub();
  const first = createServices(prisma);
  first.protectedTransactions.upsertPolicy({ scope: 'platform', scopeId: 'default', mode: 'escrow_required' });

  const { transaction, paymentReference } = requiredTransaction(
    await first.protectedTransactions.checkout({
      amount: 20000,
      buyerId: 'buyer-restart',
      recipientId: 'provider-restart',
      recipientType: 'professional',
      entityType: 'provider_service',
      entityId: 'svc-restart',
      purpose: 'consultation',
    }),
  );
  await first.payments.processWebhook({
    provider: 'paystack',
    eventId: 'evt-restart-paid',
    reference: paymentReference,
    status: 'success',
    payload: {},
  });
  await first.protectedTransactions.release(transaction.id, {
    method: 'admin_override',
    actorId: 'admin-restart',
    actorRole: 'admin',
    idempotencyKey: 'restart-key',
  });
  assert.equal(first.protectedTransactions.getTransaction(transaction.id)?.status, 'released');

  // Simulate a process restart: a brand-new service rehydrates from the same
  // durable rows. If the release had been fire-and-forget, the row would still
  // read funded_held (or be missing) after the restart.
  const second = createServices(prisma);
  await second.protectedTransactions.onModuleInit();
  assert.equal(second.protectedTransactions.getTransaction(transaction.id)?.status, 'released');
});
