/**
 * Failure-injection certification for the storefront/verification critical
 * paths. Simulates Postgres/Prisma unavailability, a thrown Prisma exception,
 * and a transaction rollback, and asserts the system fails CLOSED:
 *   - no false success responses (the caller always sees the error)
 *   - no ghost orders (a failed reservation persists no order and no stock move)
 *   - no disappearing products (a failed create is not silently cached)
 *   - no phantom approvals (covered in verification.role-elevation.spec, plus a
 *     transaction-rollback check here)
 */
import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStub = createNestCommonStub();
moduleWithLoad._load = function loadWithStubs(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }
  return originalLoad(request, parent, isMain);
};

const { StorefrontService } = require('../src/modules/storefronts/storefront.service') as typeof import(
  '../src/modules/storefronts/storefront.service'
);
const {
  InMemoryStorefrontDurableStore,
  PrismaStorefrontDurableStore,
} = require('../src/modules/storefronts/storefront-durable-store') as typeof import(
  '../src/modules/storefronts/storefront-durable-store'
);

type StoreMethod =
  | 'upsertProduct'
  | 'reserveAndCreateOrder'
  | 'transitionOrder'
  | 'upsertOrder'
  | 'upsertCart'
  | 'setProductStock';

/** Wraps the in-memory store and throws on a chosen method (DB-down simulation). */
class ChaosStore {
  constructor(
    private readonly inner: InstanceType<typeof InMemoryStorefrontDurableStore>,
    private readonly failOn: StoreMethod,
    private readonly error = new Error('Postgres unavailable'),
  ) {}

  private guard(method: StoreMethod) {
    if (method === this.failOn) {
      throw this.error;
    }
  }

  loadSnapshot() {
    return this.inner.loadSnapshot();
  }
  async upsertStorefront(r: any) {
    return this.inner.upsertStorefront(r);
  }
  async upsertProduct(p: any) {
    this.guard('upsertProduct');
    return this.inner.upsertProduct(p);
  }
  async setProductStock(id: string, n: number) {
    this.guard('setProductStock');
    return this.inner.setProductStock(id, n);
  }
  async reserveAndCreateOrder(o: any) {
    this.guard('reserveAndCreateOrder');
    return this.inner.reserveAndCreateOrder(o);
  }
  async transitionOrder(o: any, op: any) {
    this.guard('transitionOrder');
    return this.inner.transitionOrder(o, op);
  }
  async upsertOrder(o: any) {
    this.guard('upsertOrder');
    return this.inner.upsertOrder(o);
  }
  async putFollower(s: string, u: string, a: string) {
    return this.inner.putFollower(s, u, a);
  }
  async removeFollower(s: string, u: string) {
    return this.inner.removeFollower(s, u);
  }
  async upsertRating(r: any) {
    return this.inner.upsertRating(r);
  }
  async upsertCart(c: any) {
    this.guard('upsertCart');
    return this.inner.upsertCart(c);
  }
}

test('Postgres unavailable on reservation → caller errors, NO ghost order, NO stock move', async () => {
  const inner = new InMemoryStorefrontDurableStore();
  const seeder = new StorefrontService(inner);
  const storefront = await seeder.createStorefront({ ownerId: 'o', name: 'S', type: 'pharmacy' });
  const product = await seeder.addProduct({ storefrontId: storefront.id, name: 'P', price: 100, currency: 'NGN', stock: 5 });

  const chaos = new ChaosStore(inner, 'reserveAndCreateOrder');
  const service = new StorefrontService(chaos as any);
  await service.hydrateFromStore();

  await assert.rejects(
    () =>
      service.createOrder({
        storefrontId: storefront.id,
        customerId: 'c',
        items: [{ productId: product.id, quantity: 2 }],
      }),
    /Postgres unavailable/,
    'reservation failure must propagate (no false success)',
  );

  // No ghost order, no stock decremented in the durable store.
  const fresh = new StorefrontService(inner);
  await fresh.hydrateFromStore();
  assert.equal(fresh.listOrders(storefront.id).length, 0, 'no ghost order persisted');
  assert.equal(fresh.listInventory(storefront.id)[0].availableStock, 5, 'no phantom reservation');
});

test('Prisma exception on product create → caller errors, product NOT cached or persisted', async () => {
  const inner = new InMemoryStorefrontDurableStore();
  const seeder = new StorefrontService(inner);
  const storefront = await seeder.createStorefront({ ownerId: 'o', name: 'S', type: 'pharmacy' });

  const chaos = new ChaosStore(inner, 'upsertProduct', new Error('Prisma exception'));
  const service = new StorefrontService(chaos as any);
  await service.hydrateFromStore();

  await assert.rejects(
    () => service.addProduct({ storefrontId: storefront.id, name: 'Ghost', price: 100, currency: 'NGN', stock: 5 }),
    /Prisma exception/,
    'product create failure must propagate',
  );

  // Persist-then-cache: the failed product is neither in the durable store nor
  // the in-memory projection (no disappearing/ghost product).
  assert.equal(service.listCatalog(storefront.id, { includeUnapproved: true, includeInactive: true }).length, 0);
  const fresh = new StorefrontService(inner);
  await fresh.hydrateFromStore();
  assert.equal(fresh.listCatalog(storefront.id, { includeUnapproved: true, includeInactive: true }).length, 0);
});

