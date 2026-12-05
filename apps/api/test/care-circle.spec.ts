import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class HttpError extends Error {}
class BadRequestException extends HttpError {}
class ForbiddenException extends HttpError {}
class NotFoundException extends HttpError {}
const nestStub = {
  Injectable: () => () => undefined,
  Optional: () => () => undefined,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
moduleWithLoad._load = function loadWithNestStub(request, parent, isMain) {
  if (request === '@nestjs/common') return nestStub;
  return originalLoad(request, parent, isMain);
};

const { CareCircleService } = require('../src/modules/care-circle/care-circle.service') as
  typeof import('../src/modules/care-circle/care-circle.service');

function fixture() {
  const grants = new Map<string, any>();
  const users = new Map([
    ['patient-1', { id: 'patient-1', isMinor: false, guardianId: null }],
    ['caregiver-1', { id: 'caregiver-1', email: 'caregiver@example.com', isMinor: false, guardianId: null }],
    ['minor-1', { id: 'minor-1', isMinor: true, guardianId: 'guardian-1' }],
    ['guardian-1', { id: 'guardian-1', isMinor: false, guardianId: null }],
  ]);
  const prisma = {
    user: { findUnique: async ({ where }: any) => [...users.values()].find((user: any) => (where.id != null && user.id === where.id) || (where.email != null && user.email === where.email)) || null },
    caregiverAccessGrant: {
      findUnique: async ({ where }: any) => grants.get(where.id || where.patientId_caregiverId.patientId + ':' + where.patientId_caregiverId.caregiverId) || null,
      findFirst: async ({ where }: any) => {
        const row = grants.get(where.patientId + ':' + where.caregiverId);
        return row && row.status === 'active' && row.permissions.includes(where.permissions.has) &&
          (!row.expiresAt || row.expiresAt > new Date()) ? { id: row.id } : null;
      },
      upsert: async ({ where, create, update }: any) => {
        const key = where.patientId_caregiverId.patientId + ':' + where.patientId_caregiverId.caregiverId;
        const old = grants.get(key);
        const row = { ...(old || create), ...(old ? update : {}), status: old?.status || create.status || 'pending', id: old?.id || create.id };
        grants.set(key, row);
        grants.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const row = grants.get(where.id);
        const next = { ...row, ...data };
        grants.set(row.patientId + ':' + row.caregiverId, next);
        grants.set(row.id, next);
        return next;
      },
      findMany: async () => [...new Set(grants.values())],
    },
  };
  const auditEvents: any[] = [];
  const audit = { logDurable: async (event: any) => auditEvents.push(event) };
  return { service: new CareCircleService(prisma as any, audit as any), auditEvents };
}

test('caregiver access starts pending and becomes active only after caregiver acceptance', async () => {
  const { service, auditEvents } = fixture();
  const invitation = await service.invite('patient-1', {
    caregiverId: 'caregiver-1',
    permissions: ['appointments', 'care_coordination'],
  });
  assert.equal(invitation.status, 'pending');
  await assert.rejects(() => service.assertPermission('patient-1', 'caregiver-1', 'appointments'), ForbiddenException);
  await assert.rejects(() => service.accept('intruder', invitation.id), ForbiddenException);
  const accepted = await service.accept('caregiver-1', invitation.id);
  assert.equal(accepted.status, 'active');
  await service.assertPermission('patient-1', 'caregiver-1', 'appointments');
  await assert.rejects(() => service.assertPermission('patient-1', 'caregiver-1', 'care_plan'), ForbiddenException);
  assert.equal(auditEvents.length, 2);
});

test('patient or caregiver can revoke access and revocation immediately removes permission', async () => {
  const { service } = fixture();
  const invitation = await service.invite('patient-1', {
    caregiverId: 'caregiver-1',
    permissions: ['appointments'],
  });
  await service.accept('caregiver-1', invitation.id);
  await service.revoke('patient-1', invitation.id);
  await assert.rejects(() => service.assertPermission('patient-1', 'caregiver-1', 'appointments'), ForbiddenException);
});

test('patients cannot grant access to themselves or use unsupported permissions', async () => {
  const { service } = fixture();
  await assert.rejects(() => service.invite('patient-1', {
    caregiverId: 'patient-1', permissions: ['appointments'],
  }), BadRequestException);
  await assert.rejects(() => service.invite('patient-1', {
    caregiverId: 'caregiver-1', permissions: ['clinical_records'],
  }), BadRequestException);
  await assert.rejects(() => service.invite('minor-1', {
    caregiverId: 'caregiver-1', permissions: ['appointments'],
  }), ForbiddenException);
});

test('caregiver invitations can resolve an existing account by email', async () => {
  const { service } = fixture();
  const invitation = await service.invite('patient-1', {
    caregiverEmail: ' Caregiver@Example.com ',
    permissions: ['appointments'],
  });
  assert.equal(invitation.caregiverId, 'caregiver-1');
  assert.equal(invitation.status, 'pending');
});
