import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const nestCommonStub = {
  Injectable: () => () => undefined,
  BadRequestException: class BadRequestException extends Error {},
  NotFoundException: class NotFoundException extends Error {},
  ServiceUnavailableException: class ServiceUnavailableException extends Error {},
  UnauthorizedException: class UnauthorizedException extends Error {},
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') return nestCommonStub;
  if (request.endsWith('/common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { HealthVaultService } = require('../src/modules/health-vault/health-vault.service') as typeof import(
  '../src/modules/health-vault/health-vault.service'
);
const { HealthVaultEncryptionService } = require('../src/modules/health-vault/health-vault-encryption.service') as typeof import(
  '../src/modules/health-vault/health-vault-encryption.service'
);
moduleWithLoad._load = originalLoad;

function createPrismaStub() {
  const entries = new Map<string, any>();
  const auditEvents: any[] = [];

  const client = {
    healthVaultEntry: {
      async findMany(args: any) {
        return Array.from(entries.values())
          .filter((row) =>
            row.ownerId === args.where.ownerId &&
            row.entryType === args.where.entryType &&
            row.deletedAt === null &&
            (!row.expiresAt || row.expiresAt > new Date()),
          )
          .sort((left, right) => Number(right.createdAt) - Number(left.createdAt));
      },
      async findFirst(args: any) {
        return Array.from(entries.values()).find((row) =>
          row.ownerId === args.where.ownerId &&
          row.entryType === args.where.entryType &&
          row.sourceId === args.where.sourceId &&
          row.deletedAt === null,
        ) || null;
      },
      async create(args: any) {
        if (entries.has(args.data.id)) throw new Error('duplicate id');
        const row = {
          ...args.data,
          createdAt: new Date(),
          updatedAt: new Date(),
          deletedAt: null,
          expiresAt: null,
        };
        entries.set(row.id, row);
        return row;
      },
      async updateMany(args: any) {
        const row = entries.get(args.where.id);
        if (
          !row ||
          row.ownerId !== args.where.ownerId ||
          row.entryType !== args.where.entryType ||
          (args.where.deletedAt === null && row.deletedAt !== null)
        ) {
          return { count: 0 };
        }
        Object.assign(row, args.data);
        return { count: 1 };
      },
    },
    auditLog: {
      async create(args: any) {
        auditEvents.push(args.data);
        return args.data;
      },
    },
  };

  return {
    entries,
    auditEvents,
    ...client,
    async $transaction(callback: (tx: any) => Promise<unknown>) {
      return callback(client);
    },
  };
}

function configuredEncryption() {
  process.env.LIFENEST_HEALTH_VAULT_ACTIVE_KEY_ID = 'v1';
  process.env.LIFENEST_HEALTH_VAULT_KEY_V1 = Buffer.alloc(32, 7).toString('base64');
  return new HealthVaultEncryptionService();
}

test('Health Vault AES-GCM encryption round-trips and detects tampering', () => {
  const encryption = configuredEncryption();
  const value = { title: 'private report label', nested: { value: 42 } };
  const encrypted = encryption.encrypt(value);

  process.env.LIFENEST_HEALTH_VAULT_KEY_V2 = Buffer.alloc(32, 9).toString('base64');
  process.env.LIFENEST_HEALTH_VAULT_ACTIVE_KEY_ID = 'v2';
  const rotatedEncryption = new HealthVaultEncryptionService();
  const rotated = rotatedEncryption.encrypt({ rotated: true });
  assert.equal(rotated.dataKeyId, 'v2');
  assert.deepEqual(
    rotatedEncryption.decrypt(encrypted.encryptedData, encrypted.dataKeyId, encrypted.version),
    value,
  );
  assert.deepEqual(
    rotatedEncryption.decrypt(rotated.encryptedData, rotated.dataKeyId, rotated.version),
    { rotated: true },
  );

  assert.equal(encrypted.dataKeyId, 'v1');
  assert.equal(encrypted.version, 1);
  assert.notEqual(encrypted.encryptedData.toString('utf8'), JSON.stringify(value));
  assert.deepEqual(
    encryption.decrypt(encrypted.encryptedData, encrypted.dataKeyId, encrypted.version),
    value,
  );

  const tampered = Buffer.from(encrypted.encryptedData);
  tampered[tampered.length - 1] ^= 0xff;
  assert.throws(() => encryption.decrypt(tampered, encrypted.dataKeyId, 1));
});

test('Health Vault entries persist encrypted, hydrate across service instances, and remain owner-scoped', async () => {
  const encryption = configuredEncryption();
  const prisma = createPrismaStub();
  const first = new HealthVaultService(prisma as any, encryption);

  const saved = await first.saveReel('owner-a', {
    reelId: 'reel-123',
    title: 'Private education bookmark',
  });
  assert.equal(prisma.entries.size, 1);

  const row = Array.from(prisma.entries.values())[0];
  assert.ok(Buffer.isBuffer(row.encryptedData));
  assert.equal(row.encryptedData.includes(Buffer.from('Private education bookmark')), false);
  assert.equal(row.dataKeyId, 'v1');

  const restarted = new HealthVaultService(prisma as any, encryption);
  const ownerA = await restarted.listSavedReels('owner-a');
  const ownerB = await restarted.listSavedReels('owner-b');

  assert.equal(ownerA.items.length, 1);
  assert.equal(ownerA.items[0].id, saved.id);
  assert.equal(ownerA.items[0].title, 'Private education bookmark');
  assert.equal(ownerB.items.length, 0);
  assert.ok(prisma.auditEvents.some((event) => event.action === 'health_vault.entries_read'));
  assert.ok(prisma.auditEvents.every((event) => !JSON.stringify(event.metadata).includes('Private education bookmark')));

  await restarted.removeSavedReel('owner-a', saved.id);
  assert.equal((await restarted.listSavedReels('owner-a')).items.length, 0);
  assert.ok(prisma.auditEvents.some((event) => event.action === 'health_vault.entry_deleted'));
});

test('Health Vault deletion is owner-scoped and supports every persisted entry type', async () => {
  const encryption = configuredEncryption();
  const prisma = createPrismaStub();
  const vault = new HealthVaultService(prisma as any, encryption);

  const reel = await vault.saveReel('owner-a', { reelId: 'reel-delete' });
  const explanation = await vault.saveAiExplanation('owner-a', {});
  const report = await vault.addReportMetadata('owner-a', { displayName: 'Blood test metadata' });
  const milestone = await vault.addMilestone('owner-a', { title: 'Annual review' });

  await assert.rejects(
    () => vault.removeSavedAiExplanation('owner-b', explanation.id),
    /Health Vault entry was not found/i,
  );
  assert.equal(prisma.entries.get(explanation.id).deletedAt, null);

  await vault.removeSavedReel('owner-a', reel.id);
  await vault.removeSavedAiExplanation('owner-a', explanation.id);
  await vault.removeReportMetadata('owner-a', report.id);
  await vault.removeMilestone('owner-a', milestone.id);

  assert.ok([reel.id, explanation.id, report.id, milestone.id].every(
    (id) => prisma.entries.get(id).deletedAt instanceof Date,
  ));
  const deletionEvents = prisma.auditEvents.filter(
    (event) => event.action === 'health_vault.entry_deleted',
  );
  assert.equal(deletionEvents.length, 4);
  assert.ok(deletionEvents.every((event) => event.actorId === 'owner-a'));
});

test('Health Vault fails closed when its server-side encryption key is missing', async () => {
  const encryption = configuredEncryption();
  const prisma = createPrismaStub();
  delete process.env.LIFENEST_HEALTH_VAULT_KEY_V1;
  const vault = new HealthVaultService(prisma as any, encryption);

  assert.equal(vault.getPolicy().policy.persistence, 'disabled_missing_key');
  await assert.rejects(
    () => vault.listSavedReels('owner-a'),
    /server-side encryption key is not configured/i,
  );
  assert.equal(prisma.entries.size, 0);
});

test('Health Vault requires a signed-in owner and rejects clinical report payloads', async () => {
  const encryption = configuredEncryption();
  const prisma = createPrismaStub();
  const vault = new HealthVaultService(prisma as any, encryption);

  await assert.rejects(() => vault.getSnapshot(''), /signed-in user/i);
  await assert.rejects(() => vault.listSavedReels('   '), /signed-in user/i);

  await assert.rejects(
    () => vault.addReportMetadata('owner-a', {
      displayName: 'Lab label',
      values: { glucose: 120 },
    } as any),
    /metadata only/i,
  );
  await assert.rejects(
    () => vault.addReportMetadata('owner-a', {
      displayName: 'Lab label',
      diagnosis: 'diabetes',
    } as any),
    /metadata only/i,
  );
  await assert.rejects(
    () => vault.saveAiExplanation('owner-a', {
      explanationSummary: 'You have malaria and should take this dosage now',
    } as any),
    /non-diagnostic/i,
  );
  assert.equal(prisma.entries.size, 0);
});

test('Health Vault snapshot and deletes stay owner-scoped across accounts', async () => {
  const encryption = configuredEncryption();
  const prisma = createPrismaStub();
  const vault = new HealthVaultService(prisma as any, encryption);

  const saved = await vault.saveReel('owner-a', {
    reelId: 'reel-owner',
    title: 'Private bookmark',
  });
  const ownerSnapshot = await vault.getSnapshot('owner-a');
  const strangerSnapshot = await vault.getSnapshot('owner-b');
  assert.equal(ownerSnapshot.savedReels.length, 1);
  assert.equal(strangerSnapshot.savedReels.length, 0);

  await assert.rejects(
    () => vault.removeSavedReel('owner-b', saved.id),
    /not found/i,
  );
  await vault.removeSavedReel('owner-a', saved.id);
  assert.equal((await vault.listSavedReels('owner-a')).items.length, 0);
});
