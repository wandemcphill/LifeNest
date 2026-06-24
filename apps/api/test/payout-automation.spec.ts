import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(): void {} error(): void {} log(): void {} verbose(): void {} warn(): void {} },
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

moduleWithLoad._load = function loadWithStubs(request: string, parent: NodeModule | null, isMain: boolean) {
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
  if (request.includes('notifications/notification.service')) {
    return { NotificationService: class NotificationService {} };
  }
  if (request.includes('audit/audit.service')) {
    return { AuditService: class AuditService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import('../src/modules/wallet/wallet.service');
const { PayoutService } = require('../src/modules/payments/payout.service') as typeof import('../src/modules/payments/payout.service');
const { PaymentProviderRegistry } = require('../src/modules/payments/providers/provider-registry') as typeof import('../src/modules/payments/providers/provider-registry');
const { KorapayProvider } = require('../src/modules/payments/providers/korapay.provider') as typeof import('../src/modules/payments/providers/korapay.provider');
const { PaystackProvider } = require('../src/modules/payments/providers/paystack.provider') as typeof import('../src/modules/payments/providers/paystack.provider');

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

const silent = { warn() {}, log() {} };

async function fundedWallet(amount: number) {
  const wallet = new WalletService();
  await wallet.recordCredit({
    accountId: 'creator-1',
    accountType: 'creator',
    amount,
    reference: `seed-${amount}`,
  });
  return wallet;
}

function destination() {
  return { accountNumber: '0123456789', bankCode: '058', accountName: 'Test Creator' };
}

function stubProvider(name: 'paystack' | 'korapay', impl: () => Promise<any>) {
  return { disburse: async () => impl() } as any;
}

test('successful payout: atomic debit then provider success marks paid', async () => {
  const wallet = await fundedWallet(10000);
  const registry = new PaymentProviderRegistry({ autoFailover: true }, silent);
  let calls = 0;
  const paystack = stubProvider('paystack', async () => {
    calls += 1;
    return { provider: 'paystack', status: 'success', providerReference: 'ps-transfer-1', raw: {} };
  });
  const service = new PayoutService(wallet, registry, paystack, stubProvider('korapay', async () => ({})) as any);

  const result = await service.executePayout({
    accountId: 'creator-1',
    accountType: 'creator',
    amount: 4000,
    provider: 'paystack',
    destination: destination(),
  });

  assert.equal(result.payout?.status, 'paid');
  assert.equal(result.payout?.providerReference, 'ps-transfer-1');
  assert.equal(calls, 1);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 6000);
});

test('provider failure keeps payout processing with debit intact (no double debit, retryable)', async () => {
  const wallet = await fundedWallet(10000);
  const registry = new PaymentProviderRegistry({ autoFailover: false }, silent);
  let attempts = 0;
  const paystack = stubProvider('paystack', async () => {
    attempts += 1;
    throw new Error('paystack 503');
  });
  const service = new PayoutService(wallet, registry, paystack, stubProvider('korapay', async () => ({})) as any);

  const result = await service.executePayout({
    accountId: 'creator-1',
    accountType: 'creator',
    amount: 4000,
    provider: 'paystack',
    destination: destination(),
  });

  assert.equal(result.payout?.status, 'processing');
  assert.match(result.attemptError ?? '', /paystack 503/);
  assert.equal(attempts, 1);
  // Debited once, not reversed (retryable).
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 6000);
});

test('retry flow: a processing payout re-attempts without re-debiting', async () => {
  const wallet = await fundedWallet(10000);
  const registry = new PaymentProviderRegistry({ autoFailover: false }, silent);
  let attempts = 0;
  const paystack = stubProvider('paystack', async () => {
    attempts += 1;
    if (attempts === 1) {
      throw new Error('transient');
    }
    return { provider: 'paystack', status: 'success', providerReference: 'ps-retry-1', raw: {} };
  });
  const service = new PayoutService(wallet, registry, paystack, stubProvider('korapay', async () => ({})) as any);

  const first = await service.executePayout({
    accountId: 'creator-1',
    accountType: 'creator',
    amount: 4000,
    provider: 'paystack',
    destination: destination(),
  });
  assert.equal(first.payout?.status, 'processing');

  const retried = await service.retryPayout(first.payout!.id);
  assert.equal(retried.payout?.status, 'paid');
  assert.equal(attempts, 2);
  // Still only one debit total.
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 6000);
});

