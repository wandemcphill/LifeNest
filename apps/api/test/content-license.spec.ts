import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStubProxy = createNestCommonStub({});

moduleWithLoad._load = function loadWithStubs(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  if (request.includes('audit/audit.service')) {
    return { AuditService: class AuditService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { ContentLicenseService } =
  require('../src/modules/content-license/content-license.service') as typeof import('../src/modules/content-license/content-license.service');

type Service = InstanceType<typeof ContentLicenseService>;

function listing(service: Service, over: Record<string, unknown> = {}) {
  return service.createListing({
    assetId: 'reel-1',
    creatorId: 'creator-1',
    title: 'Diabetes education reel',
    priceNgn: 50000,
    usageScope: 'educational',
    termDays: 365,
    rightsCleared: true,
    ...over,
  } as any);
}

test('a listing is not discoverable until the creator clears rights', () => {
  const service = new ContentLicenseService();
  const draft = listing(service, { rightsCleared: false });
  assert.equal(draft.active, false);
  assert.equal(service.catalog().length, 0);

  const cleared = service.updateListing(draft.id, { rightsCleared: true });
  assert.equal(cleared.active, true);
  assert.equal(service.catalog().length, 1);
});

test('a rights-cleared listing appears in the catalog', () => {
  const service = new ContentLicenseService();
  listing(service);
  assert.equal(service.catalog().length, 1);
  assert.equal(service.catalog()[0].assetId, 'reel-1');
});

test('createAgreement freezes the rights and prices from the listing', () => {
  const service = new ContentLicenseService();
  const l = listing(service, { exclusivity: 'non_exclusive', territory: 'NG' });
  const agreement = service.createAgreement({
    listingId: l.id,
    licenseeOrgId: 'hospital-1',
    reference: 'lic-1',
  });
  assert.equal(agreement.status, 'requested');
  assert.equal(agreement.amountNgn, 50000);
  assert.equal(agreement.creatorId, 'creator-1');
  assert.deepEqual(agreement.grantedRights, {
    usageScope: 'educational',
    territory: 'NG',
    termDays: 365,
    exclusivity: 'non_exclusive',
  });
});

test('createAgreement is idempotent per (listing, licensee, reference)', () => {
  const service = new ContentLicenseService();
  const l = listing(service);
  const first = service.createAgreement({ listingId: l.id, licenseeOrgId: 'hospital-1', reference: 'lic-9' });
  const second = service.createAgreement({ listingId: l.id, licenseeOrgId: 'hospital-1', reference: 'lic-9' });
  assert.equal(first.id, second.id);
});

test('an uncleared listing cannot be licensed', () => {
  const service = new ContentLicenseService();
  const draft = listing(service, { rightsCleared: false });
  assert.throws(
    () => service.createAgreement({ listingId: draft.id, licenseeOrgId: 'hospital-1', reference: 'x' }),
    /not available/,
  );
});

test('an exclusive license locks the asset — no further license can be granted', () => {
  const service = new ContentLicenseService();
  const l = listing(service, { exclusivity: 'exclusive' });
  service.createAgreement({ listingId: l.id, licenseeOrgId: 'hospital-1', reference: 'excl-1' });
  assert.throws(
    () => service.createAgreement({ listingId: l.id, licenseeOrgId: 'hospital-2', reference: 'excl-2' }),
    /exclusive/,
  );
});

test('a non-exclusive asset cannot be re-licensed while an exclusive one is active', () => {
  const service = new ContentLicenseService();
  // Two listings for the same asset: one exclusive (sold first), one non-exclusive.
  const exclusive = listing(service, { exclusivity: 'exclusive' });
  const open = listing(service, { exclusivity: 'non_exclusive' });
  service.createAgreement({ listingId: exclusive.id, licenseeOrgId: 'hospital-1', reference: 'e1' });
  assert.throws(
    () => service.createAgreement({ listingId: open.id, licenseeOrgId: 'hospital-2', reference: 'o1' }),
    /exclusive/,
  );
});

test('escrow attach confirms; funded advances to paid; released grants (advance-only)', () => {
  const service = new ContentLicenseService();
  const l = listing(service);
  const a = service.createAgreement({ listingId: l.id, licenseeOrgId: 'hospital-1', reference: 'r1' });

  const confirmed = service.attachEscrow(a.id, { protectedTransactionId: 'pt-1', protectedReference: 'PT-1' });
  assert.equal(confirmed.status, 'confirmed');

  assert.equal(service.reconcileEscrowStatus(a.id, 'funded_held').status, 'paid');
  assert.equal(service.reconcileEscrowStatus(a.id, 'released').status, 'granted');
  // advance-only: a late awaiting_payment read cannot regress a granted agreement.
  assert.equal(service.reconcileEscrowStatus(a.id, 'awaiting_payment').status, 'granted');
});

test('revoking an unsettled agreement cancels it without flagging a refund', () => {
  const service = new ContentLicenseService();
  const l = listing(service);
  const a = service.createAgreement({ listingId: l.id, licenseeOrgId: 'hospital-1', reference: 'rv-1' });

  const revoked = service.revokeAgreement(a.id, 'creator withdrew consent');
  assert.equal(revoked.status, 'cancelled');
  assert.equal(revoked.revokedReason, 'creator withdrew consent');
  assert.equal(revoked.refundRequired, false);
});

test('revoking a paid/granted agreement flags refundRequired', () => {
  const service = new ContentLicenseService();
  const l = listing(service);
  const a = service.createAgreement({ listingId: l.id, licenseeOrgId: 'hospital-1', reference: 'rv-2' });
  service.attachEscrow(a.id, { protectedTransactionId: 'pt-2' });
  service.reconcileEscrowStatus(a.id, 'funded_held'); // -> paid

  const revoked = service.revokeAgreement(a.id, 'takedown');
  assert.equal(revoked.status, 'cancelled');
  assert.equal(revoked.refundRequired, true);
});

test('revocation is idempotent — revoking an already-cancelled agreement is a no-op', () => {
  const service = new ContentLicenseService();
  const l = listing(service);
  const a = service.createAgreement({ listingId: l.id, licenseeOrgId: 'hospital-1', reference: 'rv-3' });
  service.revokeAgreement(a.id, 'first reason');
  const second = service.revokeAgreement(a.id, 'second reason');
  assert.equal(second.revokedReason, 'first reason');
});

test('revoking all licensing for an asset cascades to every agreement and pulls listings from the catalog', () => {
  const service = new ContentLicenseService();
  const l = listing(service, { exclusivity: 'non_exclusive' });
  const a1 = service.createAgreement({ listingId: l.id, licenseeOrgId: 'hospital-1', reference: 'cx-1' });
  assert.equal(service.catalog().length, 1);

  const revoked = service.revokeAgreementsForAsset(l.assetId, 'creator withdrew all licensing consent');
  assert.equal(revoked.length, 1);
  assert.equal(revoked[0].id, a1.id);
  assert.equal(revoked[0].status, 'cancelled');
  // the listing is pulled out of the catalog and no longer rights-cleared.
  assert.equal(service.catalog().length, 0);
  assert.equal(service.listListingsByCreator('creator-1')[0].active, false);
  assert.equal(service.listListingsByCreator('creator-1')[0].rightsCleared, false);
});

test('listAgreementsForCreator returns a creator\'s sales across all their assets', () => {
  const service = new ContentLicenseService();
  const l1 = listing(service, { assetId: 'reel-1' });
  const l2 = listing(service, { assetId: 'reel-2' });
  service.createAgreement({ listingId: l1.id, licenseeOrgId: 'hospital-1', reference: 'a1' });
  service.createAgreement({ listingId: l2.id, licenseeOrgId: 'hospital-2', reference: 'a2' });

  const sales = service.listAgreementsForCreator('creator-1');
  assert.equal(sales.length, 2);
  assert.equal(service.listAgreementsForCreator('other-creator').length, 0);
});
