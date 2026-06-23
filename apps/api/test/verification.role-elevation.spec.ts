/**
 * CONFIRMED BLOCKER 2 + ISSUE 3/5 — verification approval elevates User.role
 * from DURABLE data, with downgrade protection and no silent failure.
 *
 * Proves, against a fake Prisma (user + professionalProfile):
 *   1. user -> elevated role is written to the User row; RolesGuard now passes.
 *   2. Downgrade protection: staff roles untouched, idempotent, no reduction.
 *   3. (ISSUE 5) Target role is derived from durable profile data, NOT the
 *      client subjectType: a pharmacist submitted as "professional" becomes
 *      pharmacist (never doctor); a doctor never becomes pharmacist; a lab
 *      subject never becomes hospital; a creator never becomes doctor.
 *   4. (ISSUE 3) An admin approval with NO submittedBy still elevates by
 *      resolving the owning user from the professional profile.
 *   5. (ISSUE 2) A persistence failure during elevation PROPAGATES (rejects) —
 *      it is not silently swallowed.
 *   6. End-to-end through VerificationService.approve().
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

interface ProfileSeed {
  id: string;
  userId: string;
  role?: string;
  primaryCategory?: string;
}

/** Fake Prisma backed by in-memory user + professionalProfile tables. */
function fakePrisma(
  users: Record<string, { role: string }>,
  profiles: ProfileSeed[] = [],
  opts: { failUpdate?: boolean } = {},
) {
  const userRows = new Map<string, { role: string }>(Object.entries(users));
  return {
    userTable: userRows,
    user: {
      findUnique: async ({ where }: any) => {
        const row = userRows.get(where.id);
        return row ? { role: row.role } : null;
      },
      update: async ({ where, data }: any) => {
        if (opts.failUpdate) {
          throw new Error('simulated database write failure');
        }
        const row = userRows.get(where.id);
        if (!row) throw new Error('User not found');
        row.role = data.role;
        return { role: row.role };
      },
    },
    professionalProfile: {
      findFirst: async ({ where }: any) => {
        const ors: any[] = where?.OR ?? [];
        const idIn: string[] = ors.flatMap((c) => c.id?.in ?? []);
        const userIn: string[] = ors.flatMap((c) => c.userId?.in ?? []);
        return (
          profiles.find((p) => idIn.includes(p.id) || userIn.includes(p.userId)) ?? null
        );
      },
    },
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

test('subjectTypeToElevatedRole back-compat mapping', () => {
  assert.equal(subjectTypeToElevatedRole('professional'), 'doctor');
  assert.equal(subjectTypeToElevatedRole('pharmacy'), 'pharmacist');
  assert.equal(subjectTypeToElevatedRole('lab'), 'laboratory');
  assert.equal(subjectTypeToElevatedRole('laboratory'), 'laboratory');
  assert.equal(subjectTypeToElevatedRole('hospital'), 'hospital');
  assert.equal(subjectTypeToElevatedRole('creator'), 'creator');
  assert.equal(subjectTypeToElevatedRole('storefront'), undefined);
});

test('user -> pharmacist: structural subject writes the role and unblocks RolesGuard', async () => {
  const prisma = fakePrisma({ 'user-1': { role: 'user' } });
  const elevation = new ProfessionalRoleElevationService(prisma as any);

  assert.equal(hasAnyRole('user', ['pharmacist']), false);
  const result = await elevation.elevateOnApproval({ userId: 'user-1', subjectType: 'pharmacy' });

  assert.equal(result.elevated, true);
  assert.equal(result.nextRole, 'pharmacist');
  assert.equal(prisma.userTable.get('user-1')?.role, 'pharmacist');
  assert.equal(hasAnyRole(prisma.userTable.get('user-1')?.role, ['pharmacist']), true);
});

test('ISSUE 5: a pharmacist submitted as "professional" becomes pharmacist, never doctor', async () => {
  const prisma = fakePrisma(
    { 'pharm-user': { role: 'user' } },
    [{ id: 'profile-pharm', userId: 'pharm-user', role: 'pharmacist', primaryCategory: 'wellness_practitioner' }],
  );
  const elevation = new ProfessionalRoleElevationService(prisma as any);

  const result = await elevation.elevateOnApproval({
    userId: 'pharm-user',
    subjectType: 'professional', // client says generic professional…
    subjectId: 'profile-pharm',
  });

  assert.equal(result.targetRole, 'pharmacist', 'durable profile role wins over client subjectType');
  assert.equal(prisma.userTable.get('pharm-user')?.role, 'pharmacist');
  assert.notEqual(prisma.userTable.get('pharm-user')?.role, 'doctor');
});

test('ISSUE 5: a doctor never becomes pharmacist; a lab never becomes hospital; a creator never becomes doctor', async () => {
  const docPrisma = fakePrisma(
    { doc: { role: 'user' } },
    [{ id: 'p-doc', userId: 'doc', role: 'doctor', primaryCategory: 'doctor_on_call' }],
  );
  const docElevation = new ProfessionalRoleElevationService(docPrisma as any);
  const doc = await docElevation.elevateOnApproval({ userId: 'doc', subjectType: 'professional', subjectId: 'p-doc' });
  assert.equal(doc.targetRole, 'doctor');
  assert.notEqual(docPrisma.userTable.get('doc')?.role, 'pharmacist');

  const labPrisma = fakePrisma({ lab: { role: 'user' } });
  const labElevation = new ProfessionalRoleElevationService(labPrisma as any);
  const lab = await labElevation.elevateOnApproval({ userId: 'lab', subjectType: 'lab' });
  assert.equal(lab.nextRole, 'laboratory');
  assert.notEqual(labPrisma.userTable.get('lab')?.role, 'hospital');

  const creatorPrisma = fakePrisma({ cr: { role: 'user' } });
  const creatorElevation = new ProfessionalRoleElevationService(creatorPrisma as any);
  const creator = await creatorElevation.elevateOnApproval({ userId: 'cr', subjectType: 'creator' });
  assert.equal(creator.nextRole, 'creator');
  assert.notEqual(creatorPrisma.userTable.get('cr')?.role, 'doctor');
});

test('ISSUE 3: admin approval with NO submittedBy resolves the user from the professional profile', async () => {
  const prisma = fakePrisma(
    { 'owner-user': { role: 'user' } },
    [{ id: 'professional:demo', userId: 'owner-user', role: 'doctor', primaryCategory: 'doctor_on_call' }],
  );
  const elevation = new ProfessionalRoleElevationService(prisma as any);

  // No userId — identity must be derived from durable ownership data.
  const result = await elevation.elevateOnApproval({
    subjectType: 'professional',
    subjectId: 'professional:demo',
  });

  assert.equal(result.elevated, true);
  assert.equal(result.userId, 'owner-user');
  assert.equal(prisma.userTable.get('owner-user')?.role, 'doctor');
});

test('downgrade protection: staff roles untouched, idempotent, no privilege reduction', async () => {
  const prisma = fakePrisma({
    admin: { role: 'admin' },
    mod: { role: 'moderator' },
    doc: { role: 'doctor' },
  });
  const elevation = new ProfessionalRoleElevationService(prisma as any);

  const adminResult = await elevation.elevateOnApproval({ userId: 'admin', subjectType: 'creator' });
  assert.equal(adminResult.elevated, false);
  assert.equal(adminResult.reason, 'downgrade_protected');
  assert.equal(prisma.userTable.get('admin')?.role, 'admin');

  const modResult = await elevation.elevateOnApproval({ userId: 'mod', subjectType: 'pharmacy' });
  assert.equal(modResult.elevated, false);
  assert.equal(prisma.userTable.get('mod')?.role, 'moderator');

  const idempotent = await elevation.elevateOnApproval({ userId: 'doc', subjectType: 'pharmacy' });
  // doctor (rank 2) approving a same-rank pharmacist credential is not swapped.
  assert.equal(idempotent.elevated, false);
  assert.equal(prisma.userTable.get('doc')?.role, 'doctor');
});

test('storefront approval does not change any role', async () => {
  const prisma = fakePrisma({ owner: { role: 'user' } });
  const elevation = new ProfessionalRoleElevationService(prisma as any);
  const result = await elevation.elevateOnApproval({ userId: 'owner', subjectType: 'storefront' });
  assert.equal(result.elevated, false);
  assert.equal(result.reason, 'subject_not_role_bearing');
  assert.equal(prisma.userTable.get('owner')?.role, 'user');
});

test('ISSUE 2: a persistence failure during elevation propagates (no silent swallow)', async () => {
  const prisma = fakePrisma({ 'user-1': { role: 'user' } }, [], { failUpdate: true });
  const elevation = new ProfessionalRoleElevationService(prisma as any);
  await assert.rejects(
    () => elevation.elevateOnApproval({ userId: 'user-1', subjectType: 'pharmacy' }),
    /simulated database write failure/,
  );
});

test('end-to-end: VerificationService.approve elevates the submitting user in the database', async () => {
  const prisma = fakePrisma({ 'creator-applicant': { role: 'user' } });
  const elevation = new ProfessionalRoleElevationService(prisma as any);
  const verification = new VerificationService(undefined, undefined, elevation);

  const submitted = verification.submitVerification({
    subjectType: 'creator',
    submittedBy: 'creator-applicant',
  });
  const inReview = verification.beginReview(submitted.id);
  // Elevation happens INLINE, in the same call — the role is written before
  // approve() resolves (no background elevation, no flush needed).
  const approved = await verification.approve(inReview.id);
  assert.equal(approved.status, 'approved');

  assert.equal(prisma.userTable.get('creator-applicant')?.role, 'creator');
  assert.equal(hasAnyRole(prisma.userTable.get('creator-applicant')?.role, ['creator']), true);
});

test('ISSUE: approval fails closed when the role write fails — no phantom approval', async () => {
  const prisma = fakePrisma({ 'pro-user': { role: 'user' } }, [], { failUpdate: true });
  const elevation = new ProfessionalRoleElevationService(prisma as any);
  const verification = new VerificationService(undefined, undefined, elevation);

  const submitted = verification.submitVerification({
    subjectType: 'pharmacy',
    submittedBy: 'pro-user',
  });
  const inReview = verification.beginReview(submitted.id);

  await assert.rejects(
    () => verification.approve(inReview.id),
    /simulated database write failure/,
  );

  // The verification must NOT be left approved, and the role must be unchanged.
  assert.notEqual(verification.getVerification(inReview.id)?.status, 'approved');
  assert.equal(prisma.userTable.get('pro-user')?.role, 'user');
});
