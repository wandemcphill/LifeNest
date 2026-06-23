/**
 * CONFIRMED BLOCKER 1 — Storefront marketplace durability + multi-instance
 * inventory consistency certification.
 *
 * Proves, against ONE shared durable store (modelling a Postgres schema shared
 * by two API pods, or a single-node restart):
 *   1. A product created on one instance survives a "restart" and is visible on
 *      a second instance.
 *   2. An order survives restart with items, totals, and settlement intact.
 *   3. Inventory reservation state survives restart.
 *   4. (ISSUE 1) Two simultaneous reservations for the last unit: exactly one
 *      succeeds, one fails — even across two service instances sharing the store.
 *   5. (ISSUE 4) Every cart mutation (add / update / REMOVE / clear) survives
 *      restart.
 *   6. The Prisma binding reserves atomically and round-trips without loss.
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

async function seedStorefrontWithProduct(service: any, stock = 10) {
  const storefront = await service.createStorefront({ ownerId: 'owner-1', name: 'Test Pharmacy', type: 'pharmacy' });
  const product = await service.addProduct({
    storefrontId: storefront.id,
    name: 'Paracetamol',
    price: 500,
    currency: 'NGN',
    stock,
  });
  await service.flushPersistence();
  return { storefrontId: storefront.id, product };
}

test('a product created on one instance survives a restart and is visible on another', async () => {
  const store = new InMemoryStorefrontDurableStore();
  const nodeA = new StorefrontService(store);

  const { storefrontId, product } = await seedStorefrontWithProduct(nodeA);
  assert.equal(product.approvedForSale, true, 'non-NAFDAC product is auto-approved and sellable');

  const restarted = new StorefrontService(store);
  await restarted.hydrateFromStore();

  const catalog = restarted.listCatalog(storefrontId);
  assert.equal(catalog.length, 1);
  assert.equal(catalog[0].id, product.id);
  assert.equal(catalog[0].stock, 10);

  const nodeB = new StorefrontService(store);
  await nodeB.hydrateFromStore();
  assert.equal(nodeB.getStorefront(storefrontId).name, 'Test Pharmacy');
  assert.equal(nodeB.listCatalog(storefrontId)[0].id, product.id);
});

test('an order survives a restart with items, totals, and settlement intact', async () => {
  const store = new InMemoryStorefrontDurableStore();
  const nodeA = new StorefrontService(store);

  const { storefrontId, product } = await seedStorefrontWithProduct(nodeA, 10);
  const order = await nodeA.createOrder({
    storefrontId,
    customerId: 'customer-1',
    items: [{ productId: product.id, quantity: 3 }],
  });
  assert.equal(order.status, 'pending_payment');
  assert.equal(order.subtotalAmount, 1500);
  await nodeA.flushPersistence();

  const restarted = new StorefrontService(store);
  await restarted.hydrateFromStore();

  const orders = restarted.listOrders(storefrontId);
  assert.equal(orders.length, 1);
  const recovered = orders[0];
  assert.equal(recovered.id, order.id);
  assert.equal(recovered.items[0].quantity, 3);
  assert.equal(recovered.subtotalAmount, 1500);
  assert.equal(recovered.settlement.platformAmount, order.settlement.platformAmount);
  assert.equal(recovered.settlement.merchantAmount, order.settlement.merchantAmount);
});

test('inventory reservation state survives a restart', async () => {
  const store = new InMemoryStorefrontDurableStore();
  const nodeA = new StorefrontService(store);

  const { storefrontId, product } = await seedStorefrontWithProduct(nodeA, 10);
  await nodeA.createOrder({
    storefrontId,
    customerId: 'customer-1',
    items: [{ productId: product.id, quantity: 4 }],
  });

  const liveInventory = nodeA.listInventory(storefrontId)[0];
  assert.equal(liveInventory.reservedStock, 4);
  assert.equal(liveInventory.availableStock, 6);
  await nodeA.flushPersistence();

  const restarted = new StorefrontService(store);
  await restarted.hydrateFromStore();

  const recovered = restarted.listInventory(storefrontId)[0];
  assert.equal(recovered.stock, 10);
  assert.equal(recovered.reservedStock, 4);
  assert.equal(recovered.availableStock, 6);

  await restarted.createOrder({
    storefrontId,
    customerId: 'customer-2',
    items: [{ productId: product.id, quantity: 6 }],
  });
  await assert.rejects(
    () =>
      restarted.createOrder({
        storefrontId,
        customerId: 'customer-3',
        items: [{ productId: product.id, quantity: 1 }],
      }),
    /Insufficient storefront product inventory/,
  );
});

test('ISSUE 1: two simultaneous reservations for the last unit — one wins, one fails (across instances)', async () => {
  const store = new InMemoryStorefrontDurableStore();
  const seeder = new StorefrontService(store);
  const { storefrontId, product } = await seedStorefrontWithProduct(seeder, 1);

  // Two independent API instances sharing ONE durable store.
  const nodeA = new StorefrontService(store);
  const nodeB = new StorefrontService(store);
  await nodeA.hydrateFromStore();
  await nodeB.hydrateFromStore();

  // Fire both reservations for the single remaining unit concurrently.
  const results = await Promise.allSettled([
    nodeA.createOrder({ storefrontId, customerId: 'c-a', items: [{ productId: product.id, quantity: 1 }] }),
    nodeB.createOrder({ storefrontId, customerId: 'c-b', items: [{ productId: product.id, quantity: 1 }] }),
  ]);

  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1, 'exactly one reservation succeeds');
  assert.equal(rejected.length, 1, 'exactly one reservation fails (no oversell)');
  assert.match(
    String((rejected[0] as PromiseRejectedResult).reason?.message),
    /Insufficient storefront product inventory/,
  );

  // The durable store reflects a single reserved unit, zero available.
  const fresh = new StorefrontService(store);
  await fresh.hydrateFromStore();
  const inv = fresh.listInventory(storefrontId)[0];
  assert.equal(inv.reservedStock, 1);
  assert.equal(inv.availableStock, 0);
});

test('ISSUE 4: cart add / update / remove / clear each survive a restart', async () => {
  const store = new InMemoryStorefrontDurableStore();
  const nodeA = new StorefrontService(store);
  const { storefrontId, product } = await seedStorefrontWithProduct(nodeA, 50);

  // add two products to the cart
  const second = await nodeA.addProduct({ storefrontId, name: 'Vitamin C', price: 200, currency: 'NGN', stock: 50 });
  await nodeA.flushPersistence();

  await nodeA.addCartItem({ storefrontId, customerId: 'cust', productId: product.id, quantity: 3 });
  await nodeA.addCartItem({ storefrontId, customerId: 'cust', productId: second.id, quantity: 2 });
  // update quantity
  await nodeA.updateCartItem({ storefrontId, customerId: 'cust', productId: product.id, quantity: 5 });
  // REMOVE one line (quantity 0) — the ISSUE 4 regression path
  await nodeA.updateCartItem({ storefrontId, customerId: 'cust', productId: second.id, quantity: 0 });
  await nodeA.flushPersistence();

  let restarted = new StorefrontService(store);
  await restarted.hydrateFromStore();
  let cart = restarted.getCart(storefrontId, 'cust');
  assert.equal(cart.items.length, 1, 'removed line did not resurrect after restart');
  assert.equal(cart.items[0].productId, product.id);
  assert.equal(cart.items[0].quantity, 5, 'quantity update survived restart');

  // clear cart and confirm the empty state is durable
  await restarted.clearCart(storefrontId, 'cust');
  await restarted.flushPersistence();

  const afterClear = new StorefrontService(store);
  await afterClear.hydrateFromStore();
  assert.equal(afterClear.getCart(storefrontId, 'cust').items.length, 0, 'cleared cart stays empty after restart');
});

test('PrismaStorefrontDurableStore reserves atomically and round-trips products and orders', async () => {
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
        const delta = (v as any).increment ?? -(v as any).decrement;
        next[k] = Number(next[k] ?? 0) + Number(delta);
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
    $transaction: async (cb: any) => cb(fakePrisma),
  };
  for (const name of Object.keys(tables)) {
    fakePrisma[name] = delegate(name);
  }
  const store = new PrismaStorefrontDurableStore(fakePrisma as any);

  const service = new StorefrontService(store);
  const storefront = await service.createStorefront({ ownerId: 'owner-1', name: 'Rx', type: 'pharmacy' });
  const product = await service.addProduct({
    storefrontId: storefront.id,
    name: 'Ibuprofen',
    price: 250,
    currency: 'NGN',
    stock: 8,
  });
  await service.flushPersistence();
  const order = await service.createOrder({
    storefrontId: storefront.id,
    customerId: 'customer-1',
    items: [{ productId: product.id, quantity: 2 }],
  });
  await service.flushPersistence();

  assert.equal(tables.product.size, 1);
  assert.equal(tables.order.size, 1);
  assert.equal(tables.orderItem.size, 1);
  // Authoritative reservation landed in the product row.
  const productRow = tables.product.get(product.id);
  assert.equal(productRow.reservedStock, 2);
  assert.equal(productRow.availableStock, 6);

  const restarted = new StorefrontService(store);
  await restarted.hydrateFromStore();
  const recoveredProduct = restarted.listCatalog(storefront.id)[0];
  assert.equal(recoveredProduct.reservedStock, 2);
  assert.equal(recoveredProduct.availableStock, 6);
  const recoveredOrder = restarted.listOrders(storefront.id)[0];
  assert.equal(recoveredOrder.id, order.id);
  assert.equal(recoveredOrder.items[0].quantity, 2);
});
