import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestForbiddenException extends Error {}
class TestBadRequestException extends Error {}

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  BadRequestException: TestBadRequestException,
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
  UseGuards: decoratorFactory,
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
  if (request === '@nestjs/common') return nestCommonStub;
  if (request === '../../common/decorators/roles.decorator' || request.endsWith('roles.decorator')) {
    return { Roles: decoratorFactory };
  }
  if (request.includes('pilot-freeze')) {
    return { PilotFreezeCheck: decoratorFactory };
  }
  return originalLoad(request, parent, isMain);
};

const { PharmacyVerificationService } = require('../src/modules/pharmacy-verification/pharmacy-verification.service') as typeof import(
  '../src/modules/pharmacy-verification/pharmacy-verification.service'
);
const { MedicalController } = require('../src/modules/medical/medical.controller') as typeof import(
  '../src/modules/medical/medical.controller'
);

function user(id: string, role = 'user') {
  return { id, email: `${id}@example.com`, role, verified: true };
}

test('pharmacy submit ignores client fulfillmentStatus claims', () => {
  const pharmacies = new PharmacyVerificationService();
  const submitted = pharmacies.submitPharmacy({
    pharmacyId: 'pharm-1',
    submittedBy: 'owner-1',
    premisesLicense: 'PL-1',
    superintendentPharmacistLicense: 'SPL-1',
    nafdacRegistrationNumbers: ['NAFDAC-1'],
    fulfillmentStatus: 'review_verified' as any,
  });
  assert.equal(submitted.fulfillmentStatus, 'not_verified');
  assert.equal(submitted.discoveryEligible, false);
});

test('pharmacy resubmit rejects ownership transfer and non-owners', async () => {
  const pharmacies = new PharmacyVerificationService();
  const submitted = pharmacies.submitPharmacy({
    pharmacyId: 'pharm-1',
    submittedBy: 'owner-1',
    premisesLicense: 'PL-1',
    superintendentPharmacistLicense: 'SPL-1',
    nafdacRegistrationNumbers: ['NAFDAC-1'],
  });
  pharmacies.reject(submitted.id, { reviewerId: 'admin-1', note: 'fix docs' });

  let storeOwner = 'owner-2';
  const prisma = {
    storefront: {
      async findUnique({ where }: { where: { id: string } }) {
        if (where.id !== 'pharm-1') return null;
        return { ownerId: storeOwner, metadata: { type: 'pharmacy' } };
      },
    },
  };

  const controller = new MedicalController(
    { listHospitals: () => [] } as any,
    { listLabs: () => [] } as any,
    pharmacies as any,
    { getProfessional: () => undefined } as any,
    { listApprovedSearchDocuments: () => [] } as any,
    undefined,
    undefined,
    prisma as any,
  );

  await assert.rejects(
    () => controller.resubmitPharmacy(submitted.id, { premisesLicense: 'PL-2' }, user('stranger') as any),
    TestForbiddenException,
  );

  await assert.rejects(
    () => controller.resubmitPharmacy(submitted.id, { premisesLicense: 'PL-2' }, user('owner-1') as any),
    TestForbiddenException,
  );

  storeOwner = 'owner-1';
  const durable: any[] = [];
  (pharmacies as any).persistDurably = async (record: unknown) => {
    durable.push(record);
  };
  const result = await controller.resubmitPharmacy(
    submitted.id,
    { premisesLicense: 'PL-2', fulfillmentStatus: 'review_verified' },
    user('owner-1') as any,
  );
  assert.equal(result?.status, 'submitted');
  assert.equal(pharmacies.getPharmacyVerification(submitted.id)?.fulfillmentStatus, 'not_verified');
  assert.equal(durable.length, 1);
});

test('public pharmacy verification redacts licenses and evidence', () => {
  const pharmacies = new PharmacyVerificationService();
  const submitted = pharmacies.submitPharmacy({
    pharmacyId: 'pharm-1',
    submittedBy: 'owner-1',
    premisesLicense: 'SECRET-LICENSE',
    superintendentPharmacistLicense: 'SECRET-SPL',
    nafdacRegistrationNumbers: ['NAFDAC-SECRET'],
    evidence: { documentUrl: 'https://example.invalid/private.pdf' },
  });
  pharmacies.beginReview(submitted.id, { reviewerId: 'admin-1' });
  pharmacies.approve(submitted.id, { reviewerId: 'admin-1' });

  const controller = new MedicalController(
    { listHospitals: () => [] } as any,
    { listLabs: () => [] } as any,
    pharmacies as any,
    { getProfessional: () => undefined } as any,
    { listApprovedSearchDocuments: () => [] } as any,
  );

  const publicView = controller.getPharmacyVerification(submitted.id, user('stranger') as any);
  assert.ok(publicView);
  assert.equal((publicView as any).premisesLicense, undefined);
  assert.equal((publicView as any).superintendentPharmacistLicense, undefined);
  assert.equal((publicView as any).nafdacRegistrationNumbers, undefined);
  assert.equal((publicView as any).verificationEvidence, undefined);

  const ownerView = controller.getPharmacyVerification(submitted.id, user('owner-1') as any);
  assert.equal((ownerView as any).premisesLicense, 'SECRET-LICENSE');
});
