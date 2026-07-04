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

const { DonorService } =
  require('../src/modules/donor/donor.service') as typeof import('../src/modules/donor/donor.service');
const { EligibilityService } =
  require('../src/modules/eligibility/eligibility.service') as typeof import('../src/modules/eligibility/eligibility.service');

function newDonor() {
  return new DonorService(undefined, new EligibilityService());
}

test('a new donor profile has safe defaults', () => {
  const service = newDonor();
  const p = service.getProfile('u1');
  assert.equal(p.isEmergencyResponder, false);
  assert.equal(p.consentedEmergencyMatching, false);
  assert.equal(p.lifetimeDonations, 0);
  assert.equal(p.nextEligibleAt, undefined);
});

test('updating stores blood type + responder + coarse location', () => {
  const service = newDonor();
  const p = service.updateProfile('u1', {
    bloodType: 'O-',
    isEmergencyResponder: true,
    locationBucket: 'lagos-mainland',
    consentedEmergencyMatching: true,
  });
  assert.equal(p.bloodType, 'O-');
  assert.equal(p.isEmergencyResponder, true);
  assert.equal(p.locationBucket, 'lagos-mainland');
  assert.equal(p.consentedEmergencyMatching, true);
});

test('recording a donation increments lifetime count and derives next-eligible', () => {
  const service = newDonor();
  const p = service.recordDonation('u1', new Date().toISOString());
  assert.equal(p.lifetimeDonations, 1);
  assert.ok(p.nextEligibleAt); // 90 days out
});

test('eligibility folds in the stored last-donation date', () => {
  const service = newDonor();
  service.recordDonation('u1', new Date().toISOString()); // just donated
  const r = service.checkEligibility('u1', 'blood', {});
  assert.equal(r.result, 'deferred_temporary'); // within the 90-day interval
  assert.ok(r.nextEligibleAt);
});

test('a donor with no recent donation and clean answers is eligible', () => {
  const service = newDonor();
  const r = service.checkEligibility('u1', 'blood', {
    ageYears: 28,
    weightKg: 65,
  });
  assert.equal(r.result, 'eligible');
});
