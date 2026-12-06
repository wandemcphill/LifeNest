import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import { DirectMessageRepository } from '../src/modules/messages/messages.repository';
import { DirectMessagesService } from '../src/modules/messages/messages.service';
import { StorefrontService } from '../src/modules/storefronts/storefront.service';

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

test('PostgreSQL integration: concurrent DM sequences stay unique and contiguous', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  const prisma = new PrismaClient();
  const suffix = randomUUID();
  const userA = randomUUID();
  const userB = randomUUID();
  const repository = new DirectMessageRepository(prisma as any);
  const messages = new DirectMessagesService(repository);

  try {
    await prisma.$connect();
    await Promise.all(
      [userA, userB].map((id) =>
        prisma.user.create({
          data: {
            id,
            email: `${id}@dm-integration.invalid`,
            fullName: 'DM integration',
            passwordHash: 'integration-test-only',
            role: 'user',
          },
        }),
      ),
    );

    const opened = await messages.openThread({ id: userA }, { recipientId: userB });
    const concurrent = 40;
    const results = await Promise.all(
      Array.from({ length: concurrent }, (_, index) =>
        messages.sendMessage({ id: index % 2 === 0 ? userA : userB }, opened.id, {
          body: `concurrent-${suffix}-${index}`,
        }),
      ),
    );

    const sequences = results.map((message) => Number(message.sequence)).sort((a, b) => a - b);
    assert.equal(sequences.length, concurrent);
    assert.equal(new Set(sequences).size, concurrent, 'sequences must be unique under concurrency');
    assert.deepEqual(
      sequences,
      Array.from({ length: concurrent }, (_, index) => index + 1),
      'sequences must be contiguous from 1',
    );

    const rows = await prisma.directMessage.findMany({
      where: { threadId: opened.id },
      orderBy: { sequence: 'asc' },
      select: { sequence: true },
    });
    assert.equal(rows.length, concurrent);
    assert.deepEqual(
      rows.map((row) => Number(row.sequence)),
      sequences,
    );

    const thread = await prisma.directMessageThread.findUnique({
      where: { id: opened.id },
      select: { nextSequence: true },
    });
    assert.equal(Number(thread?.nextSequence), concurrent + 1);
  } finally {
    await prisma.directMessage.deleteMany({
      where: {
        thread: {
          participants: { some: { userId: { in: [userA, userB] } } },
        },
      },
    });
    await prisma.directMessageParticipant.deleteMany({
      where: { userId: { in: [userA, userB] } },
    });
    await prisma.directMessageThread.deleteMany({
      where: { participants: { some: { userId: { in: [userA, userB] } } } },
    });
    await prisma.user.deleteMany({ where: { id: { in: [userA, userB] } } });
    await prisma.$disconnect();
  }
});

test('PostgreSQL integration: concurrent reservation cleanup releases stock once', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  const prisma = new PrismaClient();
  const suffix = randomUUID();
  const ownerId = randomUUID();
  const buyerId = randomUUID();
  const service = new StorefrontService(prisma as any);

  try {
    await prisma.$connect();
    await Promise.all(
      [ownerId, buyerId].map((id) =>
        prisma.user.create({
          data: {
            id,
            email: `${id}@cleanup-integration.invalid`,
            fullName: 'Cleanup integration',
            passwordHash: 'integration-test-only',
            role: 'user',
          },
        }),
      ),
    );

    process.env.STOREFRONT_RESERVATION_CLEANUP_DISABLED = 'true';
    await service.onModuleInit();
    await service.createStorefront({
      ownerId,
      name: `Cleanup Store ${suffix}`,
      type: 'general',
    });
    const store = service.listStorefronts().find((item) => item.ownerId === ownerId);
    assert.ok(store);

    const product = await service.addProduct({
      storefrontId: store.id,
      name: `Cleanup product ${suffix}`,
      price: 900,
      stock: 3,
    });
    await service.updateProductApproval(store.id, product.id, {
      status: 'approved',
      reviewerId: ownerId,
    });

    const order = await service.createOrder({
      storefrontId: store.id,
      customerId: buyerId,
      items: [{ productId: product.id, quantity: 1 }],
    });
    assert.equal(order.status, 'pending_payment');
    assert.equal(
      service.listInventory(store.id).find((item) => item.productId === product.id)?.reservedStock,
      1,
    );

    const stale = service.getOrder(order.id);
    (service as any).orders.set(
      stale.id,
      Object.freeze({
        ...stale,
        createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      }),
    );

    const [first, second] = await Promise.all([
      service.releaseExpiredPendingReservations(30 * 60 * 1000),
      service.releaseExpiredPendingReservations(30 * 60 * 1000),
    ]);
    assert.equal(first.length + second.length, 1, 'exactly one cleanup worker should cancel the order');
    assert.equal(service.getOrder(order.id).status, 'cancelled');
    assert.equal(service.getOrder(order.id).inventoryReservationStatus, 'released');

    const stock = await prisma.product.findUnique({ where: { id: product.id } });
    assert.equal(stock?.reservedStock, 0);
    assert.equal(stock?.stock, 3);
  } finally {
    delete process.env.STOREFRONT_RESERVATION_CLEANUP_DISABLED;
    const store = await prisma.storefront.findFirst({ where: { ownerId } });
    if (store) {
      await prisma.order.deleteMany({ where: { storefrontId: store.id } });
      await prisma.product.deleteMany({ where: { storefrontId: store.id } });
      await prisma.storefront.delete({ where: { id: store.id } });
    }
    await prisma.user.deleteMany({ where: { id: { in: [ownerId, buyerId] } } });
    await prisma.$disconnect();
  }
});
