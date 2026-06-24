/**
 * R1 — Fail-closed durable authority.
 *
 * Proves production cannot silently enter the legacy in-memory balance mode:
 *  - WalletService.onModuleInit throws when DATABASE_URL is set but no durable
 *    store is injected (and succeeds otherwise).
 *  - CoinLedgerService.onModuleInit throws under the same condition.
 *  - The /ready health probe reports balanceAuthority=unavailable (→ 503) when a
 *    money service is not durable-authoritative while a database is configured.
 */
import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestServiceUnavailableException extends Error {
  public readonly response: unknown;
  constructor(response?: unknown) {
    super(typeof response === 'string' ? response : JSON.stringify(response));
    this.name = 'ServiceUnavailableException';
    this.response = response;
  }
  getStatus() {
    return 503;
  }
  getResponse() {
    return this.response;
  }
}

const decoratorFactory = () => () => undefined;
const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(): void {} error(): void {} log(): void {} verbose(): void {} warn(): void {} },
  mixin: <T>(cls: T): T => cls,
  SetMetadata: () => () => undefined,
  Global: decoratorFactory,
  Inject: () => () => undefined,
  Injectable: decoratorFactory,
  Module: () => () => undefined,
  Optional: decoratorFactory,
  Controller: decoratorFactory,
  Get: decoratorFactory,
  ServiceUnavailableException: TestServiceUnavailableException,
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
  return originalLoad(request, parent, isMain);
};

const { WalletService } = require('../src/modules/wallet/wallet.service') as typeof import('../src/modules/wallet/wallet.service');
const { CoinLedgerService } = require('../src/modules/coins/coin-ledger.service') as typeof import('../src/modules/coins/coin-ledger.service');
const { HealthController } = require('../src/modules/health/health.controller') as typeof import('../src/modules/health/health.controller');

async function withDatabaseUrl<T>(fn: () => T | Promise<T>): Promise<T> {
  const prior = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'postgresql://u:p@localhost:5432/db?schema=public';
  try {
    return await fn();
  } finally {
    if (prior === undefined) {
      delete process.env.DATABASE_URL;
    } else {
      process.env.DATABASE_URL = prior;
    }
  }
}

// A minimal durable store stub (only existence matters for the boot guard).
const durableStoreStub = {
  async applyMutation() {
    return { applied: true, replayed: false, balanceAfter: 0, version: 1 };
  },
  async readBalance() {
    return undefined;
  },
  async snapshot() {
    return [];
  },
};

test('R1: WalletService refuses to start in legacy mode when DATABASE_URL is set but no durable store', async () => {
  await withDatabaseUrl(async () => {
    const wallet = new WalletService();
    await assert.rejects(() => wallet.onModuleInit(), /refusing to start/i);
    assert.equal(wallet.isDurableAuthoritative(), false);
  });
});

test('R1: WalletService boots when a durable store IS injected (DATABASE_URL set)', async () => {
  await withDatabaseUrl(async () => {
    const wallet = new WalletService(undefined, undefined, undefined, undefined, undefined, durableStoreStub as any);
    await wallet.onModuleInit();
    assert.equal(wallet.isDurableAuthoritative(), true);
  });
});

test('R1: WalletService still boots in-memory when NO database is configured (tests/dev)', async () => {
  const prior = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const wallet = new WalletService();
    await wallet.onModuleInit();
    assert.equal(wallet.isDurableAuthoritative(), false);
  } finally {
    if (prior !== undefined) {
      process.env.DATABASE_URL = prior;
    }
  }
});

test('R1: CoinLedgerService refuses to start in legacy mode when DATABASE_URL is set but no durable store', async () => {
  await withDatabaseUrl(() => {
    const coins = new CoinLedgerService();
    assert.throws(() => coins.onModuleInit(), /refusing to start/i);
    assert.equal(coins.isDurableAuthoritative(), false);
  });
});

test('R1: CoinLedgerService boots when a Prisma client (durable store) is available', async () => {
  await withDatabaseUrl(() => {
    const coins = new CoinLedgerService({ $transaction: async () => undefined } as any);
    coins.onModuleInit();
    assert.equal(coins.isDurableAuthoritative(), true);
  });
});

test('R1: /ready fails closed (balanceAuthority=unavailable) when a money service is not durable-authoritative', async () => {
  await withDatabaseUrl(async () => {
    const prismaStub = {
      $queryRaw: async () => [{ '1': 1 }],
      // First call = failed migrations (0), second = applied migrations (>0).
      $queryRawUnsafe: async (sql: string) =>
        /finished_at IS NULL/.test(sql) ? [{ count: 0 }] : [{ count: 1 }],
    };
    const queuesStub = {
      checkRedis: async () => true,
      checkBullMqProducers: async () => true,
      describeRuntimeRoles: () => ({}),
    };
    const nonDurableWallet = { isDurableAuthoritative: () => false };
    const durableCoins = { isDurableAuthoritative: () => true };

    const controller = new HealthController(
      prismaStub as any,
      queuesStub as any,
      nonDurableWallet as any,
      durableCoins as any,
    );

    await assert.rejects(
      () => controller.ready(),
      (error: any) => {
        assert.equal(error.getStatus?.(), 503);
        assert.equal(error.getResponse?.().checks.balanceAuthority, 'unavailable');
        return true;
      },
    );
  });
});

test('R1: /ready passes when both money services are durable-authoritative', async () => {
  await withDatabaseUrl(async () => {
    const prismaStub = {
      $queryRaw: async () => [{ '1': 1 }],
      // First call = failed migrations (0), second = applied migrations (>0).
      $queryRawUnsafe: async (sql: string) =>
        /finished_at IS NULL/.test(sql) ? [{ count: 0 }] : [{ count: 1 }],
    };
    const queuesStub = {
      checkRedis: async () => true,
      checkBullMqProducers: async () => true,
      describeRuntimeRoles: () => ({}),
    };
    const controller = new HealthController(
      prismaStub as any,
      queuesStub as any,
      { isDurableAuthoritative: () => true } as any,
      { isDurableAuthoritative: () => true } as any,
    );

    const body = await controller.ready();
    assert.equal(body.status, 'ready');
    assert.equal(body.checks.balanceAuthority, 'healthy');
  });
});
