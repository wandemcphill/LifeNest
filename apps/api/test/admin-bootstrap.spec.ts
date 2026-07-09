import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStub = createNestCommonStub();

moduleWithLoad._load = function loadWithStubs(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }
  return originalLoad(request, parent, isMain);
};

const { AdminBootstrapService } = require('../src/modules/auth/admin-bootstrap.service') as typeof import('../src/modules/auth/admin-bootstrap.service');

function fakePrisma(users: Array<{ id: string; email: string; role: string }>) {
  const updates: Array<{ id: string; data: any }> = [];
  return {
    prisma: {
      user: {
        findUnique: async ({ where }: { where: { email: string } }) =>
          users.find((u) => u.email === where.email) ?? null,
        update: async ({ where, data }: { where: { id: string }; data: any }) => {
          updates.push({ id: where.id, data });
          const user = users.find((u) => u.id === where.id);
          if (user) {
            Object.assign(user, data);
          }
          return user;
        },
      },
    } as any,
    updates,
  };
}

test('does nothing when BOOTSTRAP_ADMIN_EMAIL is unset', async () => {
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
  const { prisma, updates } = fakePrisma([]);
  const service = new AdminBootstrapService(prisma);

  await service.run();

  assert.equal(updates.length, 0);
});

test('promotes the matching user to admin when the email exists', async () => {
  process.env.BOOTSTRAP_ADMIN_EMAIL = 'Owner@Example.com';
  const { prisma, updates } = fakePrisma([
    { id: 'user-1', email: 'owner@example.com', role: 'user' },
  ]);
  const service = new AdminBootstrapService(prisma);

  await service.run();

  assert.equal(updates.length, 1);
  assert.equal(updates[0].id, 'user-1');
  assert.equal(updates[0].data.role, 'admin');
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
});

test('is a no-op once the account is already admin', async () => {
  process.env.BOOTSTRAP_ADMIN_EMAIL = 'owner@example.com';
  const { prisma, updates } = fakePrisma([
    { id: 'user-1', email: 'owner@example.com', role: 'admin' },
  ]);
  const service = new AdminBootstrapService(prisma);

  await service.run();

  assert.equal(updates.length, 0);
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
});

test('does nothing (and does not throw) when no user with that email has registered yet', async () => {
  process.env.BOOTSTRAP_ADMIN_EMAIL = 'nobody@example.com';
  const { prisma, updates } = fakePrisma([]);
  const service = new AdminBootstrapService(prisma);

  await service.run();

  assert.equal(updates.length, 0);
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
});