test('duplicate webhook finalizes the payout exactly once', async () => {
  const wallet = await fundedWallet(10000);
  const registry = new PaymentProviderRegistry({ autoFailover: false }, silent);
  const paystack = stubProvider('paystack', async () => ({
    provider: 'paystack',
    status: 'pending',
    providerReference: 'ps-pending-1',
    raw: {},
  }));
  const service = new PayoutService(wallet, registry, paystack, stubProvider('korapay', async () => ({})) as any);

  const created = await service.executePayout({
    accountId: 'creator-1',
    accountType: 'creator',
    amount: 4000,
    provider: 'paystack',
    destination: destination(),
  });
  assert.equal(created.payout?.status, 'processing');

  const first = await service.handlePayoutWebhook({
    provider: 'paystack',
    eventId: 'evt-1',
    payoutId: created.payout!.id,
    status: 'success',
    providerReference: 'ps-final-1',
  });
  const replay = await service.handlePayoutWebhook({
    provider: 'paystack',
    eventId: 'evt-1',
    payoutId: created.payout!.id,
    status: 'success',
    providerReference: 'ps-final-1',
  });

  assert.equal(first.applied, true);
  assert.equal(first.payout?.status, 'paid');
  assert.equal(replay.applied, false);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 6000);
});

test('failed webhook reverses the debit (refund to wallet)', async () => {
  const wallet = await fundedWallet(10000);
  const registry = new PaymentProviderRegistry({ autoFailover: false }, silent);
  const paystack = stubProvider('paystack', async () => ({
    provider: 'paystack',
    status: 'pending',
    raw: {},
  }));
  const service = new PayoutService(wallet, registry, paystack, stubProvider('korapay', async () => ({})) as any);

  const created = await service.executePayout({
    accountId: 'creator-1',
    accountType: 'creator',
    amount: 4000,
    provider: 'paystack',
    destination: destination(),
  });
  const failed = await service.handlePayoutWebhook({
    provider: 'paystack',
    eventId: 'evt-fail-1',
    payoutId: created.payout!.id,
    status: 'failed',
    failureReason: 'bank_rejected',
  });

  assert.equal(failed.payout?.status, 'failed');
  // Debit reversed → full balance restored.
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 10000);
});

test('insufficient balance is rejected before any provider call', async () => {
  const wallet = await fundedWallet(1000);
  const registry = new PaymentProviderRegistry({ autoFailover: false }, silent);
  let calls = 0;
  const paystack = stubProvider('paystack', async () => {
    calls += 1;
    return { provider: 'paystack', status: 'success', raw: {} };
  });
  const service = new PayoutService(wallet, registry, paystack, stubProvider('korapay', async () => ({})) as any);

  const result = await service.executePayout({
    accountId: 'creator-1',
    accountType: 'creator',
    amount: 4000,
    provider: 'paystack',
    destination: destination(),
  });

  assert.equal(result.rejection?.success, false);
  assert.equal(result.rejection?.reason, 'insufficient_funds');
  assert.equal(calls, 0);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 1000);
});

test('failover: paystack disburse throws, korapay succeeds', async () => {
  const wallet = await fundedWallet(10000);
  const registry = new PaymentProviderRegistry({ autoFailover: true }, silent);
  const paystack = stubProvider('paystack', async () => {
    throw new Error('paystack down');
  });
  const korapay = stubProvider('korapay', async () => ({
    provider: 'korapay',
    status: 'success',
    providerReference: 'kora-transfer-1',
    raw: {},
  }));
  const service = new PayoutService(wallet, registry, paystack, korapay);

  const result = await service.executePayout({
    accountId: 'creator-1',
    accountType: 'creator',
    amount: 4000,
    provider: 'paystack',
    destination: destination(),
  });

  assert.equal(result.payout?.status, 'paid');
  assert.equal(result.payout?.providerReference, 'kora-transfer-1');
});

