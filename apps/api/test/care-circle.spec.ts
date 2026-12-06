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
  const tasks = new Map<string, any>();
  const users = new Map([
    ['patient-1', { id: 'patient-1', fullName: 'Adult Patient', displayName: 'Adult Patient', isMinor: false, guardianId: null }],
    ['caregiver-1', { id: 'caregiver-1', email: 'caregiver@example.com', fullName: 'Caregiver Member', displayName: 'Caregiver Member', isMinor: false, guardianId: null }],
    ['minor-1', { id: 'minor-1', fullName: 'Minor Dependent', displayName: 'Minor Dependent', isMinor: true, guardianId: 'guardian-1' }],
    ['guardian-1', { id: 'guardian-1', fullName: 'Registered Guardian', displayName: 'Registered Guardian', isMinor: false, guardianId: null }],
  ]);
  const prisma = {
    user: {
      findUnique: async ({ where }: any) => [...users.values()].find((user: any) => (where.id != null && user.id === where.id) || (where.email != null && user.email === where.email)) || null,
      findMany: async ({ where }: any) => [...users.values()].filter((user: any) => user.guardianId === where.guardianId && user.isMinor === where.isMinor),
    },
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
        const row = { ...(old || create), ...(old ? update : {}), status: (old ? update.status : create.status) || old?.status || 'pending', id: old?.id || create.id };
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
      findMany: async ({ where }: any = {}) => {
        const rows = [...new Set(grants.values())];
        if (!where.caregiverId) return rows;
        return rows
          .filter((row) => row.caregiverId === where.caregiverId &&
            row.status === 'active' &&
            row.permissions.includes(where.permissions.has) &&
            (!row.expiresAt || row.expiresAt > new Date()))
          .map((row) => ({ patient: users.get(row.patientId) }));
      },
    },
    careCircleTask: {
      findUnique: async ({ where }: any) => tasks.get(where.id) || null,
      findMany: async ({ where }: any) => [...tasks.values()].filter((task) => task.patientId === where.patientId),
      create: async ({ data }: any) => {
        const now = new Date();
        const row = { ...data, status: 'open', completedAt: null, createdAt: now, updatedAt: now };
        tasks.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        const old = tasks.get(where.id);
        const row = { ...old, ...data, updatedAt: new Date() };
        tasks.set(row.id, row);
        return row;
      },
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
  await assert.rejects(() => service.accept('intruder', invitation.id), NotFoundException);
  await assert.rejects(() => service.accept('intruder', 'missing-grant'), NotFoundException);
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

  const reinvite = await service.invite('patient-1', {
    caregiverId: 'caregiver-1',
    permissions: ['appointments'],
  });
  await service.accept('caregiver-1', reinvite.id);
  await service.revoke('caregiver-1', reinvite.id);
  await assert.rejects(() => service.assertPermission('patient-1', 'caregiver-1', 'appointments'), ForbiddenException);
});

test('expired grants and unauthorized patient ids cannot escalate appointments permission', async () => {
  const { service } = fixture();
  await assert.rejects(
    () =>
      service.invite('patient-1', {
        caregiverId: 'caregiver-1',
        permissions: ['appointments'],
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
      }),
    BadRequestException,
  );
  await assert.rejects(
    () => service.assertAppointmentPermission('patient-1', 'intruder'),
    NotFoundException,
  );
  await assert.rejects(
    () => service.assertAppointmentPermission('missing-patient', 'intruder'),
    NotFoundException,
  );
});

test('guardian can invite a caregiver for an authorized dependent', async () => {
  const { service } = fixture();
  const invitation = await service.invite('guardian-1', {
    patientId: 'minor-1',
    caregiverId: 'caregiver-1',
    permissions: ['appointments', 'care_coordination'],
  });
  assert.equal(invitation.patientId, 'minor-1');
  assert.equal(invitation.status, 'pending');
  await service.accept('caregiver-1', invitation.id);
  await service.assertAppointmentPermission('minor-1', 'caregiver-1');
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
  }), NotFoundException);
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


