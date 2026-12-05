import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import { StorefrontService } from '../src/modules/storefronts/storefront.service';
import { HealthVaultEncryptionService } from '../src/modules/health-vault/health-vault-encryption.service';
import { HealthVaultService } from '../src/modules/health-vault/health-vault.service';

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

function testKey() {
  return Buffer.alloc(32, 7).toString('base64');
}

test('PostgreSQL integration: storefront, pharmacy checkout/dispensing and encrypted Health Vault', {
  skip: !enabled,
  timeout: 120_000,
}, async () => {
  assertDisposableDatabase();
  const prisma = new PrismaClient();
  const suffix = randomUUID();
  const ownerId = randomUUID();
  const buyerId = randomUUID();
  const otherPatientId = randomUUID();
  const clinicianId = randomUUID();
  const pharmacistId = randomUUID();
  const storefrontId = `it-store-${suffix}`;
  const productIds: string[] = [];
  const orderIds: string[] = [];
  const prescriptionIds: string[] = [];
  const consultationIds: string[] = [];
  const userIds = [ownerId, buyerId, otherPatientId, clinicianId, pharmacistId];

  const createUser = async (id: string, role: 'user' | 'pharmacist' | 'doctor' = 'user') =>
    prisma.user.create({
      data: {
        id,
        email: `${id}@integration.invalid`,
        fullName: `Integration ${role}`,
        passwordHash: 'integration-test-only',
        role,
      },
    });

  const service = new StorefrontService(prisma as any);

  try {
    await prisma.$connect();
    await Promise.all([
      createUser(ownerId),
      createUser(buyerId),
      createUser(otherPatientId),
      createUser(clinicianId, 'doctor'),
      createUser(pharmacistId, 'pharmacist'),
    ]);

    await service.onModuleInit();
    const createdStore = await service.createStorefront({
      ownerId,
      name: `Integration Pharmacy ${suffix}`,
      type: 'pharmacy',
      district: 'vively',
    });
    assert.equal(createdStore.id, storefrontId, 'store id is assigned below by the durable test fixture');
  } catch (error) {
    // The fixture below uses the service-generated storefront ID; this branch is retained only
    // to ensure setup failures still reach the cleanup path.
    throw error;
  }

  try {
    const store = service.listStorefronts().find((item) => item.ownerId === ownerId);
    assert.ok(store, 'storefront must be persisted');
    const actualStorefrontId = store.id;

    await prisma.pharmacyLegitimacyRecord.create({
      data: {
        id: `it-pharmacy-verification-${suffix}`,
        pharmacyId: actualStorefrontId,
        submittedById: ownerId,
        status: 'approved',
        verificationStatus: 'approved',
        nafdacRequired: true,
        premisesLicense: 'TEST-PREMISES-LICENSE',
        superintendentPharmacistLicense: 'TEST-SUPERINTENDENT-LICENSE',
        nafdacRegistrationNumbers: ['NAFDAC-TEST-001'],
        jurisdiction: 'NG',
        fulfillmentStatus: 'review_verified',
        discoveryEligible: true,
        approvedAt: new Date(),
      },
    });

    const ordinaryProduct = await service.addProduct({
      storefrontId: actualStorefrontId,
      name: 'Integration OTC medicine',
      price: 1200,
      stock: 20,
      nafdacRegistrationNumber: 'NAFDAC-TEST-001',
    });
    productIds.push(ordinaryProduct.id);
    await service.updateProductApproval(actualStorefrontId, ordinaryProduct.id, {
      status: 'approved',
      reviewerId: clinicianId,
    });

    await service.addCartItem({
      storefrontId: actualStorefrontId,
      customerId: buyerId,
      productId: ordinaryProduct.id,
      quantity: 2,
    });
    const restartedStorefrontService = new StorefrontService(prisma as any);
    await restartedStorefrontService.onModuleInit();
    const restoredCart = await restartedStorefrontService.getCart(actualStorefrontId, buyerId);
    assert.equal(restoredCart.items.length, 1, 'cart must survive service restart');
    assert.equal(restoredCart.items[0].quantity, 2);

    const badNafdacProduct = await service.addProduct({
      storefrontId: actualStorefrontId,
      name: 'Uncovered NAFDAC product',
      price: 800,
      stock: 5,
      nafdacRegistrationNumber: 'NAFDAC-NOT-COVERED',
    });
    productIds.push(badNafdacProduct.id);
    await service.updateProductApproval(actualStorefrontId, badNafdacProduct.id, { status: 'approved' });
    await assert.rejects(
      () => service.createOrder({
        storefrontId: actualStorefrontId,
        customerId: buyerId,
        items: [{ productId: badNafdacProduct.id, quantity: 1 }],
      }),
      /NAFDAC registration is not covered/i,
    );
    const unchangedNafdacStock = await prisma.product.findUnique({ where: { id: badNafdacProduct.id } });
    assert.equal(unchangedNafdacStock?.reservedStock, 0, 'failed NAFDAC validation must roll back stock reservation');

    const prescriptionProduct = await service.addProduct({
      storefrontId: actualStorefrontId,
      name: 'Integration prescription medicine',
      price: 2500,
      stock: 20,
      nafdacRegistrationNumber: 'NAFDAC-TEST-001',
      requiresPrescription: true,
    });
    productIds.push(prescriptionProduct.id);
    await service.updateProductApproval(actualStorefrontId, prescriptionProduct.id, { status: 'approved' });

    const createPrescription = async (patientId: string) => {
      const consultationId = randomUUID();
      consultationIds.push(consultationId);
      await prisma.consultation.create({
        data: {
          id: consultationId,
          patientId,
          professionalId: clinicianId,
          scheduledAt: new Date(Date.now() + 60_000),
          status: 'confirmed',
        },
      });
      const prescriptionId = randomUUID();
      prescriptionIds.push(prescriptionId);
      await prisma.prescription.create({
        data: {
          id: prescriptionId,
          consultationId,
          professionalId: clinicianId,
          patientId,
          instructions: 'Integration test fixture only',
          status: 'issued',
          pharmacyId: actualStorefrontId,
          issuedAt: new Date(Date.now() - 60_000),
          medicationDetails: {
            items: [{ medicineName: 'Integration prescription medicine', quantity: 3 }],
          },
        },
      });
      return prescriptionId;
    };

    const wrongPatientPrescription = await createPrescription(otherPatientId);
    await assert.rejects(
      () => service.createOrder({
        storefrontId: actualStorefrontId,
        customerId: buyerId,
        prescriptionId: wrongPatientPrescription,
        items: [{ productId: prescriptionProduct.id, quantity: 1 }],
      }),
      /prescription is invalid/i,
    );

    const cancellablePrescription = await createPrescription(buyerId);
    const cancellableOrder = await service.createOrder({
      storefrontId: actualStorefrontId,
      customerId: buyerId,
      prescriptionId: cancellablePrescription,
      items: [{ productId: prescriptionProduct.id, quantity: 1 }],
    });
    orderIds.push(cancellableOrder.id);
    await assert.rejects(
      () => service.createOrder({
        storefrontId: actualStorefrontId,
        customerId: buyerId,
        prescriptionId: cancellablePrescription,
        items: [{ productId: prescriptionProduct.id, quantity: 1 }],
      }),
      /already reserved or dispensed/i,
    );
    await service.updateOrderStatus(cancellableOrder.id, 'cancelled', buyerId, 'user');
    const cancelledReservation = await prisma.prescriptionDispenseReservation.findUnique({
      where: { orderId: cancellableOrder.id },
    });
    assert.equal(cancelledReservation?.status, 'cancelled');
    const stockAfterCancel = await prisma.product.findUnique({ where: { id: prescriptionProduct.id } });
    assert.equal(stockAfterCancel?.reservedStock, 0, 'cancellation must release reserved stock');

    const dispensingPrescription = await createPrescription(buyerId);
    const dispensingOrder = await service.createOrder({
      storefrontId: actualStorefrontId,
      customerId: buyerId,
      prescriptionId: dispensingPrescription,
      items: [{ productId: prescriptionProduct.id, quantity: 1 }],
    });
    orderIds.push(dispensingOrder.id);

    await assert.rejects(
      () => service.updateOrderStatus(dispensingOrder.id, 'paid', buyerId, 'user')
        .then(() => service.updateOrderStatus(dispensingOrder.id, 'processing', buyerId, 'user'))
        .then(() => service.updateOrderStatus(dispensingOrder.id, 'fulfilled', buyerId, 'user')),
      /Only an authenticated pharmacist or administrator/i,
    );
    const stillReserved = await prisma.prescriptionDispenseReservation.findUnique({
      where: { orderId: dispensingOrder.id },
    });
    assert.equal(stillReserved?.status, 'reserved', 'unauthorized dispensing must roll back');

    await service.updateOrderStatus(dispensingOrder.id, 'paid', buyerId, 'user');
    await service.updateOrderStatus(dispensingOrder.id, 'processing', buyerId, 'user');
    await service.updateOrderStatus(dispensingOrder.id, 'fulfilled', pharmacistId, 'pharmacist');
    const dispensedReservation = await prisma.prescriptionDispenseReservation.findUnique({
      where: { orderId: dispensingOrder.id },
    });
    assert.equal(dispensedReservation?.status, 'dispensed');
    assert.equal(dispensedReservation?.pharmacistId, pharmacistId);
    const dispensedPrescription = await prisma.prescription.findUnique({ where: { id: dispensingPrescription } });
    assert.equal(dispensedPrescription?.status, 'dispensed');
    const dispenseAudit = await prisma.auditLog.findFirst({
      where: { action: 'pharmacy.prescription.dispensed', entityId: dispensingPrescription },
    });
    assert.ok(dispenseAudit, 'dispensing must create an audit event');

    const lowStockProduct = await service.addProduct({
      storefrontId: actualStorefrontId,
      name: 'Integration concurrency product',
      price: 500,
      stock: 1,
      nafdacRegistrationNumber: 'NAFDAC-TEST-001',
    });
    productIds.push(lowStockProduct.id);
    await service.updateProductApproval(actualStorefrontId, lowStockProduct.id, { status: 'approved' });
    const concurrentService = new StorefrontService(prisma as any);
    await concurrentService.onModuleInit();
    const attempts = await Promise.allSettled([
      service.createOrder({
        storefrontId: actualStorefrontId,
        customerId: buyerId,
        items: [{ productId: lowStockProduct.id, quantity: 1 }],
      }),
      concurrentService.createOrder({
        storefrontId: actualStorefrontId,
        customerId: otherPatientId,
        items: [{ productId: lowStockProduct.id, quantity: 1 }],
      }),
    ]);
    assert.equal(attempts.filter((attempt) => attempt.status === 'fulfilled').length, 1);
    assert.equal(attempts.filter((attempt) => attempt.status === 'rejected').length, 1);
    const concurrencyStock = await prisma.product.findUnique({ where: { id: lowStockProduct.id } });
    assert.equal(concurrencyStock?.reservedStock, 1, 'concurrent checkout must never oversell stock');

    process.env.LIFENEST_HEALTH_VAULT_KEY_V1 = testKey();
    process.env.LIFENEST_HEALTH_VAULT_ACTIVE_KEY_ID = 'v1';
    const encryption = new HealthVaultEncryptionService();
    const vault = new HealthVaultService(prisma as any, encryption);
    const savedReel = await vault.saveReel(ownerId, {
      reelId: `integration-reel-${suffix}`,
      title: 'Encrypted integration title',
    });
    const encryptedEntry = await prisma.healthVaultEntry.findFirst({
      where: { id: savedReel.id, ownerId },
    });
    assert.ok(encryptedEntry);
    assert.equal(encryptedEntry?.encryptedData.includes(Buffer.from('Encrypted integration title')), false);
    const decoded = encryption.decrypt<any>(
      encryptedEntry!.encryptedData,
      encryptedEntry!.dataKeyId,
      encryptedEntry!.version,
    );
    assert.equal(decoded.title, 'Encrypted integration title');

    const restartedVault = new HealthVaultService(prisma as any, new HealthVaultEncryptionService());
    const snapshot = await restartedVault.getSnapshot(ownerId);
    assert.equal(snapshot.counts.savedReels, 1, 'encrypted Health Vault entry must survive service restart');
    await restartedVault.removeSavedReel(ownerId, savedReel.id);
    const deletedEntry = await prisma.healthVaultEntry.findUnique({ where: { id: savedReel.id } });
    assert.ok(deletedEntry?.deletedAt, 'Health Vault deletion must persist');
    const vaultAudit = await prisma.auditLog.findFirst({
      where: { action: 'health_vault.entry_deleted', entityId: savedReel.id, actorId: ownerId },
    });
    assert.ok(vaultAudit, 'Health Vault deletion must be audited');
  } finally {
    const store = await prisma.storefront.findFirst({ where: { ownerId } });
    if (store) {
      await prisma.storefrontCart.deleteMany({ where: { storefrontId: store.id } });
      await prisma.prescriptionDispenseReservation.deleteMany({ where: { pharmacyId: store.id } });
      await prisma.order.deleteMany({ where: { storefrontId: store.id } });
      await prisma.product.deleteMany({ where: { storefrontId: store.id } });
      await prisma.pharmacyLegitimacyRecord.deleteMany({ where: { pharmacyId: store.id } });
      await prisma.storefront.delete({ where: { id: store.id } });
    }
    if (prescriptionIds.length) {
      await prisma.prescription.deleteMany({ where: { id: { in: prescriptionIds } } });
    }
    if (consultationIds.length) {
      await prisma.consultation.deleteMany({ where: { id: { in: consultationIds } } });
    }
    await prisma.healthVaultEntry.deleteMany({ where: { ownerId } });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  }
});
