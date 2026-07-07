/**
 * Storefronts had NO authorization at all before this change: any caller could
 * manage any storefront's products/inventory/orders, or read/write another
 * customer's cart. This proves the fix: ownership and self-identity are now
 * enforced at the controller.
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
const { StorefrontsController } = require('../src/modules/storefronts/storefronts.controller') as typeof import(
  '../src/modules/storefronts/storefronts.controller'
);

function user(id: string, role: string = 'user') {
  return { id, email: `${id}@example.test`, role, verified: true } as any;
}

function setup() {
  const service = new StorefrontService();
  const controller = new StorefrontsController(service);
  return { service, controller };
}

test('createStorefront always uses the signed-in caller as owner, never a body-supplied ownerId', async () => {
  const { controller } = setup();
  const owner = user('owner-1');
  const storefront = await controller.createStorefront(
    { name: 'My Pharmacy', ownerId: 'someone-else' },
    owner,
  ) as any;
  assert.equal(storefront.ownerId, 'owner-1');
});

test('createStorefront rejects an unauthenticated caller', () => {
  const { controller } = setup();
  assert.throws(() => controller.createStorefront({ name: 'X' }, undefined));
});

test('only the owner (or an admin) can add products, approve, or update inventory', async () => {
  const { controller } = setup();
  const owner = user('owner-2');
  const stranger = user('stranger-1');
  const admin = user('admin-1', 'admin');

  const storefront = await controller.createStorefront({ name: 'Corner Pharmacy' }, owner) as any;

  assert.throws(() =>
    controller.addProduct(storefront.id, { name: 'Paracetamol', price: 500 }, stranger),
  );
  const product = await controller.addProduct(
    storefront.id,
    { name: 'Paracetamol', price: 500, stock: 10 },
    owner,
  ) as any;
  assert.equal(product.name, 'Paracetamol');

  assert.throws(() =>
    controller.updateProductApproval(storefront.id, product.id, { status: 'approved' }, stranger),
  );
  await controller.updateProductApproval(storefront.id, product.id, { status: 'approved' }, owner);

  assert.throws(() =>
    controller.updateInventory(storefront.id, product.id, { stockDelta: -1 }, stranger),
  );
  await controller.updateInventory(storefront.id, product.id, { stockDelta: -1 }, owner);

  // An admin (platform ops) can act on any storefront too.
  await controller.updateInventory(storefront.id, product.id, { stockDelta: 1 }, admin);

  assert.throws(() => controller.listInventory(storefront.id, stranger));
  const inventory = controller.listInventory(storefront.id, owner) as any;
  assert.equal(inventory.length, 1);
});

test('a customer cannot read, mutate, or check out another customer\'s cart', async () => {
  const { controller } = setup();
  const owner = user('owner-3');
  const customer = user('customer-1');
  const impersonator = user('impersonator-1');

  const storefront = await controller.createStorefront({ name: 'Wellness Store' }, owner) as any;
  const product = await controller.addProduct(
    storefront.id,
    { name: 'Vitamin C', price: 1000, stock: 5 },
    owner,
  ) as any;
  await controller.updateProductApproval(storefront.id, product.id, { status: 'approved' }, owner);

  // Impersonator tries to add to customer-1's cart by passing customer-1's id.
  assert.throws(() =>
    controller.addCartItem(
      storefront.id,
      { customerId: customer.id, productId: product.id, quantity: 1 },
      impersonator,
    ),
  );
  // The real customer can.
  const cart = await controller.addCartItem(
    storefront.id,
    { customerId: customer.id, productId: product.id, quantity: 1 },
    customer,
  ) as any;
  assert.equal(cart.items.length, 1);

  // Impersonator cannot read the customer's cart via the query param either.
  assert.throws(() => controller.getCart(storefront.id, customer.id, impersonator));
  const owned = controller.getCart(storefront.id, customer.id, customer) as any;
  assert.equal(owned.items.length, 1);
});

test('only the owner (or an admin) can list orders or update order status/logistics', async () => {
  const { controller } = setup();
  const owner = user('owner-4');
  const customer = user('customer-2');
  const stranger = user('stranger-2');

  const storefront = await controller.createStorefront({ name: 'Family Pharmacy' }, owner) as any;
  const product = await controller.addProduct(
    storefront.id,
    { name: 'Amoxicillin', price: 2000, stock: 5 },
    owner,
  ) as any;
  await controller.updateProductApproval(storefront.id, product.id, { status: 'approved' }, owner);

  const order = await controller.createOrder(
    storefront.id,
    { customerId: customer.id, items: [{ productId: product.id, quantity: 1 }] },
    customer,
  ) as any;

  assert.throws(() => controller.listOrders(storefront.id, stranger));
  const orders = controller.listOrders(storefront.id, owner) as any;
  assert.equal(orders.length, 1);

  assert.throws(() => controller.updateOrderStatus(order.id, 'paid', stranger));
  await controller.updateOrderStatus(order.id, 'paid', owner);

  assert.throws(() =>
    controller.updateOrderLogistics(order.id, { status: 'packing' }, stranger),
  );
  await controller.updateOrderLogistics(order.id, { status: 'packing' }, owner);
});

test('myStorefronts only returns storefronts owned by the caller', async () => {
  const { controller } = setup();
  const alice = user('alice-1');
  const bob = user('bob-1');

  await controller.createStorefront({ name: "Alice's Pharmacy" }, alice);
  await controller.createStorefront({ name: "Bob's Pharmacy" }, bob);

  const aliceStores = controller.myStorefronts(alice) as any;
  assert.equal(aliceStores.length, 1);
  assert.equal(aliceStores[0].ownerId, 'alice-1');

  assert.throws(() => controller.myStorefronts(undefined));
});
