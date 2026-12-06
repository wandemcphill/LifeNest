import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestForbiddenException extends Error {}

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  BadRequestException: Error,
  Body: decoratorFactory,
  Controller: decoratorFactory,
  ForbiddenException: TestForbiddenException,
  Get: decoratorFactory,
  Injectable: decoratorFactory,
  NotFoundException: Error,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Patch: decoratorFactory,
  Post: decoratorFactory,
  Delete: decoratorFactory,
  Query: decoratorFactory,
  SetMetadata: decoratorFactory,
  createParamDecorator: () => decoratorFactory,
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

const { StorefrontService } = require('../src/modules/storefronts/storefront.service') as typeof import(
  '../src/modules/storefronts/storefront.service'
);
const { StorefrontsController } = require('../src/modules/storefronts/storefronts.controller') as typeof import(
  '../src/modules/storefronts/storefronts.controller'
);

function user(id: string, role = 'user') {
  return { id, email: `${id}@example.com`, role, verified: true };
}

async function sellableGeneralStore() {
  const service = new StorefrontService();
  const store = await service.createStorefront({
    ownerId: 'owner-1',
    name: 'General goods',
    type: 'general',
  });
  const product = await service.addProduct({
    storefrontId: store.id,
    name: 'Bandage',
    price: 500,
    stock: 4,
  });
  await service.updateProductApproval(store.id, product.id, {
    status: 'approved',
    reviewerId: 'admin-1',
  });
  const order = await service.createOrder({
    storefrontId: store.id,
    customerId: 'buyer-1',
    items: [{ productId: product.id, quantity: 1 }],
  });
  return { service, store, product, order };
}

test('owner status updates cannot mark an order paid without settlement', async () => {
  const { service, order } = await sellableGeneralStore();
  const controller = new StorefrontsController(service);

  await assert.rejects(
    () => controller.updateOrderStatus(order.id, 'paid', user('owner-1') as any),
    TestForbiddenException,
  );
  await assert.rejects(
    () => service.updateOrderStatus(order.id, 'paid', 'owner-1', 'user'),
    /settlement/i,
  );
  await assert.rejects(
    () => service.markOrderPaidFromSettlement(order.id, { paymentReference: 'pay-1', settled: false }),
    /settlement/i,
  );
  await assert.rejects(
    () => service.markOrderPaidFromSettlement(order.id, { paymentReference: '   ', settled: true }),
    /settlement/i,
  );

  const unpaid = service.listOrders().find((item) => item.id === order.id);
  assert.equal(unpaid?.status, 'pending_payment');
  assert.equal(unpaid?.paymentSettled, undefined);
  assert.equal(service.listInventory(order.storefrontId)[0]?.reservedStock, 1);

  const paid = await service.markOrderPaidFromSettlement(order.id, {
    paymentReference: 'pay_settled_1',
    settled: true,
  });
  assert.equal(paid.status, 'paid');
  assert.equal(paid.paymentSettled, true);
  assert.equal(paid.paymentReference, 'pay_settled_1');
  assert.equal(service.listOrders().find((item) => item.id === order.id)?.status, 'paid');
});

test('settlement marks only the order linked to that payment reference', async () => {
  const service = new StorefrontService();
  const store = await service.createStorefront({
    ownerId: 'owner-1',
    name: 'General goods',
    type: 'general',
  });
  const product = await service.addProduct({
    storefrontId: store.id,
    name: 'Bandage',
    price: 500,
    stock: 4,
  });
  await service.updateProductApproval(store.id, product.id, {
    status: 'approved',
    reviewerId: 'admin-1',
  });
  const order = await service.createOrder({
    storefrontId: store.id,
    customerId: 'buyer-1',
    items: [{ productId: product.id, quantity: 1 }],
    paymentReference: 'pay_ref_1',
  });
  assert.equal(order.status, 'pending_payment');
  assert.notEqual(order.paymentSettled, true);
  assert.equal(order.paymentReference, 'pay_ref_1');

  await assert.rejects(
    () => service.markOrderPaidFromSettlement(order.id, { paymentReference: 'other-ref', settled: true }),
    /does not match/i,
  );
  assert.equal(service.listOrders().find((item) => item.id === order.id)?.status, 'pending_payment');

  await assert.rejects(
    () => service.applySettledStorefrontPayment({
      paymentReference: 'pay_ref_1',
      settled: true,
      amount: 1,
      currency: 'NGN',
      recipientId: store.id,
      customerId: 'buyer-1',
    }),
    /amount does not match/i,
  );

  const paid = await service.applySettledStorefrontPayment({
    paymentReference: 'pay_ref_1',
    settled: true,
    amount: order.totalAmount,
    currency: 'NGN',
    recipientId: store.id,
    customerId: 'buyer-1',
  });
  assert.equal(paid?.status, 'paid');
  assert.equal(paid?.paymentSettled, true);
  assert.equal(paid?.paymentReference, 'pay_ref_1');

  const missing = await service.applySettledStorefrontPayment({
    paymentReference: 'unknown-ref',
    settled: true,
    amount: order.totalAmount,
    currency: 'NGN',
  });
  assert.equal(missing, undefined);
});

