import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Inject: () => () => undefined,
  SetMetadata: () => () => undefined,
  Injectable: () => () => undefined,
  Optional: () => () => undefined,
  Global: () => () => undefined,
  Module: () => () => undefined,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }

  return originalLoad(request, parent, isMain);
};

const { OperationalOutboxService } = require('../src/modules/operational-outbox/operational-outbox.service') as typeof import(
  '../src/modules/operational-outbox/operational-outbox.service'
);
const { AuditService } = require('../src/modules/audit/audit.service') as typeof import(
  '../src/modules/audit/audit.service'
);

const originalConsoleLog = console.log;
console.log = () => undefined;

type Row = Record<string, any>;

class InMemoryDelegate {
  readonly rows: Row[] = [];

  async findUnique(input: { where: Record<string, unknown> }) {
    const row = this.findInternal(input.where);
    return row ? this.clone(row) : null;
  }

  async create(input: { data: Row }) {
    const row = this.row(input.data);
    this.rows.push(row);
    return this.clone(row);
  }

  async update(input: { where: Record<string, unknown>; data: Row }) {
    const row = this.findInternal(input.where);
    if (!row) {
      throw new Error('row not found');
    }
    Object.assign(row, this.applyData(input.data, row), { updatedAt: new Date() });
    return this.clone(row);
  }

  async upsert(input: { where: Record<string, unknown>; update: Row; create: Row }) {
    const row = this.findInternal(input.where);
    if (row) {
      Object.assign(row, this.applyData(input.update, row), { updatedAt: new Date() });
      return this.clone(row);
    }

    return this.create({ data: input.create });
  }

  async findMany(input: { where?: Row; take?: number } = {}) {
    const rows = this.rows.filter((row) => this.matchesWhere(row, input.where || {}));
    return rows.slice(0, input.take || rows.length).map((row) => this.clone(row));
  }

  async updateMany(input: { where?: Row; data: Row }) {
    const rows = this.rows.filter((row) => this.matchesWhere(row, input.where || {}));
    for (const row of rows) {
      Object.assign(row, this.applyData(input.data, row), { updatedAt: new Date() });
    }
    return { count: rows.length };
  }

  private findInternal(where: Record<string, unknown>) {
    const key = Object.keys(where)[0];
    return this.rows.find((row) => row[key] === where[key]);
  }

  private clone(row: Row) {
    return {
      ...row,
      payload: row.payload && typeof row.payload === 'object'
        ? JSON.parse(JSON.stringify(row.payload))
        : row.payload,
    };
  }

  private row(data: Row) {
    return {
      id: data.id || `outbox-${this.rows.length + 1}`,
      attempts: 0,
      status: 'pending',
      createdAt: new Date(),
      updatedAt: new Date(),
      ...data,
    };
  }

  private applyData(data: Row, row: Row = {}) {
    const next: Row = {};
    for (const [key, value] of Object.entries(data)) {
      if (value && typeof value === 'object' && 'increment' in value) {
        next[key] = Number(row[key] || 0) + Number(value.increment);
      } else {
        next[key] = value;
      }
    }
    return next;
  }

  private matchesWhere(row: Row, where: Row): boolean {
    if (!where || Object.keys(where).length === 0) {
      return true;
    }

    return Object.entries(where).every(([key, value]) => {
      if (key === 'OR' && Array.isArray(value)) {
        return value.some((candidate) => this.matchesWhere(row, candidate));
      }

      if (value && typeof value === 'object') {
        if ('lte' in value && !(row[key] <= value.lte)) return false;
        if ('lt' in value && !(row[key] < value.lt)) return false;
        return true;
      }

      return row[key] === value;
    });
  }
}

class AuditDelegate extends InMemoryDelegate {
  failCreates = 0;

  async create(input: { data: Row }) {
    if (this.failCreates > 0) {
      this.failCreates -= 1;
      throw new Error('audit sink unavailable');
    }

    return super.create(input);
  }
}

function createPrisma() {
  const prisma: any = {
    operationalOutboxEvent: new InMemoryDelegate(),
    auditLog: new AuditDelegate(),
  };
  prisma.$transaction = async (callback: (client: any) => Promise<unknown>) => callback(prisma);
  return prisma;
}

test('outbox enqueue is idempotent and dispatch claims one owner', async () => {
  const prisma = createPrisma();
  const outbox = new OperationalOutboxService(prisma);

  await outbox.enqueueDomainEvent('payment', 'webhook.accepted', 'pay-1', {
    reference: 'LN-123',
  }, {
    aggregateType: 'payment',
    idempotencyKey: 'payment:webhook:LN-123:accepted',
    availableAt: '2026-05-30T10:00:00.000Z',
  });
  await outbox.enqueueDomainEvent('payment', 'webhook.accepted', 'pay-1', {
    reference: 'LN-123',
  }, {
    aggregateType: 'payment',
    idempotencyKey: 'payment:webhook:LN-123:accepted',
    availableAt: '2026-05-30T10:00:00.000Z',
  });

  assert.equal(prisma.operationalOutboxEvent.rows.length, 1);

  const [first, second] = await Promise.all([
    outbox.dispatchPending({ now: new Date('2026-05-30T10:00:00.000Z') }),
    outbox.dispatchPending({ now: new Date('2026-05-30T10:00:00.000Z') }),
  ]);

  assert.equal(first.processed + second.processed, 1);
  assert.equal(prisma.operationalOutboxEvent.rows[0].status, 'processed');
});

test('failed dispatch is retained and replayed safely', async () => {
  const prisma = createPrisma();
  prisma.auditLog.failCreates = 1;
  const outbox = new OperationalOutboxService(prisma);

  await outbox.enqueueAuditEvent({
    id: 'audit-1',
    action: 'payment.webhook.accepted',
    entityType: 'payment_webhook',
    entityId: 'webhook-1',
    createdAt: '2026-05-30T10:00:00.000Z',
  });
  prisma.operationalOutboxEvent.rows[0].availableAt = new Date('2026-05-30T10:00:00.000Z');

  const failed = await outbox.dispatchPending({
    now: new Date('2026-05-30T10:00:00.000Z'),
    retryDelayMs: 1,
  });
  assert.equal(failed.failed, 1);
  assert.equal(prisma.operationalOutboxEvent.rows[0].status, 'failed');

  const recovered = await outbox.dispatchPending({
    now: new Date('2026-05-30T10:00:01.000Z'),
    retryDelayMs: 1,
  });
  assert.equal(recovered.processed, 1);
  assert.equal(prisma.auditLog.rows.length, 1);
  assert.equal(prisma.operationalOutboxEvent.rows[0].status, 'processed');
});

test('audit durable logging writes audit row and outbox event in one transaction', async () => {
  const prisma = createPrisma();
  const outbox = new OperationalOutboxService(prisma);
  const audit = new AuditService(prisma, outbox);

  const event = await audit.logDurable({
    actorId: 'admin-1',
    action: 'moderation.case.transition',
    entityType: 'moderation_case',
    entityId: 'mod-1',
    metadata: { correlationId: 'case-correlation' },
  });

  assert.equal(prisma.auditLog.rows.length, 1);
  assert.equal(prisma.auditLog.rows[0].id, event.id);
  assert.equal(prisma.operationalOutboxEvent.rows.length, 1);
  assert.equal(prisma.operationalOutboxEvent.rows[0].idempotencyKey, `audit:${event.id}`);
});

test.after(() => {
  moduleWithLoad._load = originalLoad;
  console.log = originalConsoleLog;
});
