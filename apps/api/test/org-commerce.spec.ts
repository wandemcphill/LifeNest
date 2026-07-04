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

const { OrgCommerceService } =
  require('../src/modules/org-commerce/org-commerce.service') as typeof import('../src/modules/org-commerce/org-commerce.service');

type Service = InstanceType<typeof OrgCommerceService>;

function listing(service: Service, over: Record<string, unknown> = {}) {
  return service.createListing({
    organizationId: 'org-1',
    name: 'GP consultation',
    priceNgn: 5000,
    category: 'consultation',
    ...over,
  } as any);
}

test('a service listing is created active with a normalized price', () => {
  const service = new OrgCommerceService();
  const created = listing(service, { priceNgn: 5000.7 });
  assert.equal(created.active, true);
  assert.equal(created.priceNgn, 5001);
  assert.equal(service.listListings('org-1').length, 1);
  assert.equal(service.listListings('org-2').length, 0);
});

test('updating a listing can change price and deactivate it', () => {
  const service = new OrgCommerceService();
  const created = listing(service);
  const updated = service.updateListing(created.id, { priceNgn: 6000, active: false });
  assert.equal(updated.priceNgn, 6000);
  assert.equal(updated.active, false);
});

test('a booking snapshots the listing price and starts requested', () => {
  const service = new OrgCommerceService();
  const created = listing(service, { priceNgn: 5000 });
  const booking = service.createBooking({
    organizationId: 'org-1',
    serviceListingId: created.id,
    customerId: 'cust-1',
    scheduledFor: '2026-08-01T10:00:00.000Z',
    reference: 'book-1',
  });
  assert.equal(booking.status, 'requested');
  assert.equal(booking.amountNgn, 5000);
});

test('booking creation is idempotent per (org, reference)', () => {
  const service = new OrgCommerceService();
  const created = listing(service);
  const first = service.createBooking({
    organizationId: 'org-1',
    serviceListingId: created.id,
    customerId: 'cust-1',
    scheduledFor: '2026-08-01T10:00:00.000Z',
    reference: 'dupe',
  });
  const second = service.createBooking({
    organizationId: 'org-1',
    serviceListingId: created.id,
    customerId: 'cust-1',
    scheduledFor: '2026-08-01T10:00:00.000Z',
    reference: 'dupe',
  });
  assert.equal(first.id, second.id);
  assert.equal(service.listBookings('org-1').length, 1);
});

test('an inactive service cannot be booked', () => {
  const service = new OrgCommerceService();
  const created = listing(service);
  service.updateListing(created.id, { active: false });
  assert.throws(
    () =>
      service.createBooking({
        organizationId: 'org-1',
        serviceListingId: created.id,
        customerId: 'cust-1',
        scheduledFor: '2026-08-01T10:00:00.000Z',
        reference: 'book-x',
      }),
    /not currently bookable/,
  );
});

test('booking status follows the allowed transition graph', () => {
  const service = new OrgCommerceService();
  const created = listing(service);
  const booking = service.createBooking({
    organizationId: 'org-1',
    serviceListingId: created.id,
    customerId: 'cust-1',
    scheduledFor: '2026-08-01T10:00:00.000Z',
    reference: 'flow',
  });
  const confirmed = service.updateBookingStatus(booking.id, 'confirmed');
  assert.equal(confirmed.status, 'confirmed');
  const paid = service.updateBookingStatus(booking.id, 'paid', 'escrow-ref-1');
  assert.equal(paid.status, 'paid');
  assert.equal(paid.paymentReference, 'escrow-ref-1');
  // paid → requested is not allowed
  assert.throws(() => service.updateBookingStatus(booking.id, 'requested'), /Cannot move booking/);
});

test('sales summary recognizes only paid/completed revenue and nets commission', () => {
  const service = new OrgCommerceService();
  const a = listing(service, { priceNgn: 10000 });
  const b = listing(service, { name: 'Lab test', priceNgn: 4000 });

  // paid booking → recognized
  const paid = service.createBooking({
    organizationId: 'org-1',
    serviceListingId: a.id,
    customerId: 'c1',
    scheduledFor: '2026-08-01T10:00:00.000Z',
    reference: 'r1',
  });
  service.updateBookingStatus(paid.id, 'confirmed');
  service.updateBookingStatus(paid.id, 'paid');

  // requested booking → NOT recognized
  service.createBooking({
    organizationId: 'org-1',
    serviceListingId: b.id,
    customerId: 'c2',
    scheduledFor: '2026-08-02T10:00:00.000Z',
    reference: 'r2',
  });

  const summary = service.salesSummary('org-1');
  assert.equal(summary.grossNgn, 10000);
  assert.equal(summary.commissionNgn, 1000);
  assert.equal(summary.netNgn, 9000);
  assert.equal(summary.bookingsCount, 1);
  assert.equal(summary.topServiceIds[0], a.id);
});

function bookingFor(service: Service) {
  const l = listing(service);
  return service.createBooking({
    organizationId: 'org-1',
    serviceListingId: l.id,
    customerId: 'cust-1',
    scheduledFor: '2026-08-01T10:00:00.000Z',
    reference: `ref-${l.id}`,
  });
}

test('attachEscrow links the transaction and confirms a requested booking', () => {
  const service = new OrgCommerceService();
  const booking = bookingFor(service);
  const linked = service.attachEscrow(booking.id, {
    protectedTransactionId: 'esc-1',
    protectedReference: 'LN-ESCROW-1',
    escrowFeeAmount: 250,
  });
  assert.equal(linked.status, 'confirmed');
  assert.equal(linked.protectedTransactionId, 'esc-1');
  assert.equal(linked.protectedReference, 'LN-ESCROW-1');
  assert.equal(linked.paymentReference, 'LN-ESCROW-1');
  assert.equal(linked.escrowFeeAmount, 250);
});

test('reconcileEscrowStatus advances a booking to paid when escrow is funded_held', () => {
  const service = new OrgCommerceService();
  const booking = bookingFor(service);
  service.attachEscrow(booking.id, { protectedTransactionId: 'esc-1' });
  const paid = service.reconcileEscrowStatus(booking.id, 'funded_held');
  assert.equal(paid.status, 'paid');
  const completed = service.reconcileEscrowStatus(booking.id, 'released');
  assert.equal(completed.status, 'completed');
});

test('reconcileEscrowStatus never regresses a booking (advance-only)', () => {
  const service = new OrgCommerceService();
  const booking = bookingFor(service);
  service.attachEscrow(booking.id, { protectedTransactionId: 'esc-1' });
  service.reconcileEscrowStatus(booking.id, 'released'); // → completed
  const stillCompleted = service.reconcileEscrowStatus(booking.id, 'awaiting_payment');
  assert.equal(stillCompleted.status, 'completed');
});

test('a reconciled paid booking is recognized in the sales summary', () => {
  const service = new OrgCommerceService();
  const booking = bookingFor(service);
  service.attachEscrow(booking.id, { protectedTransactionId: 'esc-1' });
  service.reconcileEscrowStatus(booking.id, 'funded_held');
  const summary = service.salesSummary('org-1');
  assert.equal(summary.bookingsCount, 1);
  assert.equal(summary.grossNgn, 5000);
});
