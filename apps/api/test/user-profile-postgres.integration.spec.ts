import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { PrismaClient } from '@prisma/client';
import { UserService } from '../src/modules/users/user.service';

const enabled = process.env.LIFENEST_POSTGRES_INTEGRATION === '1';
const databaseUrl = process.env.DATABASE_URL || '';
const expectedDatabase = process.env.LIFENEST_TEST_DATABASE_NAME || '';

function assertDisposableDatabase() {
  assert.equal(enabled, true, 'Set LIFENEST_POSTGRES_INTEGRATION=1 to run this destructive integration suite.');
  assert.ok(expectedDatabase, 'LIFENEST_TEST_DATABASE_NAME must explicitly identify the disposable database.');
  const parsed = new URL(databaseUrl);
  const actualDatabase = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  assert.equal(actualDatabase, expectedDatabase, 'DATABASE_URL must point to the explicitly named test database.');
  assert.match(actualDatabase, /test|integration|ci/i, 'Refusing to run against a database not clearly named for tests.');
}

test('PostgreSQL integration: district choice persists and unpaid rental does not grant creator', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  const prisma = new PrismaClient();
  const userId = randomUUID();

  try {
    await prisma.$connect();
    await prisma.user.create({
      data: {
        id: userId,
        email: `${userId}@profile-integration.invalid`,
        fullName: 'Ada Member',
        passwordHash: 'integration-test-only',
        role: 'user',
      },
    });

    const users = new UserService(prisma as never);
    const loaded = await users.loadProfile(userId);
    assert.ok(loaded);
    assert.equal(loaded.displayName, 'Ada Member');
    assert.notEqual(loaded.displayName, 'LifeNest Member');
    assert.equal(loaded.followers, 0);
    assert.equal(loaded.activeSubscribers, 0);
    assert.equal(loaded.primaryDistrict, null);

    const chosen = users.selectDistrict(userId, 'medsphere', ['clinics']);
    await users.flushPersistence();
    assert.equal(chosen.primaryDistrict, 'medsphere');
    assert.equal(chosen.followers, 0);

    const reloaded = new UserService(prisma as never);
    const again = await reloaded.loadProfile(userId);
    assert.equal(again?.primaryDistrict, 'medsphere');
    assert.equal(again?.followers, 0);
    assert.equal(again?.activeSubscribers, 0);
    assert.deepEqual(again?.districtMemberships[0]?.interests, ['clinics']);
    assert.equal(again?.roles.includes('creator'), false);

    const renamed = reloaded.updateProfile(userId, {
      displayName: 'Ada Okafor',
      safetyConsentAccepted: true,
    });
    await reloaded.flushPersistence();
    assert.equal(renamed.displayName, 'Ada Okafor');

    const third = new UserService(prisma as never);
    const named = await third.loadProfile(userId);
    assert.equal(named?.displayName, 'Ada Okafor');
    assert.equal(named?.onboarding.safetyConsentAccepted, true);
    assert.equal(named?.primaryDistrict, 'medsphere');

    assert.throws(
      () => third.rentCreatorRoom(userId, { district: 'medsphere' }),
      /settled payment reference/,
    );
    const row = await prisma.user.findUnique({ where: { id: userId } });
    assert.equal(row?.role, 'user');
    const memberships = await prisma.districtMembership.count({ where: { userId } });
    assert.equal(memberships, 1);
  } finally {
    await prisma.districtMembership.deleteMany({ where: { userId } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { id: userId } }).catch(() => undefined);
    await prisma.$disconnect();
  }
});