test('care coordination tasks require a live care_coordination grant and support status changes', async () => {
  const { service, auditEvents } = fixture();
  const created = await service.createTask('patient-1', {
    title: 'Arrange transport',
    description: 'Confirm pickup time with the family member.',
    dueAt: '2026-12-10T09:00:00.000Z',
  });
  assert.equal(created.title, 'Arrange transport');
  assert.equal(created.status, 'open');

  await assert.rejects(() => service.listTasks('caregiver-1', 'patient-1'), NotFoundException);
  const invitation = await service.invite('patient-1', {
    caregiverId: 'caregiver-1',
    permissions: ['appointments'],
  });
  await service.accept('caregiver-1', invitation.id);
  await assert.rejects(() => service.listTasks('caregiver-1', 'patient-1'), NotFoundException);

  const coordinationInvitation = await service.invite('patient-1', {
    caregiverId: 'caregiver-1',
    permissions: ['care_coordination'],
  }).catch(() => null);
  // An active grant must be explicitly revoked before the patient issues a new invitation.
  assert.equal(coordinationInvitation, null);
  await service.revoke('patient-1', invitation.id);
  const nextInvitation = await service.invite('patient-1', {
    caregiverId: 'caregiver-1',
    permissions: ['care_coordination'],
  });
  await service.accept('caregiver-1', nextInvitation.id);

  const caregiverTasks = await service.listTasks('caregiver-1', 'patient-1');
  assert.equal(caregiverTasks.length, 1);
  const completed = await service.updateTaskStatus('caregiver-1', created.id, 'completed');
  assert.equal(completed.status, 'completed');
  assert.ok(completed.completedAt instanceof Date);
  await assert.rejects(() => service.updateTaskStatus('caregiver-1', created.id, 'diagnosed'), BadRequestException);
  assert.equal(auditEvents.filter((event) => event.entityType === 'care_circle_task').length, 2);
});

test('registered guardian can coordinate tasks for a minor but unrelated members cannot', async () => {
  const { service } = fixture();
  const task = await service.createTask('guardian-1', {
    patientId: 'minor-1',
    title: 'Arrange school pickup',
  });
  assert.equal(task.patientId, 'minor-1');
  const guardianTasks = await service.listTasks('guardian-1', 'minor-1');
  assert.equal(guardianTasks.length, 1);
  await assert.rejects(() => service.listTasks('caregiver-1', 'minor-1'), NotFoundException);
  await assert.rejects(() => service.createTask('caregiver-1', {
    patientId: 'minor-1',
    title: 'Unapproved task',
  }), NotFoundException);
});

test('strangers cannot distinguish missing grants or tasks from unauthorized ones', async () => {
  const { service } = fixture();
  const invitation = await service.invite('patient-1', {
    caregiverId: 'caregiver-1',
    permissions: ['care_coordination'],
  });
  await service.accept('caregiver-1', invitation.id);
  const task = await service.createTask('patient-1', { title: 'Private care task' });

  await assert.rejects(() => service.revoke('intruder', invitation.id), NotFoundException);
  await assert.rejects(() => service.revoke('intruder', 'missing-grant'), NotFoundException);
  await assert.rejects(() => service.updateTaskStatus('intruder', task.id, 'completed'), NotFoundException);
  await assert.rejects(() => service.updateTaskStatus('intruder', 'missing-task', 'completed'), NotFoundException);
});

test('care coordination tasks validate practical task fields and date values', async () => {
  const { service } = fixture();
  await assert.rejects(() => service.createTask('patient-1', {
    title: '   ',
  }), BadRequestException);
  await assert.rejects(() => service.createTask('patient-1', {
    title: 'x'.repeat(121),
  }), BadRequestException);
  await assert.rejects(() => service.createTask('patient-1', {
    title: 'Arrange transport',
    dueAt: 'not-a-date',
  }), BadRequestException);
});


test('appointment authorization includes a registered guardian and appointment-scoped caregivers', async () => {
  const { service } = fixture();
  await service.assertAppointmentPermission('minor-1', 'guardian-1');
  await assert.rejects(
    () => service.assertAppointmentPermission('patient-1', 'guardian-1'),
    NotFoundException,
  );

  const guardianOptions = await service.listAppointmentPatients('guardian-1');
  assert.deepEqual(
    guardianOptions.map((option) => option.id),
    ['guardian-1', 'minor-1'],
  );
  assert.equal(guardianOptions[1].relationship, 'dependent');

  const invitation = await service.invite('patient-1', {
    caregiverId: 'caregiver-1',
    permissions: ['appointments'],
  });
  await service.accept('caregiver-1', invitation.id);
  await service.assertAppointmentPermission('patient-1', 'caregiver-1');
  const caregiverOptions = await service.listAppointmentPatients('caregiver-1');
  assert.deepEqual(
    caregiverOptions.map((option) => option.id),
    ['caregiver-1', 'patient-1'],
  );
  assert.equal(caregiverOptions[1].relationship, 'caregiver');
  await assert.rejects(
    () => service.assertAppointmentPermission('minor-1', 'caregiver-1'),
    NotFoundException,
  );
});