test('end-to-end: a real KorapayProvider is invoked over HTTP (debit → live disburse → paid)', async () => {
  const wallet = await fundedWallet(10000);
  const registry = new PaymentProviderRegistry(
    { defaultProvider: 'korapay', korapayEnabled: true, paystackEnabled: false },
    silent,
  );
  const calls: any[] = [];
  // The actual production provider, with only the transport (fetch) faked, so
  // this exercises the genuine disburse() request-building + response-parsing.
  const korapay = new KorapayProvider({
    secretKey: 'sk_test_kora',
    baseUrl: 'https://kora.test/merchant',
    fetch: async (url, init) => {
      calls.push({ url, method: init.method, body: JSON.parse(String(init.body || '{}')) });
      return jsonResponse({ status: true, data: { reference: 'kora-live-1', status: 'success' } });
    },
  });
  const service = new PayoutService(wallet, registry, new PaystackProvider(), korapay);

  const result = await service.executePayout({
    accountId: 'creator-1',
    accountType: 'creator',
    amount: 4200,
    provider: 'korapay',
    destination: destination(),
  });

  assert.equal(calls.length, 1, 'Korapay disburse endpoint was actually called');
  assert.equal(calls[0].url, 'https://kora.test/merchant/api/v1/transactions/disburse');
  assert.equal(calls[0].method, 'POST');
  // PayoutService derives the provider idempotency key from the payout id.
  assert.equal(calls[0].body.reference, `payout:${result.payout?.id}`);
  assert.equal(calls[0].body.destination.bank_account.account, '0123456789');
  assert.equal(result.payout?.status, 'paid');
  assert.equal(result.payout?.providerReference, 'kora-live-1');
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 5800);
});

// --- P1-2 durable payout webhook dedup regression suite --------------------
// Before the fix, PayoutService deduped webhooks with an in-memory Set that
// (a) lost all state on restart and (b) was not shared across instances, so a
// provider retry storm or a restart could re-finalize a payout. These tests
// drive the durable PayoutWebhookInbox path with a Prisma stub.

function createPayoutInboxStub() {
  const rows = new Map<string, any>();

  function leaseSatisfied(row: any, where: any): boolean {
    if (where.status && row.status !== where.status) {
      return false;
    }
    if (Array.isArray(where.OR)) {
      const lte = where.OR.map((c: any) => c?.leaseUntil?.lte).find(Boolean);
      const leaseClear = row.leaseUntil == null || (lte && row.leaseUntil <= lte);
      if (!leaseClear) {
        return false;
      }
    }
    return true;
  }

  return {
    rows,
    payoutWebhookInbox: {
      async findUnique({ where }: any) {
        return (where.key && rows.get(where.key)) || null;
      },
      async create({ data }: any) {
        if (rows.has(data.key)) {
          const err: any = new Error('duplicate key value violates unique constraint');
          err.code = 'P2002';
          throw err;
        }
        rows.set(data.key, { ...data });
        return rows.get(data.key);
      },
      async updateMany({ where, data }: any) {
        const row = rows.get(where.key);
        if (!row || !leaseSatisfied(row, where)) {
          return { count: 0 };
        }
        for (const [k, v] of Object.entries<any>(data)) {
          if (v && typeof v === 'object' && 'increment' in v) {
            row[k] = (row[k] ?? 0) + v.increment;
          } else {
            row[k] = v;
          }
        }
        rows.set(where.key, row);
        return { count: 1 };
      },
    },
  };
}

function payoutServiceWith(wallet: any, prisma: any) {
  const registry = new PaymentProviderRegistry({ autoFailover: false }, silent);
  const paystack = stubProvider('paystack', async () => ({
    provider: 'paystack',
    status: 'pending',
    providerReference: 'ps-pending',
    raw: {},
  }));
  return new PayoutService(
    wallet,
    registry,
    paystack,
    stubProvider('korapay', async () => ({})) as any,
    undefined,
    undefined,
    prisma,
  );
}