test('demo pharmacy owner cannot skip NAFDAC, prescription, or dispense guards', async () => {
  const service = new StorefrontService();
  const store = await service.createStorefront({
    ownerId: 'owner:demo',
    name: 'Demo Pharmacy',
    type: 'pharmacy',
  });
  const product = await service.addProduct({
    storefrontId: store.id,
    name: 'Demo capsule',
    price: 100,
    stock: 4,
    nafdacRegistrationNumber: 'NAFDAC-DEMO',
    requiresPrescription: true,
  });
  await service.updateProductApproval(store.id, product.id, {
    status: 'approved',
    reviewerId: 'admin-1',
  });

  await assert.rejects(
    () => service.createOrder({
      storefrontId: store.id,
      customerId: 'buyer-1',
      prescriptionId: 'rx-demo',
      items: [{ productId: product.id, quantity: 1 }],
    }),
    /Demo pharmacy owner cannot skip NAFDAC, prescription, or dispense guards/,
  );

  const inventory = service.listInventory(store.id)[0];
  assert.equal(inventory?.stock, 4);
  assert.equal(inventory?.reservedStock, 0);
  assert.equal(service.listOrders(store.id).length, 0);
  await assert.rejects(
    () => service.uploadMedicineProduct(),
    /pharmacy storefront id is required/i,
  );
  assert.equal(service.listStorefronts().some((item) => item.id === 'storefront_default'), false);
});

function orderMetadata(status: 'pending_payment' | 'processing') {
  const now = new Date().toISOString();
  return {
    id: 'order-rx',
    storefrontId: 'pharm-1',
    customerId: 'buyer-1',
    status,
    items: [{ productId: 'med-1', quantity: 1, unitPrice: 100, lineTotal: 100 }],
    subtotalAmount: 100,
    logisticsFee: 0,
    totalAmount: 100,
    currency: 'NGN',
    paymentPurpose: 'order',
    recipientType: 'store',
    inventoryReservationStatus: 'released',
    logistics: {
      fulfillmentType: 'pickup',
      status: 'packing',
      logisticsFee: 0,
      updatedAt: now,
    },
    settlement: {
      platformAmount: 40,
      merchantAmount: 60,
      platformPercentage: 40,
      merchantPercentage: 60,
    },
    prescriptionId: 'rx-1',
    paymentSettled: status !== 'pending_payment',
    createdAt: now,
    updatedAt: now,
  };
}

function hydratedRows(status: 'pending_payment' | 'processing') {
  const now = new Date();
  return {
    stores: [{
      id: 'pharm-1',
      ownerId: 'owner-1',
      name: 'Verified Pharmacy',
      district: 'vively',
      verifiedStatus: 'approved',
      followersCount: 0,
      storeRating: 0,
      ownerRating: 0,
      createdAt: now,
      updatedAt: now,
      metadata: {
        type: 'pharmacy',
        verified: true,
        followerCount: 0,
        ratingAverage: 0,
        ratingCount: 0,
        storeRatingAverage: 0,
        storeRatingCount: 0,
        ownerRatingAverage: 0,
        ownerRatingCount: 0,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
      },
    }],
    products: [{
      id: 'med-1',
      storefrontId: 'pharm-1',
      name: 'Rx medicine',
      description: 'Prescription medicine',
      price: 100,
      currency: 'NGN',
      stock: 5,
      reservedStock: 1,
      approved: true,
      createdAt: now,
      updatedAt: now,
      metadata: {
        requiresPrescription: true,
        requiresNafdacVerification: true,
        nafdacRegistrationNumber: 'NAFDAC-1',
        active: true,
        approvalStatus: 'approved',
        lowStockThreshold: 1,
      },
    }],
    orders: [{
      id: 'order-rx',
      status,
      storefrontId: 'pharm-1',
      buyerId: 'buyer-1',
      subtotal: 100,
      deliveryFee: 0,
      total: 100,
      currency: 'NGN',
      createdAt: now,
      updatedAt: now,
      items: [{ productId: 'med-1', quantity: 1, unitPrice: 100, total: 100 }],
      metadata: orderMetadata(status),
    }],
  };
}