test('Cart persistence failure → caller errors, cart not falsely reported saved', async () => {
  const inner = new InMemoryStorefrontDurableStore();
  const seeder = new StorefrontService(inner);
  const storefront = await seeder.createStorefront({ ownerId: 'o', name: 'S', type: 'pharmacy' });
  const product = await seeder.addProduct({ storefrontId: storefront.id, name: 'P', price: 100, currency: 'NGN', stock: 5 });

  const chaos = new ChaosStore(inner, 'upsertCart', new Error('Redis/Postgres unavailable'));
  const service = new StorefrontService(chaos as any);
  await service.hydrateFromStore();

  await assert.rejects(
    () => service.addCartItem({ storefrontId: storefront.id, customerId: 'c', productId: product.id, quantity: 1 }),
    /unavailable/,
  );
  const fresh = new StorefrontService(inner);
  await fresh.hydrateFromStore();
  assert.equal(fresh.getCart(storefront.id, 'c').items.length, 0, 'no cart persisted on failure');
});

test('transaction rollback on a multi-line order → NO partial reservation', async () => {
  // Rollback-aware fake Prisma: $transaction snapshots all tables and restores
  // them if the callback throws (models real Postgres transaction semantics).
  const tables: Record<string, Map<string, any>> = {
    storefront: new Map(),
    product: new Map(),
    storeFollower: new Map(),
    storeRating: new Map(),
    order: new Map(),
    orderItem: new Map(),
    storefrontCart: new Map(),
  };
  const matches = (row: any, where: any): boolean =>
    Object.entries(where).every(([k, v]) => {
      if (v && typeof v === 'object' && 'gte' in (v as any)) {
        return Number(row[k]) >= Number((v as any).gte);
      }
      return row[k] === v;
    });
  const applyNumericOps = (row: any, data: any) => {
    const next = { ...row };
    for (const [k, v] of Object.entries(data)) {
      if (v && typeof v === 'object' && ('increment' in (v as any) || 'decrement' in (v as any))) {
        next[k] = Number(next[k] ?? 0) + Number((v as any).increment ?? -(v as any).decrement);
      } else {
        next[k] = v;
      }
    }
    return next;
  };
  const delegate = (name: string) => ({
    findMany: async () => Array.from(tables[name].values()),
    findUnique: async ({ where }: any) => tables[name].get(where.id) ?? null,
    upsert: async ({ where, update, create }: any) => {
      const id = create?.id ?? where.id;
      const existing = tables[name].get(id);
      const next = existing ? { ...existing, ...update } : { ...create };
      tables[name].set(id, next);
      return next;
    },
    update: async ({ where, data }: any) => {
      const current = tables[name].get(where.id);
      if (!current) throw new Error('not found');
      const next = applyNumericOps(current, data);
      tables[name].set(where.id, next);
      return next;
    },
    updateMany: async ({ where, data }: any) => {
      let count = 0;
      for (const [id, row] of tables[name]) {
        if (matches(row, where)) {
          tables[name].set(id, applyNumericOps(row, data));
          count += 1;
        }
      }
      return { count };
    },
    deleteMany: async ({ where }: any) => {
      for (const [id, row] of tables[name]) {
        if (matches(row, where)) tables[name].delete(id);
      }
      return { count: 0 };
    },
    createMany: async ({ data }: any) => {
      for (const row of data) tables[name].set(row.id, { ...row });
      return { count: data.length };
    },
  });
  const fakePrisma: any = {
    $transaction: async (cb: any) => {
      const snapshot = Object.fromEntries(
        Object.entries(tables).map(([k, m]) => [k, new Map([...m].map(([id, r]) => [id, { ...r }]))]),
      );
      try {
        return await cb(fakePrisma);
      } catch (e) {
        for (const k of Object.keys(tables)) tables[k] = snapshot[k];
        throw e;
      }
    },
  };
  for (const name of Object.keys(tables)) fakePrisma[name] = delegate(name);

  const store = new PrismaStorefrontDurableStore(fakePrisma as any);
  const service = new StorefrontService(store);
  const storefront = await service.createStorefront({ ownerId: 'o', name: 'S', type: 'pharmacy' });
  const a = await service.addProduct({ storefrontId: storefront.id, name: 'A', price: 100, currency: 'NGN', stock: 5 });
  const b = await service.addProduct({ storefrontId: storefront.id, name: 'B', price: 100, currency: 'NGN', stock: 1 });

  // Order needs 2 of A (ok) and 3 of B (NOT ok) — the whole reservation must
  // roll back, leaving A untouched (no partial reservation, no ghost order).
  await assert.rejects(
    () =>
      service.createOrder({
        storefrontId: storefront.id,
        customerId: 'c',
        items: [
          { productId: a.id, quantity: 2 },
          { productId: b.id, quantity: 3 },
        ],
      }),
    /Insufficient storefront product inventory/,
  );

  assert.equal(tables.product.get(a.id).reservedStock, 0, 'product A reservation rolled back');
  assert.equal(tables.product.get(a.id).availableStock, 5, 'product A availability restored');
  assert.equal(tables.order.size, 0, 'no ghost order row');
  assert.equal(tables.orderItem.size, 0, 'no ghost order items');
});
