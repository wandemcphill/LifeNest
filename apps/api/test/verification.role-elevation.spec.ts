/**
 * CONFIRMED BLOCKER 2 — Professional verification now elevates User.role.
 *
 * Proves, against a fake Prisma `user` table:
 *   1. A user that registered as `user` is elevated to the verified subject's
 *      role (doctor / pharmacist / laboratory / hospital / creator) when the
 *      verification reaches `approved`, and the change is written to the User
 *      row in the database.
 *   2. Authorization now passes RolesGuard: `hasAnyRole(updatedRole, [...])` is
 *      true for the elevated role where it was false for `user`.
 *   3. Downgrade protection: staff roles (admin/moderator) are never overwritten,
 *      re-approval is idempotent, and a lower-privilege approval never reduces a
 *      higher-privilege account.
 *   4. End-to-end through VerificationService.approve(): submit -> review ->
 *      approve mutates the User row (the elevation is wired into the lifecycle).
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

const {
  ProfessionalRoleElevationService,
  subjectTypeToElevatedRole,
} = require('../src/modules/verification/role-elevation.service') as typeof import(
  '../src/modules/verification/role-elevation.service'
);
const { VerificationService } = require('../src/modules/verification/verification.service') as typeof import(
  '../src/modules/verification/verification.service'
);
const { hasAnyRole } = require('../src/common/auth/roles') as typeof import(
  '../src/common/auth/roles'
);

/** Minimal fake of the Prisma `user` delegate backed by an in-memory table. */
function fakeUserPrisma(seed: Record<string, { role: string }>) {
  const rows = new Map<string, { role: string }>(Object.entries(seed));
  return {
    table: rows,
    user: {
      findUnique: async ({ where }: any) => {
        const row = rows.get(where.id);
        return row ? { role: row.role } : null;
      },
      update: async ({ where, data }: any) => {
        const row = rows.get(where.id);
        if (!row) {
          throw new Error('User not found');
        }
        row.role = data.role;
        rows.set(where.id, row);
        return { role: row.role };
      },
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test('subject type maps to the correct elevated role', () => {
  assert.equal(subjectTypeToElevatedRole('professional'), 'doctor');
  assert.equal(subjectTypeToElevatedRole('pharmacy'), 'pharmacist');
  assert.equal(subjectTypeToElevatedRole('lab'), 'laboratory');
  assert.equal(subjectTypeToElevatedRole('laboratory'), 'laboratory');
  assert.equal(subjectTypeToElevatedRole('hospital'), 'hospital');
  assert.equal(subjectTypeToElevatedRole('creator'), 'creator');
  // A storefront is a commercial entity, not a personal role.
  assert.equal(subjectTypeToElevatedRole('storefront'), undefined);
});

test('user -> doctor: approval writes the elevated role to the User table and unblocks RolesGuard', async () => {
  const prisma = fakeUserPrisma({ 'user-1': { role: 'user' } });
  const elevation = new ProfessionalRoleElevationService(prisma as any);

  // Before: a plain user cannot pass a doctor-only route.
  assert.equal(hasAnyRole('user', ['doctor']), false);

  const result = await elevation.elevateOnApproval({
    userId: 'user-1',
    subjectType: 'pharmacy',
  });

  assert.equal(result.elevated, true);
  assert.equal(result.previousRole, 'user');
  assert.equal(result.nextRole, 'pharmacist');
  // Persisted in the (fake) database.
  assert.equal(prisma.table.get('user-1')?.role, 'pharmacist');
  // After: authorization now passes for the elevated role.
  assert.equal(hasAnyRole(prisma.table.get('user-1')?.role, ['pharmacist']), true);
});

test('downgrade protection: staff roles untouched, elevation idempotent, no privilege reduction', async () => {
  const prisma = fakeUserPrisma({
    admin: { role: 'admin' },
    mod: { role: 'moderator' },
    doc: { role: 'doctor' },
  });
  const elevation = new ProfessionalRoleElevationService(prisma as any);

  // Admin approved for some creator credential must NOT be downgraded.
  const adminResult = await elevation.elevateOnApproval({ userId: 'admin', subjectType: 'creator' });
  assert.equal(adminResult.elevated, false);
  assert.equal(adminResult.reason, 'downgrade_protected');
  assert.equal(prisma.table.get('admin')?.role, 'admin');

  // Moderator likewise preserved.
  const modResult = await elevation.elevateOnApproval({ userId: 'mod', subjectType: 'pharmacy' });
  assert.equal(modResult.elevated, false);
  assert.equal(prisma.table.get('mod')?.role, 'moderator');

  // Re-approving an already-doctor account is a no-op.
  const idempotent = await elevation.elevateOnApproval({ userId: 'doc', subjectType: 'professional' });
  assert.equal(idempotent.elevated, false);
  assert.equal(idempotent.reason, 'already_elevated');
  assert.equal(prisma.table.get('doc')?.role, 'doctor');

  // A doctor approved for a (lower-privilege) creator credential is not reduced.
  const noDowngrade = await elevation.elevateOnApproval({ userId: 'doc', subjectType: 'creator' });
  assert.equal(noDowngrade.elevated, false);
  assert.equal(prisma.table.get('doc')?.role, 'doctor');
});

test('storefront approval does not change any role', async () => {
  const prisma = fakeUserPrisma({ owner: { role: 'user' } });
  const elevation = new ProfessionalRoleElevationService(prisma as any);

  const result = await elevation.elevateOnApproval({ userId: 'owner', subjectType: 'storefront' });
  assert.equal(result.elevated, false);
  assert.equal(result.reason, 'subject_not_role_bearing');
  assert.equal(prisma.table.get('owner')?.role, 'user');
});

test('end-to-end: VerificationService.approve elevates the submitting user in the database', async () => {
  const prisma = fakeUserPrisma({ 'creator-applicant': { role: 'user' } });
  const elevation = new ProfessionalRoleElevationService(prisma as any);
  // audit + marketplace persistence omitted (optional); elevation wired in.
  const verification = new VerificationService(undefined, undefined, elevation);

  const submitted = verification.submitVerification({
    subjectType: 'creator',
    submittedBy: 'creator-applicant',
  });
  const inReview = verification.beginReview(submitted.id);
  const approved = verification.approve(inReview.id);
  assert.equal(approved.status, 'approved');

  // Elevation is best-effort/async (fire-and-forget); flush the microtask.
  await flush();

  assert.equal(
    prisma.table.get('creator-applicant')?.role,
    'creator',
    'approval must elevate User.role through the verification lifecycle',
  );
  assert.equal(hasAnyRole(prisma.table.get('creator-applicant')?.role, ['creator']), true);
});