function reader(status: 'pending_payment' | 'processing') {
  const rows = hydratedRows(status);
  return {
    storefront: { findMany: async () => rows.stores },
    product: { findMany: async () => rows.products },
    storeFollower: { findMany: async () => [] },
    storeRating: { findMany: async () => [] },
    storefrontCart: { findMany: async () => [] },
    order: { findMany: async () => rows.orders },
  };
}

test('reserved stock stays reserved when an order is reloaded', async () => {
  const service = new StorefrontService(reader('pending_payment') as any);
  await service.onModuleInit();
  const order = service.listOrders('pharm-1')[0];
  const inventory = service.listInventory('pharm-1')[0];
  assert.equal(order?.status, 'pending_payment');
  assert.equal(order?.inventoryReservationStatus, 'reserved');
  assert.equal(inventory?.stock, 5);
  assert.equal(inventory?.reservedStock, 1);
});

test('unauthorized prescription fulfill rolls back and fails closed without a database transaction', async () => {
  const rows = hydratedRows('processing');
  let stock = 5;
  let reservedStock = 1;
  let writes = 0;
  const tx = {
    product: {
      async updateMany() {
        writes += 1;
        stock -= 1;
        reservedStock -= 1;
        return { count: 1 };
      },
      async findUnique() {
        return { id: 'med-1', stock, reservedStock };
      },
    },
    prescriptionDispenseReservation: {
      async findUnique() {
        return { id: 'res-1', orderId: 'order-rx', prescriptionId: 'rx-1', status: 'reserved' };
      },
      async updateMany() {
        return { count: 1 };
      },
    },
    user: {
      async findUnique() {
        return { role: 'user' };
      },
    },
    storefront: { async findUnique() { return null; } },
    prescription: {
      async findUnique() { return null; },
      async updateMany() { return { count: 0 }; },
    },
    auditLog: { async create() { return {}; } },
    order: { async updateMany() { return { count: 1 }; } },
  };
  const db = {
    ...reader('processing'),
    async $transaction(work: (client: typeof tx) => Promise<void>) {
      const stockBefore = stock;
      const reservedBefore = reservedStock;
      const writesBefore = writes;
      try {
        await work(tx);
      } catch (error) {
        stock = stockBefore;
        reservedStock = reservedBefore;
        writes = writesBefore + (writes - writesBefore);
        throw error;
      }
    },
  };
  const service = new StorefrontService(db as any);
  await service.onModuleInit();
  assert.equal(service.listOrders('pharm-1')[0]?.inventoryReservationStatus, 'reserved');

  await assert.rejects(
    () => service.updateOrderStatus('order-rx', 'fulfilled', 'claimed-pharmacist', 'pharmacist'),
    /Only an authenticated pharmacist or administrator can dispense prescription orders/,
  );
  assert.equal(writes, 1);
  assert.equal(stock, 5);
  assert.equal(reservedStock, 1);
  assert.equal(service.listOrders('pharm-1')[0]?.status, 'processing');
  assert.equal(service.listOrders('pharm-1')[0]?.inventoryReservationStatus, 'reserved');
  assert.equal(service.listInventory('pharm-1')[0]?.reservedStock, 1);
  assert.equal(service.listInventory('pharm-1')[0]?.stock, 5);

  const closed = new StorefrontService(reader('processing') as any);
  await closed.onModuleInit();
  await assert.rejects(
    () => closed.updateOrderStatus('order-rx', 'fulfilled', 'pharmacist-1', 'pharmacist'),
    /Only an authenticated pharmacist or administrator can dispense prescription orders/,
  );
  assert.equal(closed.listOrders('pharm-1')[0]?.status, 'processing');
  assert.equal(closed.listInventory('pharm-1')[0]?.stock, 5);
  assert.equal(closed.listInventory('pharm-1')[0]?.reservedStock, 1);
  assert.equal(rows.products[0]?.reservedStock, 1);
});

