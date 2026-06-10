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

const { DistributedLeaseService } = require('../src/modules/redis/distributed-lease.service') as typeof import(
  '../src/modules/redis/distributed-lease.service'
);

function createLeasePrismaStub() {
  const leases = new Map<string, any>();

  function matches(row: any, where: any) {
    if (where.resource && row.resource !== where.resource) {
      return false;
    }
    if (where.ownerId && row.ownerId !== where.ownerId) {
      return false;
    }
    if (where.OR) {
      return where.OR.some((condition: any) => {
        if (condition.ownerId && row.ownerId === condition.ownerId) {
          return true;
        }
        if (condition.leaseUntil?.lte) {
          return new Date(row.leaseUntil).getTime() <= new Date(condition.leaseUntil.lte).getTime();
        }
        return false;
      });
    }
    return true;
  }

  return {
    leases,
    distributedLease: {
      async create(args: any) {
        if (leases.has(args.data.resource)) {
          const error = new Error('duplicate distributed lease') as Error & { code?: string };
          error.code = 'P2002';
          throw error;
        }
        const row = {
          id: `lease-${leases.size + 1}`,
          ...args.data,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        leases.set(row.resource, row);
        return row;
      },
      async updateMany(args: any) {
        let count = 0;
        for (const [resource, row] of leases.entries()) {
          if (!matches(row, args.where || {})) {
            continue;
          }
          leases.set(resource, {
            ...row,
            ...args.data,
            updatedAt: new Date(),
          });
          count += 1;
        }
        return { count };
      },
      async findUnique(args: any) {
        return leases.get(args.where.resource) || null;
      },
    },
  };
}

function withOwner<T>(ownerId: string, callback: () => T): T {
  const previous = process.env.LIFENEST_LEASE_OWNER_ID;
  process.env.LIFENEST_LEASE_OWNER_ID = ownerId;
  try {
    return callback();
  } finally {
    if (previous === undefined) {
      delete process.env.LIFENEST_LEASE_OWNER_ID;
    } else {
      process.env.LIFENEST_LEASE_OWNER_ID = previous;
    }
  }
}

test('distributed lease acquisition denies active contenders and recovers expired owners', async () => {
  const prisma = createLeasePrismaStub();
  const workerA = withOwner(
    'worker-a',
    () => new DistributedLeaseService(prisma as any),
  );
  const workerB = withOwner(
    'worker-b',
    () => new DistributedLeaseService(prisma as any),
  );

  const first = await workerA.acquire('scheduler:test-domain', 60_000, {
    queueName: 'test-domain',
  });
  assert.equal(first.acquired, true);
  assert.equal(first.ownerId, 'worker-a');

  const denied = await workerB.acquire('scheduler:test-domain', 60_000);
  assert.equal(denied.acquired, false);
  assert.equal(denied.holderOwnerId, 'worker-a');

  prisma.leases.get('scheduler:test-domain').leaseUntil = new Date(Date.now() - 1000);
  const recovered = await workerB.acquire('scheduler:test-domain', 60_000, {
    recovered: true,
  });
  assert.equal(recovered.acquired, true);
  assert.equal(recovered.ownerId, 'worker-b');

  assert.equal(await workerA.release('scheduler:test-domain'), false);
  assert.equal(await workerB.release('scheduler:test-domain'), true);
});

test('distributed lease withLease skips work when another owner holds the lease', async () => {
  const prisma = createLeasePrismaStub();
  const workerA = withOwner(
    'lease-owner-a',
    () => new DistributedLeaseService(prisma as any),
  );
  const workerB = withOwner(
    'lease-owner-b',
    () => new DistributedLeaseService(prisma as any),
  );
  let executions = 0;

  await workerA.withLease('scheduler:single-execution', 60_000, () => {
    executions += 1;
  });
  const skipped = await workerB.withLease('scheduler:single-execution', 60_000, () => {
    executions += 1;
  });

  assert.equal(skipped.acquired, false);
  assert.equal(executions, 1);
});

test('distributed lease renew extends only the current owner', async () => {
  const prisma = createLeasePrismaStub();
  const workerA = withOwner(
    'renew-owner-a',
    () => new DistributedLeaseService(prisma as any),
  );
  const workerB = withOwner(
    'renew-owner-b',
    () => new DistributedLeaseService(prisma as any),
  );

  const acquired = await workerA.acquire('scheduler:renew-test', 30_000);
  assert.equal(acquired.acquired, true);

  const denied = await workerB.renew('scheduler:renew-test', 60_000);
  assert.equal(denied.acquired, false);
  assert.equal(denied.holderOwnerId, 'renew-owner-a');

  const renewed = await workerA.renew('scheduler:renew-test', 60_000, {
    renewed: true,
  });
  assert.equal(renewed.acquired, true);
  assert.equal(renewed.ownerId, 'renew-owner-a');
});

test.after(() => {
  moduleWithLoad._load = originalLoad;
});
