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