test('buyer can read order status; strangers cannot', async () => {
  const { service, store, order } = await sellableGeneralStore();
  const controller = new StorefrontsController(service);

  const buyerView = controller.getOrderStatus(order.id, user('buyer-1') as any);
  assert.equal(buyerView.id, order.id);
  assert.equal(buyerView.status, 'pending_payment');

  const ownerView = controller.getOrder(order.id, user('owner-1') as any);
  assert.equal(ownerView.id, order.id);

  assert.throws(
    () => controller.getOrderStatus(order.id, user('stranger') as any),
    TestForbiddenException,
  );

  const mine = controller.listMyOrders(user('buyer-1') as any);
  assert.equal(mine.length, 1);
  assert.equal(mine[0]?.id, order.id);
  assert.equal(controller.listMyOrders(user('stranger') as any).length, 0);

  assert.throws(
    () => controller.listInventory(store.id, user('buyer-1') as any),
    TestForbiddenException,
  );
  assert.equal(controller.listInventory(store.id, user('owner-1') as any).length, 1);
});

test('order-first settlement binds by orderId and rejects cart-subtotal amounts', async () => {
  const { service, store, order } = await sellableGeneralStore();
  await service.updateOrderLogistics(order.id, { logisticsFee: 250 });
  const withFee = service.getOrder(order.id);
  assert.equal(withFee.totalAmount, withFee.subtotalAmount + 250);

  await assert.rejects(
    () => service.applySettledStorefrontPayment({
      orderId: withFee.id,
      paymentReference: 'pay_order_first',
      settled: true,
      amount: withFee.subtotalAmount,
      currency: 'NGN',
      recipientId: store.id,
      customerId: 'buyer-1',
    }),
    /amount does not match/i,
  );

  const linked = await service.attachPaymentReference(withFee.id, 'buyer-1', 'pay_order_first');
  assert.equal(linked.paymentReference, 'pay_order_first');

  const paid = await service.applySettledStorefrontPayment({
    orderId: withFee.id,
    paymentReference: 'pay_order_first',
    settled: true,
    amount: withFee.totalAmount,
    currency: 'NGN',
    recipientId: store.id,
    customerId: 'buyer-1',
  });
  assert.equal(paid?.status, 'paid');
  assert.equal(paid?.paymentSettled, true);
});

test('buyer cancel releases reserved stock; expiry release cancels stale holds', async () => {
  const { service, order } = await sellableGeneralStore();
  assert.equal(service.listInventory(order.storefrontId)[0]?.reservedStock, 1);

  const cancelled = await service.cancelPendingOrderByBuyer(order.id, 'buyer-1');
  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.inventoryReservationStatus, 'released');
  assert.equal(service.listInventory(order.storefrontId)[0]?.reservedStock, 0);

  const again = await sellableGeneralStore();
  const stale = again.service.getOrder(again.order.id);
  (again.service as any).orders.set(
    stale.id,
    Object.freeze({
      ...stale,
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    }),
  );
  const released = await again.service.releaseExpiredPendingReservations(30 * 60 * 1000);
  assert.equal(released.length, 1);
  assert.equal(released[0]?.status, 'cancelled');
  assert.equal(again.service.listInventory(again.order.storefrontId)[0]?.reservedStock, 0);

  // Retry after interrupted processing is a no-op once inventory is released.
  const retry = await again.service.releaseExpiredPendingReservations(30 * 60 * 1000);
  assert.equal(retry.length, 0);
});

