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

const { OrganizationService } =
  require('../src/modules/organizations/organization.service') as typeof import('../src/modules/organizations/organization.service');

function newOrg() {
  const service = new OrganizationService();
  return service;
}

test('a new organization starts free / self-declared with a primary branch and owner seat', async () => {
  const service = newOrg();
  const org = await service.createOrganization({
    name: 'Nearby Pharmacy',
    kind: 'pharmacy',
    ownerUserId: 'owner-1',
  });

  assert.equal(org.planTier, 'free');
  assert.equal(org.verificationTier, 'self_declared');

  const summary = service.getOrganizationSummary(org.id);
  assert.equal(summary.branchCount, 1);
  assert.equal(summary.seatCount, 1); // owner
  assert.deepEqual([...summary.capabilities].sort(), ['bookings', 'profile']);
});

test('free plan enforces the seat limit (2 incl. owner)', async () => {
  const service = newOrg();
  const org = await service.createOrganization({
    name: 'Clinic',
    kind: 'clinic',
    ownerUserId: 'owner-1',
  });

  await service.inviteMember(org.id, { email: 'nurse@clinic.test', role: 'clinician' });
  await assert.rejects(
    service.inviteMember(org.id, { email: 'front@clinic.test', role: 'front_desk' }),
    /plan includes 2 seats/,
  );
});

test('upgrading to starter unlocks inventory + analytics and more seats', async () => {
  const service = newOrg();
  const org = await service.createOrganization({
    name: 'Clinic',
    kind: 'clinic',
    ownerUserId: 'owner-1',
  });

  await service.setPlanTier(org.id, 'starter');
  const caps = service.effectiveCapabilities(org.id);
  assert.ok(caps.includes('inventory'));
  assert.ok(caps.includes('analytics'));

  // Now more seats are allowed.
  await service.inviteMember(org.id, { email: 'a@clinic.test', role: 'clinician' });
  await service.inviteMember(org.id, { email: 'b@clinic.test', role: 'front_desk' });
  assert.equal(service.listMembers(org.id).length, 3);
});

test('a second branch requires the multi_branch capability', async () => {
  const service = newOrg();
  const org = await service.createOrganization({
    name: 'Hospital',
    kind: 'hospital',
    ownerUserId: 'owner-1',
  });

  await assert.rejects(
    service.addBranch(org.id, { name: 'Annex' }),
    /branch/i,
  );

  await service.setPlanTier(org.id, 'professional');
  const branch = await service.addBranch(org.id, { name: 'Annex' });
  assert.equal(branch.name, 'Annex');
  assert.equal(service.listBranches(org.id).length, 2);
});

test('emergency capability is granted by Enterprise but only effective once verified', async () => {
  const service = newOrg();
  const org = await service.createOrganization({
    name: 'Teaching Hospital',
    kind: 'hospital',
    ownerUserId: 'owner-1',
  });
  await service.setPlanTier(org.id, 'enterprise');

  // Granted by plan, but NOT effective while self-declared.
  assert.equal(service.hasCapability(org.id, 'life_network.emergency_requests'), false);

  const submission = await service.requestVerification(org.id, {
    requestedTier: 'document_verified',
    licenseNumber: 'LIC-123',
  });
  await service.reviewVerification(submission.id, {
    approve: true,
    reviewerId: 'admin-1',
  });

  assert.equal(service.getOrganization(org.id).verificationTier, 'document_verified');
  assert.equal(service.hasCapability(org.id, 'life_network.emergency_requests'), true);
});

test('accepting an invite activates the seat', async () => {
  const service = newOrg();
  const org = await service.createOrganization({
    name: 'Lab',
    kind: 'laboratory',
    ownerUserId: 'owner-1',
  });
  const invite = await service.inviteMember(org.id, {
    email: 'tech@lab.test',
    role: 'lab_tech',
  });
  assert.equal(invite.status, 'invited');

  const accepted = await service.acceptInvite(invite.id, 'user-42');
  assert.equal(accepted.status, 'active');
  assert.equal(accepted.userId, 'user-42');
});

// Restore loader for any subsequent suites.
test.after(() => {
  moduleWithLoad._load = originalLoad;
});
