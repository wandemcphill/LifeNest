/**
 * CONFIRMED BLOCKER 1 — Storefront marketplace durability certification.
 *
 * Proves, against ONE shared durable store (modelling a Postgres schema shared
 * by two API pods, or a single-node restart):
 *   1. A product created on one instance survives a "restart" (a fresh service
 *      instance that hydrates from the same store) and is visible on a second
 *      instance.
 *   2. An order survives restart with its items, totals, and settlement intact.
 *   3. Inventory reservation state (reservedStock / availableStock) survives
 *      restart — reservations are not lost.
 *   4. The Prisma binding writes/reads the reshaped storefront tables and
 *      round-trips a product and an order without loss.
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
  const product = service.addProduct({
    storefrontId: storefront.id,
    name: 'Paracetamol',
    price: 500,
    currency: 'NGN',
    stock,
  });
  return { storefrontId: storefront.id, product };
}

test('a product created on one instance survives a restart and is visible on another', async () => {
  const store = new InMemoryStorefrontDurableStore();
  const nodeA = new StorefrontService(store);

  const { storefrontId, product } = await seedStorefrontWithProduct(nodeA);
  assert.equal(product.approvedForSale, true, 'non-NAFDAC product is auto-approved and sellable');
  await nodeA.flushPersistence();

  // "Restart": a brand-new instance with no in-process history, same store.
  const restarted = new StorefrontService(store);
  await restarted.hydrateFromStore();

  const catalog = restarted.listCatalog(storefrontId);
  assert.equal(catalog.length, 1);
  assert.equal(catalog[0].id, product.id);
  assert.equal(catalog[0].name, 'Paracetamol');
  assert.equal(catalog[0].stock, 10);

  // Multi-instance visibility: a second pod sharing the store sees it too.
  const nodeB = new StorefrontService(store);
  await nodeB.hydrateFromStore();
  assert.equal(nodeB.getStorefront(storefrontId).name, 'Test Pharmacy');
  assert.equal(nodeB.listCatalog(storefrontId)[0].id, product.id);
});

test('an order survives a restart with items, totals, and settlement intact', async () => {
  const store = new InMemoryStorefrontDurableStore();
  const nodeA = new StorefrontService(store);

  const { storefrontId, product } = await seedStorefrontWithProduct(nodeA, 10);
  const order = nodeA.createOrder({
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
  assert.equal(recovered.items.length, 1);
  assert.equal(recovered.items[0].productId, product.id);
  assert.equal(recovered.items[0].quantity, 3);
  assert.equal(recovered.subtotalAmount, 1500);
  assert.equal(recovered.totalAmount, order.totalAmount);
  // 40/60 platform split preserved.
  assert.equal(recovered.settlement.platformAmount, order.settlement.platformAmount);
  assert.equal(recovered.settlement.merchantAmount, order.settlement.merchantAmount);
});

test('inventory reservation state survives a restart', async () => {
  const store = new InMemoryStorefrontDurableStore();
  const nodeA = new StorefrontService(store);

  const { storefrontId, product } = await seedStorefrontWithProduct(nodeA, 10);
  nodeA.createOrder({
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
  assert.equal(recovered.stock, 10, 'on-hand stock preserved');
  assert.equal(recovered.reservedStock, 4, 'reservation preserved across restart');
  assert.equal(recovered.availableStock, 6, 'available stock recomputed correctly');

  // A second order on the restarted node must respect the recovered reservation.
  restarted.createOrder({
    storefrontId,
    customerId: 'customer-2',
    items: [{ productId: product.id, quantity: 6 }],
  });
  assert.throws(
    () =>
      restarted.createOrder({
        storefrontId,
        customerId: 'customer-3',
        items: [{ productId: product.id, quantity: 1 }],
      }),
    /Insufficient storefront product inventory/,
  );
});

test('without a shared store, state stays per-instance (documents the fallback boundary)', async () => {
  const nodeA = new StorefrontService();
  const nodeB = new StorefrontService();

  const { storefrontId } = await seedStorefrontWithProduct(nodeA);
  await nodeA.flushPersistence();
  await nodeB.hydrateFromStore();

  assert.throws(() => nodeB.getStorefront(storefrontId), /Storefront not found/);
});

test('PrismaStorefrontDurableStore writes and round-trips products and orders', async () => {
  // Minimal fake Prisma backed by in-memory tables.
  const tables: Record<string, Map<string, any>> = {
    storefront: new Map(),
    product: new Map(),
    storeFollower: new Map(),
    storeRating: new Map(),
    order: new Map(),
    orderItem: new Map(),
    storefrontCart: new Map(),
  };
  const delegate = (name: string) => ({
    findMany: async () => Array.from(tables[name].values()),
    upsert: async ({ where, update, create }: any) => {
      const key = where.id ?? JSON.stringify(where);
      const id = create?.id ?? where.id ?? key;
      const existing = tables[name].get(id);
      const next = existing ? { ...existing, ...update } : { ...create };
      tables[name].set(id, next);
      return next;
    },
    deleteMany: async ({ where }: any) => {
      for (const [id, row] of tables[name]) {
        if (Object.entries(where).every(([k, v]) => row[k] === v)) {
          tables[name].delete(id);
        }
      }
      return { count: 0 };
    },
    createMany: async ({ data }: any) => {
      for (const row of data) {
        tables[name].set(row.id, { ...row });
      }
      return { count: data.length };
    },
  });
  const fakePrisma = {
    storefront: delegate('storefront'),
    product: delegate('product'),
    storeFollower: delegate('storeFollower'),
    storeRating: delegate('storeRating'),
    order: delegate('order'),
    orderItem: delegate('orderItem'),
    storefrontCart: delegate('storefrontCart'),
  };
  const store = new PrismaStorefrontDurableStore(fakePrisma as any);

  // Drive a real service against the Prisma-backed store.
  const service = new StorefrontService(store);
  const storefront = await service.createStorefront({ ownerId: 'owner-1', name: 'Rx', type: 'pharmacy' });
  const product = service.addProduct({
    storefrontId: storefront.id,
    name: 'Ibuprofen',
    price: 250,
    currency: 'NGN',
    stock: 8,
  });
  const order = service.createOrder({
    storefrontId: storefront.id,
    customerId: 'customer-1',
    items: [{ productId: product.id, quantity: 2 }],
  });
  await service.flushPersistence();

  // Rows landed in the fake Postgres tables.
  assert.equal(tables.storefront.size, 1);
  assert.equal(tables.product.size, 1);
  assert.equal(tables.order.size, 1);
  assert.equal(tables.orderItem.size, 1);

  // Round-trip through a fresh service hydrating from the same Prisma store.
  const restarted = new StorefrontService(store);
  await restarted.hydrateFromStore();
  assert.equal(restarted.getStorefront(storefront.id).name, 'Rx');
  const recoveredProduct = restarted.listCatalog(storefront.id)[0];
  assert.equal(recoveredProduct.id, product.id);
  assert.equal(recoveredProduct.reservedStock, 2);
  assert.equal(recoveredProduct.availableStock, 6);
  const recoveredOrder = restarted.listOrders(storefront.id)[0];
  assert.equal(recoveredOrder.id, order.id);
  assert.equal(recoveredOrder.items[0].quantity, 2);
});