test('reservation cleanup skips paid and active holds and is concurrent-safe', async () => {
  const paidFixture = await sellableGeneralStore();
  await paidFixture.service.attachPaymentReference(
    paidFixture.order.id,
    'buyer-1',
    'pay_active_hold',
  );
  await paidFixture.service.markOrderPaidFromSettlement(paidFixture.order.id, {
    paymentReference: 'pay_active_hold',
    settled: true,
  });
  const paid = paidFixture.service.getOrder(paidFixture.order.id);
  (paidFixture.service as any).orders.set(
    paid.id,
    Object.freeze({
      ...paid,
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    }),
  );

  const active = await sellableGeneralStore();
  const activeOrder = active.service.getOrder(active.order.id);
  assert.equal(activeOrder.status, 'pending_payment');

  const stale = await sellableGeneralStore();
  const staleOrder = stale.service.getOrder(stale.order.id);
  (stale.service as any).orders.set(
    staleOrder.id,
    Object.freeze({
      ...staleOrder,
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    }),
  );

  // Paid and fresh active holds must survive; only the stale pending hold releases.
  const paidCleanup = await paidFixture.service.releaseExpiredPendingReservations(30 * 60 * 1000);
  assert.equal(paidCleanup.length, 0);
  assert.equal(paidFixture.service.getOrder(paid.id).status, 'paid');

  const activeCleanup = await active.service.releaseExpiredPendingReservations(30 * 60 * 1000);
  assert.equal(activeCleanup.length, 0);
  assert.equal(active.service.getOrder(activeOrder.id).status, 'pending_payment');
  assert.equal(active.service.listInventory(activeOrder.storefrontId)[0]?.reservedStock, 1);

  const [first, second] = await Promise.all([
    stale.service.releaseExpiredPendingReservations(30 * 60 * 1000),
    stale.service.releaseExpiredPendingReservations(30 * 60 * 1000),
  ]);
  assert.equal(first.length + second.length, 1);
  assert.equal(stale.service.getOrder(staleOrder.id).status, 'cancelled');
  assert.equal(stale.service.listInventory(staleOrder.storefrontId)[0]?.reservedStock, 0);
});

test('prescription fulfill requires pharmacist owner at the controller boundary', async () => {
  const service = new StorefrontService();
  const store = await service.createStorefront({
    ownerId: 'owner-1',
    name: 'General goods',
    type: 'general',
  });
  const product = await service.addProduct({
    storefrontId: store.id,
    name: 'Bandage',
    price: 500,
    stock: 4,
  });
  await service.updateProductApproval(store.id, product.id, {
    status: 'approved',
    reviewerId: 'admin-1',
  });
  const order = await service.createOrder({
    storefrontId: store.id,
    customerId: 'buyer-1',
    items: [{ productId: product.id, quantity: 1 }],
  });
  await service.markOrderPaidFromSettlement(order.id, {
    paymentReference: 'pay_ok',
    settled: true,
  });
  await service.updateOrderStatus(order.id, 'processing', 'owner-1', 'user');

  // Force prescription flag for controller authz matrix without pharmacy DB guards.
  (service as any).orders.set(
    order.id,
    Object.freeze({
      ...service.getOrder(order.id),
      prescriptionId: 'rx-forced',
    }),
  );

  const controller = new StorefrontsController(service);
  await assert.rejects(
    () => controller.updateOrderStatus(order.id, 'fulfilled', user('owner-1') as any),
    TestForbiddenException,
  );
  await assert.rejects(
    () => controller.updateOrderStatus(order.id, 'fulfilled', user('pharmacist-other', 'pharmacist') as any),
    TestForbiddenException,
  );
  // Owner+pharmacist passes the HTTP gate; without a durable DB identity check the service still fails closed.
  await assert.rejects(
    () => controller.updateOrderStatus(order.id, 'fulfilled', user('owner-1', 'pharmacist') as any),
    /Only an authenticated pharmacist or administrator can dispense prescription orders/,
  );
  assert.equal(service.getOrder(order.id).status, 'processing');
});

function approvedPharmacyRecord(overrides: Record<string, unknown> = {}) {
  return {
    status: 'approved',
    verificationStatus: 'approved',
    discoveryEligible: true,
    premisesLicense: 'PL-1',
    superintendentPharmacistLicense: 'SPL-1',
    nafdacRegistrationNumbers: ['NAFDAC-1'],
    suspendedAt: null,
    revokedAt: null,
    invalidatedAt: null,
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    updatedAt: new Date(),
    createdAt: new Date(),
    ...overrides,
  };
}

