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
const { hashAuthSecret } = require('../src/common/security/secret-hashing') as typeof import('../src/common/security/secret-hashing');

function fakePrisma(
  users: Array<{ id: string; email: string; role: string; passwordHash?: string }>,
) {
  const updates: Array<{ id: string; data: any }> = [];
  return {
    prisma: {
      user: {
        findUnique: async ({ where }: { where: { email: string } }) => {
          const user = users.find((u) => u.email === where.email);
          // Cloned so a caller mutating the returned object (as the real
          // service inspects user.role after its own update call) can never
          // leak into the fixture array and skew a later assertion.
          return user ? { ...user } : null;
        },
        update: async ({ where, data }: { where: { id: string }; data: any }) => {
          updates.push({ id: where.id, data: { ...data } });
          const user = users.find((u) => u.id === where.id);
          if (user) {
            Object.assign(user, data);
          }
          return user ? { ...user } : undefined;
        },
      },
    } as any,
    updates,
  };
}

test('does nothing when BOOTSTRAP_ADMIN_EMAIL is unset', async () => {
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
  delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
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

test('BOOTSTRAP_ADMIN_PASSWORD sets the password when it does not already match', async () => {
  process.env.BOOTSTRAP_ADMIN_EMAIL = 'owner@example.com';
  process.env.BOOTSTRAP_ADMIN_PASSWORD = 'NewPass1234!';
  const { prisma, updates } = fakePrisma([
    {
      id: 'user-1',
      email: 'owner@example.com',
      role: 'admin',
      passwordHash: await hashAuthSecret('SomeOldPassword!'),
    },
  ]);
  const service = new AdminBootstrapService(prisma);

  await service.run();

  const passwordUpdate = updates.find((u) => u.data.passwordHash);
  assert.ok(passwordUpdate, 'expected a passwordHash update');
  assert.equal(passwordUpdate!.id, 'user-1');
  assert.notEqual(passwordUpdate!.data.passwordHash, 'NewPass1234!');
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
  delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
});

test('BOOTSTRAP_ADMIN_PASSWORD is a no-op once the password already matches', async () => {
  process.env.BOOTSTRAP_ADMIN_EMAIL = 'owner@example.com';
  process.env.BOOTSTRAP_ADMIN_PASSWORD = 'NewPass1234!';
  const { prisma, updates } = fakePrisma([
    {
      id: 'user-1',
      email: 'owner@example.com',
      role: 'admin',
      passwordHash: await hashAuthSecret('NewPass1234!'),
    },
  ]);
  const service = new AdminBootstrapService(prisma);

  await service.run();

  assert.equal(updates.filter((u) => u.data.passwordHash).length, 0);
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
  delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
});

test('BOOTSTRAP_ADMIN_PASSWORD is ignored when unset', async () => {
  process.env.BOOTSTRAP_ADMIN_EMAIL = 'owner@example.com';
  delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const { prisma, updates } = fakePrisma([
    {
      id: 'user-1',
      email: 'owner@example.com',
      role: 'admin',
      passwordHash: await hashAuthSecret('WhateverItWasBefore!'),
    },
  ]);
  const service = new AdminBootstrapService(prisma);

  await service.run();

  assert.equal(updates.length, 0);
  delete process.env.BOOTSTRAP_ADMIN_EMAIL;
});
