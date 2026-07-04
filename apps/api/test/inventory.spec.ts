import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStubProxy = createNestCommonStub({});

moduleWithLoad._load = function loadWithStubs(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { InventoryService } =
  require('../src/modules/inventory/inventory.service') as typeof import('../src/modules/inventory/inventory.service');

function item(service: InstanceType<typeof InventoryService>, over: Record<string, unknown> = {}) {
  return service.createItem({
    organizationId: 'org-1',
    name: 'Amoxicillin 500mg',
    unitPriceNgn: 1500,
    lowStockThreshold: 5,
    initialStock: 10,
    ...over,
  } as any);
}

test('onHand is the sum of movements (restock then sale)', () => {
  const service = new InventoryService();
  const created = item(service);
  assert.equal(created.onHand, 10);
  service.recordMovement(created.id, { kind: 'sale', quantityDelta: -3, reference: 's1' });
  assert.equal(service.onHand(created.id), 7);
  service.recordMovement(created.id, { kind: 'restock', quantityDelta: 20, reference: 'r1' });
  assert.equal(service.onHand(created.id), 27);
});

test('movements are idempotent per (item, reference)', () => {
  const service = new InventoryService();
  const created = item(service);
  service.recordMovement(created.id, { kind: 'sale', quantityDelta: -2, reference: 's1' });
  service.recordMovement(created.id, { kind: 'sale', quantityDelta: -2, reference: 's1' });
  assert.equal(service.onHand(created.id), 8); // charged once
});

test('a sale cannot drive stock negative', () => {
  const service = new InventoryService();
  const created = item(service, { initialStock: 3 });
  assert.throws(
    () => service.recordMovement(created.id, { kind: 'sale', quantityDelta: -5, reference: 's1' }),
    /Not enough stock/,
  );
  assert.equal(service.onHand(created.id), 3);
});

test('low-stock alert fires when onHand <= threshold', () => {
  const service = new InventoryService();
  const created = item(service, { initialStock: 6, lowStockThreshold: 5 });
  assert.equal(service.getAlerts('org-1').length, 0);
  service.recordMovement(created.id, { kind: 'sale', quantityDelta: -2, reference: 's1' }); // 4
  const alerts = service.getAlerts('org-1');
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].kind, 'low_stock');
});

test('expiry alerts flag expired and soon-to-expire items', () => {
  const service = new InventoryService();
  const soon = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
  const past = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  item(service, { name: 'Expiring', expiresAt: soon, initialStock: 50 });
  item(service, { name: 'Expired', expiresAt: past, initialStock: 50 });
  const kinds = service.getAlerts('org-1').map((a) => a.kind).sort();
  assert.ok(kinds.includes('expiring'));
  assert.ok(kinds.includes('expired'));
});

test('listItems is scoped to the organization', () => {
  const service = new InventoryService();
  item(service);
  item(service, { organizationId: 'org-2', name: 'Other' });
  assert.equal(service.listItems('org-1').length, 1);
  assert.equal(service.listItems('org-2').length, 1);
});