async function seedProcessingPayout(service: any) {
  const created = await service.executePayout({
    accountId: 'creator-1',
    accountType: 'creator',
    amount: 4000,
    provider: 'paystack',
    destination: destination(),
  });
  assert.equal(created.payout?.status, 'processing');
  return created.payout!.id;
}

test('P1-2: durable inbox finalizes a replayed webhook exactly once', async () => {
  const wallet = await fundedWallet(10000);
  const inbox = createPayoutInboxStub();
  const service = payoutServiceWith(wallet, inbox);
  const payoutId = await seedProcessingPayout(service);

  const first = await service.handlePayoutWebhook({
    provider: 'paystack',
    eventId: 'evt-dup-1',
    payoutId,
    status: 'success',
    providerReference: 'ps-final-1',
  });
  const replay = await service.handlePayoutWebhook({
    provider: 'paystack',
    eventId: 'evt-dup-1',
    payoutId,
    status: 'success',
    providerReference: 'ps-final-1',
  });

  assert.equal(first.applied, true);
  assert.equal(first.payout?.status, 'paid');
  assert.equal(replay.applied, false);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 6000);

  const row = inbox.rows.get('paystack:evt-dup-1');
  assert.equal(row.status, 'processed');
  assert.equal(row.receivedCount, 2);
  assert.ok(row.processedAt);
});

test('P1-2: a second instance sharing the durable inbox does not re-finalize', async () => {
  const wallet = await fundedWallet(10000);
  const inbox = createPayoutInboxStub();
  const instanceA = payoutServiceWith(wallet, inbox);
  const instanceB = payoutServiceWith(wallet, inbox);
  const payoutId = await seedProcessingPayout(instanceA);

  const a = await instanceA.handlePayoutWebhook({
    provider: 'paystack',
    eventId: 'evt-multi-1',
    payoutId,
    status: 'success',
    providerReference: 'ps-final-1',
  });
  // Different process, fresh in-memory Set — only the durable inbox stops it.
  const b = await instanceB.handlePayoutWebhook({
    provider: 'paystack',
    eventId: 'evt-multi-1',
    payoutId,
    status: 'success',
    providerReference: 'ps-final-1',
  });

  assert.equal(a.applied, true);
  assert.equal(b.applied, false);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 6000);
});

test('P1-2: a restarted instance still dedups via the durable inbox', async () => {
  const wallet = await fundedWallet(10000);
  const inbox = createPayoutInboxStub();
  const before = payoutServiceWith(wallet, inbox);
  const payoutId = await seedProcessingPayout(before);

  const first = await before.handlePayoutWebhook({
    provider: 'paystack',
    eventId: 'evt-restart-1',
    payoutId,
    status: 'success',
    providerReference: 'ps-final-1',
  });
  assert.equal(first.applied, true);

  // Simulate a restart: brand-new service, empty in-memory Set, same DB rows.
  const afterRestart = payoutServiceWith(wallet, inbox);
  const replay = await afterRestart.handlePayoutWebhook({
    provider: 'paystack',
    eventId: 'evt-restart-1',
    payoutId,
    status: 'success',
    providerReference: 'ps-final-1',
  });

  assert.equal(replay.applied, false);
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 6000);
});

test('P1-2: a provider retry storm finalizes the payout exactly once', async () => {
  const wallet = await fundedWallet(10000);
  const inbox = createPayoutInboxStub();
  const service = payoutServiceWith(wallet, inbox);
  const payoutId = await seedProcessingPayout(service);

  const storm = await Promise.all(
    Array.from({ length: 6 }, () =>
      service.handlePayoutWebhook({
        provider: 'paystack',
        eventId: 'evt-storm-1',
        payoutId,
        status: 'success',
        providerReference: 'ps-final-1',
      }),
    ),
  );

  const applied = storm.filter((r) => r.applied);
  assert.equal(applied.length, 1);
  assert.equal(applied[0].payout?.status, 'paid');
  assert.equal(wallet.getWallet('creator-1', 'creator').availableBalance, 6000);
  assert.equal(inbox.rows.get('paystack:evt-storm-1').receivedCount, 6);
});
