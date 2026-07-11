/**
 * The public facility directory/profile surface must only ever expose
 * approved hospitals -- submitted/in_review/rejected/suspended entries are
 * admin-only. Proves the filtering and the 404 fallback for non-approved or
 * unknown ids.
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

const { HospitalDirectoryService } = require('../src/modules/hospital-directory/hospital-directory.service') as typeof import(
  '../src/modules/hospital-directory/hospital-directory.service'
);
const { HospitalFacilitiesController } = require('../src/modules/hospitals/hospital-facilities.controller') as typeof import(
  '../src/modules/hospitals/hospital-facilities.controller'
);

function setup() {
  const service = new HospitalDirectoryService();
  const controller = new HospitalFacilitiesController(service);
  return { service, controller };
}

test('list only returns approved hospitals', () => {
  const { service, controller } = setup();
  const approved = service.registerHospital({ name: 'Approved Clinic' });
  service.beginHospitalReview(approved.id);
  service.approveHospital(approved.id);

  service.registerHospital({ name: 'Pending Clinic' });

  const list = controller.list() as any[];
  assert.equal(list.length, 1);
  assert.equal(list[0].name, 'Approved Clinic');
});

test('get returns an approved facility profile', () => {
  const { service, controller } = setup();
  const hospital = service.registerHospital({ name: 'Approved Clinic' });
  service.beginHospitalReview(hospital.id);
  service.approveHospital(hospital.id);

  const profile = controller.get(hospital.id) as any;
  assert.equal(profile.id, hospital.id);
  assert.equal(profile.verificationStatus, 'approved');
});

test('get 404s for a facility that is not yet approved', () => {
  const { service, controller } = setup();
  const hospital = service.registerHospital({ name: 'Pending Clinic' });

  assert.throws(() => controller.get(hospital.id), { name: 'NotFoundException' });
});

test('get 404s for an unknown facility id', () => {
  const { controller } = setup();

  assert.throws(() => controller.get('missing'), { name: 'NotFoundException' });
});
