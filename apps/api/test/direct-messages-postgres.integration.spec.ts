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
  // Separate Prisma clients (independent connections) against the same disposable database.
  const prismaA = new PrismaClient();
  const prismaB = new PrismaClient();
  const suffix = randomUUID();
  const ownerId = randomUUID();
  const buyerId = randomUUID();
  const seedService = new StorefrontService(prismaA as any);

  try {
    await Promise.all([prismaA.$connect(), prismaB.$connect()]);
    await Promise.all(
      [ownerId, buyerId].map((id) =>
        prismaA.user.create({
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
    await seedService.onModuleInit();
    await seedService.createStorefront({
      ownerId,
      name: `Cleanup Store ${suffix}`,
      type: 'general',
    });
    const store = seedService.listStorefronts().find((item) => item.ownerId === ownerId);
    assert.ok(store);

    const product = await seedService.addProduct({
      storefrontId: store.id,
      name: `Cleanup product ${suffix}`,
      price: 900,
      stock: 5,
    });
    await seedService.updateProductApproval(store.id, product.id, {
      status: 'approved',
      reviewerId: ownerId,
    });

    const order = await seedService.createOrder({
      storefrontId: store.id,
      customerId: buyerId,
      items: [{ productId: product.id, quantity: 1 }],
    });
    assert.equal(order.status, 'pending_payment');

    const freshOrder = await seedService.createOrder({
      storefrontId: store.id,
      customerId: buyerId,
      items: [{ productId: product.id, quantity: 1 }],
    });
    assert.equal(freshOrder.status, 'pending_payment');

    const paidOrder = await seedService.createOrder({
      storefrontId: store.id,
      customerId: buyerId,
      items: [{ productId: product.id, quantity: 1 }],
    });
    await seedService.markOrderPaidFromSettlement(paidOrder.id, {
      paymentReference: `LN-CLEANUP-PAID-${suffix}`,
      settled: true,
    });

    // Persist a genuinely stale createdAt in PostgreSQL (column + metadata snapshot),
    // because hydrate prefers metadata.createdAt when the order snapshot is stored there.
    const staleCreatedAt = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const staleCreatedAtIso = staleCreatedAt.toISOString();
    const persisted = await prismaA.order.findUnique({ where: { id: order.id } });
    const metadata =
      persisted?.metadata && typeof persisted.metadata === 'object' && !Array.isArray(persisted.metadata)
        ? { ...(persisted.metadata as Record<string, unknown>) }
        : {};
    await prismaA.order.update({
      where: { id: order.id },
      data: {
        createdAt: staleCreatedAt,
        metadata: {
          ...metadata,
          createdAt: staleCreatedAtIso,
          updatedAt: staleCreatedAtIso,
        },
      },
    });

    const serviceA = new StorefrontService(prismaA as any);
    const serviceB = new StorefrontService(prismaB as any);
    await serviceA.onModuleInit();
    await serviceB.onModuleInit();

    // Ensure both independent instances observe the DB-stale timestamp after hydrate.
    // Align updatedAt with the DB column so optimistic persistOrderStatus locks match.
    const dbOrder = await prismaA.order.findUnique({ where: { id: order.id } });
    assert.ok(dbOrder);
    const dbUpdatedAtIso = dbOrder.updatedAt.toISOString();
    for (const instance of [serviceA, serviceB]) {
      const loaded = instance.getOrder(order.id);
      assert.ok(loaded, 'both instances must hydrate the stale order');
      assert.equal(loaded.status, 'pending_payment');
      (instance as any).orders.set(
        loaded.id,
        Object.freeze({
          ...loaded,
          createdAt: staleCreatedAtIso,
          updatedAt: dbUpdatedAtIso,
        }),
      );
    }

    const [first, second] = await Promise.all([
      serviceA.releaseExpiredPendingReservations(30 * 60 * 1000),
      serviceB.releaseExpiredPendingReservations(30 * 60 * 1000),
    ]);
    assert.equal(first.length + second.length, 1, 'exactly one multi-instance cleanup should cancel');

    // Final assertions read through both connections to prove durable agreement.
    const cancelled = await prismaB.order.findUnique({ where: { id: order.id } });
    assert.equal(cancelled?.status, 'cancelled');
    const fresh = await prismaA.order.findUnique({ where: { id: freshOrder.id } });
    assert.equal(fresh?.status, 'pending_payment');
    const paid = await prismaB.order.findUnique({ where: { id: paidOrder.id } });
    assert.ok(paid?.status === 'paid' || paid?.status === 'completed');

    const stock = await prismaA.product.findUnique({ where: { id: product.id } });
    assert.equal(stock?.reservedStock, 2, 'fresh + paid holds remain reserved; stale released once');
    assert.equal(stock?.stock, 5);

    // Already-released / cancelled order is a no-op on retry across instances.
    const [retryA, retryB] = await Promise.all([
      serviceA.releaseExpiredPendingReservations(30 * 60 * 1000),
      serviceB.releaseExpiredPendingReservations(30 * 60 * 1000),
    ]);
    assert.equal(retryA.length + retryB.length, 0);
    const stockAfterRetry = await prismaB.product.findUnique({ where: { id: product.id } });
    assert.equal(stockAfterRetry?.reservedStock, 2);
    assert.equal(stockAfterRetry?.stock, 5);
  } finally {
    delete process.env.STOREFRONT_RESERVATION_CLEANUP_DISABLED;
    try {
      const store = await prismaA.storefront.findFirst({ where: { ownerId } });
      if (store) {
        await prismaA.order.deleteMany({ where: { storefrontId: store.id } });
        await prismaA.product.deleteMany({ where: { storefrontId: store.id } });
        await prismaA.storefront.delete({ where: { id: store.id } });
      }
      await prismaA.user.deleteMany({ where: { id: { in: [ownerId, buyerId] } } });
    } finally {
      await Promise.allSettled([prismaA.$disconnect(), prismaB.$disconnect()]);
    }
  }
});