async function pharmacyCheckoutService(record: Record<string, unknown>) {
  const service = new StorefrontService();
  const store = await service.createStorefront({
    ownerId: 'owner-1',
    name: 'Verified Pharmacy',
    type: 'pharmacy',
  });
  const product = await service.addProduct({
    storefrontId: store.id,
    name: 'OTC medicine',
    price: 100,
    stock: 5,
    nafdacRegistrationNumber: 'NAFDAC-1',
  });
  await service.updateProductApproval(store.id, product.id, {
    status: 'approved',
    reviewerId: 'admin-1',
  });

  let reservedStock = product.reservedStock;
  const tx = {
    product: {
      async findUnique() {
        return {
          id: product.id,
          storefrontId: store.id,
          stock: product.stock,
          reservedStock,
          approved: true,
          currency: 'NGN',
          name: product.name,
          metadata: {
            requiresNafdacVerification: true,
            requiresPrescription: false,
            nafdacRegistrationNumber: 'NAFDAC-1',
            active: true,
          },
        };
      },
      async updateMany() {
        reservedStock += 1;
        return { count: 1 };
      },
    },
    storefront: {
      async findUnique() {
        return { ownerId: 'owner-1', metadata: { type: 'pharmacy' } };
      },
    },
    pharmacyLegitimacyRecord: {
      async findFirst() {
        return record;
      },
    },
    order: {
      async create() {
        return {};
      },
    },
    prescriptionDispenseReservation: {
      async create() {
        return {};
      },
    },
  };

  (service as any).prisma = {
    order: { create: async () => ({}) },
    async $transaction(work: (client: typeof tx) => Promise<void>) {
      const reservedBefore = reservedStock;
      try {
        await work(tx);
      } catch (error) {
        reservedStock = reservedBefore;
        throw error;
      }
    },
  };

  return { service, store, product };
}

test('pharmacy checkout fails closed for suspended, revoked, and expired verification', async () => {
  const cases = [
    { label: 'suspended', record: approvedPharmacyRecord({ suspendedAt: new Date() }) },
    { label: 'revoked', record: approvedPharmacyRecord({ revokedAt: new Date() }) },
    {
      label: 'expired',
      record: approvedPharmacyRecord({ expiresAt: new Date(Date.now() - 60_000) }),
    },
  ] as const;

  for (const entry of cases) {
    const { service, store, product } = await pharmacyCheckoutService(entry.record);
    await assert.rejects(
      () =>
        service.createOrder({
          storefrontId: store.id,
          customerId: 'buyer-1',
          items: [{ productId: product.id, quantity: 1 }],
        }),
      /does not have current approved verification/,
      `expected ${entry.label} pharmacy checkout to fail closed`,
    );
    assert.equal(service.listOrders(store.id).length, 0);
    assert.equal(service.listInventory(store.id)[0]?.reservedStock, 0);
  }
});

test('prescription dispense fails closed when pharmacy verification lapses', async () => {
  const rows = hydratedRows('processing');
  let stock = 5;
  let reservedStock = 1;
  const tx = {
    product: {
      async updateMany() {
        stock -= 1;
        reservedStock -= 1;
        return { count: 1 };
      },
      async findUnique() {
        return { id: 'med-1', stock, reservedStock };
      },
    },
    prescriptionDispenseReservation: {
      async findUnique() {
        return { id: 'res-1', orderId: 'order-rx', prescriptionId: 'rx-1', status: 'reserved' };
      },
      async updateMany() {
        return { count: 1 };
      },
    },
    user: {
      async findUnique() {
        return { role: 'pharmacist' };
      },
    },
    storefront: {
      async findUnique() {
        return { ownerId: 'owner-1', metadata: { type: 'pharmacy' } };
      },
    },
    pharmacyLegitimacyRecord: {
      async findFirst() {
        return approvedPharmacyRecord({ suspendedAt: new Date() });
      },
    },
    prescription: {
      async findUnique() {
        return { pharmacyFulfillment: {} };
      },
      async updateMany() {
        return { count: 1 };
      },
    },
    auditLog: { async create() { return {}; } },
    order: { async updateMany() { return { count: 1 }; } },
  };
  const db = {
    ...reader('processing'),
    async $transaction(work: (client: typeof tx) => Promise<void>) {
      const stockBefore = stock;
      const reservedBefore = reservedStock;
      try {
        await work(tx);
      } catch (error) {
        stock = stockBefore;
        reservedStock = reservedBefore;
        throw error;
      }
    },
  };
  const service = new StorefrontService(db as any);
  await service.onModuleInit();

  await assert.rejects(
    () => service.updateOrderStatus('order-rx', 'fulfilled', 'pharmacist-1', 'pharmacist'),
    /Pharmacy verification is no longer current/,
  );
  assert.equal(stock, 5);
  assert.equal(reservedStock, 1);
  assert.equal(service.listOrders('pharm-1')[0]?.status, 'processing');
  assert.equal(rows.products[0]?.reservedStock, 1);
});
