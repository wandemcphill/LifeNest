/**
 * End-to-end job pipeline integration test.
 *
 * Verifies BullMQ, Redis, Outbox, Scheduler, and Worker all together in a
 * single harness, tracking each job from enqueue to completion using real
 * BullMQ queue events and in-memory outbox state transitions.
 *
 * Jobs exercised:
 *   1. push-notifications  → notification job
 *   2. replay-processing   → replay-processing job
 *   3. moderation-events   → moderation job
 *   4. healthcare-marketplace-ops → scheduler idempotency (no worker)
 *   5. OperationalOutboxService  → outbox job (in-memory DB evidence)
 *
 * Requires Redis on localhost:6379 (or REDIS_URL env var).
 * All Redis-backed tests skip gracefully when Redis is unreachable.
 *
 * Run via: node scripts/run-api-direct-tests.mjs
 * Or directly against compiled output: node --test .tmp/api-direct-tests/test/e2e-job-pipeline.spec.js
 */

import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createConnection } from 'node:net';
import { after, before, test } from 'node:test';
import Module = require('node:module');
import { Queue, Worker, QueueEvents } from 'bullmq';
import { createNestCommonStub } from './helpers/nest-common-stub';

// ─── NestJS decorator stub ───────────────────────────────────────────────────
// Must intercept require('@nestjs/common') BEFORE any decorated module loads.
const nestCommonStubProxy = createNestCommonStub();
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const _originalLoad = moduleWithLoad._load;
moduleWithLoad._load = function stubLoad(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
): unknown {
  if (request === '@nestjs/common') return nestCommonStubProxy;
  return _originalLoad(request, parent, isMain);
};

// ─── Infrastructure imports ──────────────────────────────────────────────────
// queue-contracts and queue-processors do not import @nestjs/common at module
// scope — safe to import statically here.
import {
  LIFENEST_QUEUE_PROCESSORS,
} from '../src/modules/redis/queue-processors';
import {
  queueJobId,
  validateQueuePayload,
  createHealthcareMarketplaceOpsPayload,
  BULLMQ_QUEUE_POLICY,
  type LifeNestQueueName,
  type PushNotificationPayload,
  type ReplayProcessingPayload,
  type ModerationEventPayload,
} from '../src/modules/redis/queue-contracts';

// ─── Test constants ──────────────────────────────────────────────────────────
const RUN_ID = randomUUID().slice(0, 8);
// Unique prefix prevents cross-test key collision and enables clean obliterate.
const PREFIX = `lifenest:e2e:${RUN_ID}`;
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const CONNECTION = { url: REDIS_URL, maxRetriesPerRequest: null as null };
const JOB_TIMEOUT_MS = 15_000;

const STANDALONE_QUEUES = [
  'push-notifications',
  'replay-processing',
  'moderation-events',
] as const satisfies readonly LifeNestQueueName[];

// ─── Shared BullMQ handles ───────────────────────────────────────────────────
const queues = new Map<string, Queue>();
const workers = new Map<string, Worker>();
const allQueueEvents = new Map<string, QueueEvents>();
let redisAvailable = false;

function makeQueue(name: string): Queue {
  return new Queue(name, { connection: CONNECTION as never, prefix: PREFIX });
}

function makeQueueEvents(name: string): QueueEvents {
  return new QueueEvents(name, { connection: CONNECTION as never, prefix: PREFIX });
}

function makeWorker(name: LifeNestQueueName): Worker {
  const processor =
    LIFENEST_QUEUE_PROCESSORS[name as keyof typeof LIFENEST_QUEUE_PROCESSORS];
  return new Worker(
    name,
    async (job) => processor(job),
    { connection: CONNECTION as never, prefix: PREFIX, concurrency: 2 },
  );
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function probeRedis(url: string, timeoutMs = 2_000): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const settle = (ok: boolean) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        resolve(ok);
      }
    };

    const parsed = (() => { try { return new URL(url); } catch { return null; } })();
    const host = parsed?.hostname ?? 'localhost';
    const port = parseInt(parsed?.port ?? '6379', 10);
    const socket = createConnection({ host, port });
    const timer = setTimeout(() => settle(false), timeoutMs);
    socket.on('connect', () => settle(true));
    socket.on('error', () => settle(false));
  });
}

// ─── Suite setup / teardown ──────────────────────────────────────────────────

before(async () => {
  // Use a raw TCP probe to avoid creating ioredis connections that keep retrying.
  redisAvailable = await probeRedis(REDIS_URL);

  if (!redisAvailable) {
    console.log(
      JSON.stringify({
        event: 'e2e.redis.unavailable',
        note: 'Redis unreachable — BullMQ tests will be skipped',
        redisUrl: REDIS_URL,
      }),
    );
    return;
  }

  console.log(
    JSON.stringify({
      event: 'e2e.setup.started',
      prefix: PREFIX,
      runId: RUN_ID,
      queues: [...STANDALONE_QUEUES],
    }),
  );

  for (const name of STANDALONE_QUEUES) {
    const q = makeQueue(name);
    const w = makeWorker(name);
    const e = makeQueueEvents(name);
    queues.set(name, q);
    workers.set(name, w);
    allQueueEvents.set(name, e);
  }

  await Promise.all([
    ...Array.from(workers.values()).map((w) => w.waitUntilReady()),
    ...Array.from(allQueueEvents.values()).map((e) => e.waitUntilReady()),
  ]);

  console.log(
    JSON.stringify({
      event: 'e2e.setup.complete',
      prefix: PREFIX,
      workersReady: [...workers.keys()],
      queueEventsReady: [...allQueueEvents.keys()],
    }),
  );
});

after(async () => {
  // Drain workers and events first, then obliterate queues.
  await Promise.all([
    ...Array.from(workers.values()).map((w) => w.close()),
    ...Array.from(allQueueEvents.values()).map((e) => e.close()),
  ]);

  await Promise.all(
    Array.from(queues.values()).map((q) =>
      q.obliterate({ force: true }).catch(() => undefined),
    ),
  );

  await Promise.all(Array.from(queues.values()).map((q) => q.close()));

  // Restore the module loader.
  moduleWithLoad._load = _originalLoad;

  console.log(
    JSON.stringify({
      event: 'e2e.teardown.complete',
      prefix: PREFIX,
      obliterated: [...queues.keys()],
    }),
  );
});

// ─── 1. Notification job ─────────────────────────────────────────────────────

test('notification job: enqueue → worker → completed with in-app delivery evidence', async (t) => {
  if (!redisAvailable) {
    t.skip('Redis unavailable');
    return;
  }

  const queue = queues.get('push-notifications')!;
  const events = allQueueEvents.get('push-notifications')!;

  const payload: PushNotificationPayload = {
    notificationId: `notif-${RUN_ID}`,
    userId: `user-${RUN_ID}`,
    type: 'consultation_starting',
    dedupeKey: `consultation:start:${RUN_ID}`,
    sensitivePreviewPolicy: 'generic',
    targetRoute: '/notifications',
    requestedAt: new Date().toISOString(),
  };

  const idempotencyKey = queueJobId('push-notifications', payload as unknown as Record<string, unknown>);
  assert.equal(
    validateQueuePayload('push-notifications', payload as unknown as Record<string, unknown>).valid,
    true,
    'payload passes contract validation',
  );

  const enqueuedAt = Date.now();
  const job = await queue.add('deliver-push-notification', payload, {
    jobId: idempotencyKey,
    attempts: 1,
    removeOnComplete: false,
    removeOnFail: false,
  });

  console.log(
    JSON.stringify({
      event: 'e2e.job.enqueued',
      queue: 'push-notifications',
      jobId: job.id,
      idempotencyKey,
      enqueuedAt: new Date(enqueuedAt).toISOString(),
    }),
  );

  // Block until the Worker picks up and completes the job.
  const result = (await job.waitUntilFinished(events, JOB_TIMEOUT_MS)) as any;
  const latencyMs = Date.now() - enqueuedAt;

  console.log(
    JSON.stringify({
      event: 'e2e.job.completed',
      queue: 'push-notifications',
      jobId: job.id,
      resultType: result?.resultType,
      terminalState: result?.execution?.status,
      deliveryProvider: result?.execution?.deliveryProvider,
      idempotencyKey: result?.idempotency?.key,
      latencyMs,
    }),
  );

  // BullMQ result assertions
  assert.equal(result.status, 'completed');
  assert.equal(result.queueName, 'push-notifications');
  assert.equal(result.payloadValidation.valid, true);
  assert.equal(result.idempotency.key, idempotencyKey);

  // Processor execution assertions
  assert.equal((result.execution as any).status, 'delivered');
  assert.equal((result.execution as any).deliveryProvider, 'lifenest-in-app');
  assert.equal((result.execution as any).userId, payload.userId);
  assert.equal(
    (result.execution as any).providerMessageId,
    `in-app:${payload.dedupeKey}`,
  );

  // Metrics and contract surface assertions
  assert.equal(result.metrics.labels.resultType, 'completed');
  assert.deepEqual(result.emittedEvents, ['notification:delivered', 'notification:failed']);
  assert.ok(latencyMs < JOB_TIMEOUT_MS, `completed in ${latencyMs}ms`);
});

// ─── 2. Replay-processing job ────────────────────────────────────────────────

test('replay-processing job: enqueue → worker → completed with rendition manifest', async (t) => {
  if (!redisAvailable) {
    t.skip('Redis unavailable');
    return;
  }

  const queue = queues.get('replay-processing')!;
  const events = allQueueEvents.get('replay-processing')!;

  const payload: ReplayProcessingPayload = {
    replayId: `replay-${RUN_ID}`,
    roomId: `room-${RUN_ID}`,
    creatorId: `creator-${RUN_ID}`,
    sourceType: 'live_room',
    recordingId: `rec-${RUN_ID}`,
    requestedAt: new Date().toISOString(),
  };

  const idempotencyKey = queueJobId('replay-processing', payload as unknown as Record<string, unknown>);
  assert.equal(
    validateQueuePayload('replay-processing', payload as unknown as Record<string, unknown>).valid,
    true,
    'payload passes contract validation',
  );

  const enqueuedAt = Date.now();
  const job = await queue.add('process-replay', payload, {
    jobId: idempotencyKey,
    attempts: 1,
    removeOnComplete: false,
    removeOnFail: false,
  });

  console.log(
    JSON.stringify({
      event: 'e2e.job.enqueued',
      queue: 'replay-processing',
      jobId: job.id,
      idempotencyKey,
      sourceType: payload.sourceType,
      enqueuedAt: new Date(enqueuedAt).toISOString(),
    }),
  );

  const result = (await job.waitUntilFinished(events, JOB_TIMEOUT_MS)) as any;
  const latencyMs = Date.now() - enqueuedAt;

  console.log(
    JSON.stringify({
      event: 'e2e.job.completed',
      queue: 'replay-processing',
      jobId: job.id,
      resultType: result?.resultType,
      terminalState: result?.execution?.status,
      renditionQualities: result?.execution?.outputManifest?.qualities,
      latencyMs,
    }),
  );

  assert.equal(result.status, 'completed');
  assert.equal(result.queueName, 'replay-processing');
  assert.equal(result.payloadValidation.valid, true);
  assert.equal(result.idempotency.key, idempotencyKey);

  assert.equal((result.execution as any).status, 'ready');
  assert.equal((result.execution as any).replayId, payload.replayId);
  assert.deepEqual(
    (result.execution as any).outputManifest?.qualities,
    ['240p', '480p', '720p'],
  );
  assert.deepEqual(
    (result.execution as any).outputManifest?.sourceType,
    'live_room',
  );

  assert.equal(result.metrics.labels.resultType, 'completed');
  assert.deepEqual(result.emittedEvents, ['replay:processing', 'replay:ready', 'replay:failed']);
  assert.ok(latencyMs < JOB_TIMEOUT_MS);
});

// ─── 3. Moderation job ───────────────────────────────────────────────────────

test('moderation-events job: enqueue → worker → completed with review lane routing', async (t) => {
  if (!redisAvailable) {
    t.skip('Redis unavailable');
    return;
  }

  const queue = queues.get('moderation-events')!;
  const events = allQueueEvents.get('moderation-events')!;

  const payload: ModerationEventPayload = {
    caseId: `case-${RUN_ID}`,
    subjectType: 'post',
    subjectId: `post-${RUN_ID}`,
    severity: 'high',
    district: 'lifenest',
    reviewGate: 'human_review',
    requestedAt: new Date().toISOString(),
  };

  const idempotencyKey = queueJobId('moderation-events', payload as unknown as Record<string, unknown>);
  assert.equal(
    validateQueuePayload('moderation-events', payload as unknown as Record<string, unknown>).valid,
    true,
    'payload passes contract validation',
  );

  const enqueuedAt = Date.now();
  const job = await queue.add('process-moderation-event', payload, {
    jobId: idempotencyKey,
    attempts: 1,
    removeOnComplete: false,
    removeOnFail: false,
  });

  console.log(
    JSON.stringify({
      event: 'e2e.job.enqueued',
      queue: 'moderation-events',
      jobId: job.id,
      idempotencyKey,
      severity: payload.severity,
      reviewGate: payload.reviewGate,
      enqueuedAt: new Date(enqueuedAt).toISOString(),
    }),
  );

  const result = (await job.waitUntilFinished(events, JOB_TIMEOUT_MS)) as any;
  const latencyMs = Date.now() - enqueuedAt;

  console.log(
    JSON.stringify({
      event: 'e2e.job.completed',
      queue: 'moderation-events',
      jobId: job.id,
      resultType: result?.resultType,
      terminalState: result?.execution?.terminalState,
      reviewLane: result?.execution?.reviewLane,
      amplificationLocked: result?.execution?.amplificationLocked,
      latencyMs,
    }),
  );

  assert.equal(result.status, 'completed');
  assert.equal(result.queueName, 'moderation-events');
  assert.equal(result.payloadValidation.valid, true);
  assert.equal(result.idempotency.key, idempotencyKey);

  // severity=high + reviewGate=human_review → reviewed (not escalated)
  assert.equal((result.execution as any).terminalState, 'reviewed');
  // severity=high in human_review lane → senior-moderator
  assert.equal((result.execution as any).reviewLane, 'senior-moderator');
  // reviewGate !== 'automated' → amplificationLocked
  assert.equal((result.execution as any).amplificationLocked, true);
  assert.equal((result.execution as any).caseId, payload.caseId);

  assert.equal(result.metrics.labels.resultType, 'completed');
  assert.ok(latencyMs < JOB_TIMEOUT_MS);
});

// ─── 4. Scheduler: domain job idempotency ────────────────────────────────────
//
// The SchedulerOwnerService uses a distributed lease + QueueRegistryService to
// call queue.add() with a content-addressed jobId. This test replicates that
// exact path: two concurrent scheduler instances attempting to enqueue the same
// domain job must produce one job, not two.

test('scheduler: healthcare-marketplace-ops domain job enqueues idempotently', async (t) => {
  if (!redisAvailable) {
    t.skip('Redis unavailable');
    return;
  }

  // Domain queues have no worker in this test (scheduler path only).
  const schedulerQueue = makeQueue('healthcare-marketplace-ops');
  const schedulerQueueEvents = makeQueueEvents('healthcare-marketplace-ops');
  await schedulerQueueEvents.waitUntilReady();

  try {
    const payload = createHealthcareMarketplaceOpsPayload({
      requestedAt: new Date().toISOString(),
      jobKind: 'full_sweep',
    });

    assert.equal(
      validateQueuePayload('healthcare-marketplace-ops', payload).valid,
      true,
      'payload passes contract validation',
    );

    const idempotencyKey = queueJobId('healthcare-marketplace-ops', payload);
    const jobOpts = {
      jobId: idempotencyKey,
      attempts: 1,
      removeOnComplete: false,
      removeOnFail: false,
    };

    // First enqueue: scheduler-A claims the slot.
    const job1 = await schedulerQueue.add(
      'run-healthcare-marketplace-ops',
      payload,
      jobOpts,
    );

    const countsAfterFirst = await schedulerQueue.getJobCounts(
      'waiting',
      'delayed',
      'active',
    );
    const totalAfterFirst =
      (countsAfterFirst as Record<string, number>).waiting +
      (countsAfterFirst as Record<string, number>).delayed +
      (countsAfterFirst as Record<string, number>).active;

    console.log(
      JSON.stringify({
        event: 'e2e.scheduler.first_enqueue',
        queue: 'healthcare-marketplace-ops',
        jobId: job1.id,
        idempotencyKey,
        countsAfterFirst,
      }),
    );

    assert.equal(job1.id, idempotencyKey, 'job ID is the content-addressed idempotency key');
    assert.ok(totalAfterFirst >= 1, 'job landed in queue after first enqueue');

    // Second enqueue: scheduler-B loses the race (or is a duplicate cron tick).
    // BullMQ deduplicates by jobId and returns the existing job.
    const job2 = await schedulerQueue.add(
      'run-healthcare-marketplace-ops',
      payload,
      jobOpts,
    );

    const countsAfterSecond = await schedulerQueue.getJobCounts(
      'waiting',
      'delayed',
      'active',
    );
    const totalAfterSecond =
      (countsAfterSecond as Record<string, number>).waiting +
      (countsAfterSecond as Record<string, number>).delayed +
      (countsAfterSecond as Record<string, number>).active;

    console.log(
      JSON.stringify({
        event: 'e2e.scheduler.duplicate_suppressed',
        queue: 'healthcare-marketplace-ops',
        job1Id: job1.id,
        job2Id: job2.id,
        deduplicated: job1.id === job2.id,
        countsAfterFirst,
        countsAfterSecond,
        deltaFromDuplicate: totalAfterSecond - totalAfterFirst,
      }),
    );

    assert.equal(
      job1.id,
      job2.id,
      'duplicate enqueue returns the existing job — scheduler race is safe',
    );
    assert.equal(
      totalAfterSecond,
      totalAfterFirst,
      'queue depth unchanged after duplicate scheduler enqueue',
    );
  } finally {
    await schedulerQueue.obliterate({ force: true }).catch(() => undefined);
    await schedulerQueueEvents.close();
    await schedulerQueue.close();
  }
});

// ─── 5. Operational Outbox ───────────────────────────────────────────────────
//
// OperationalOutboxService is decorated with @Injectable() and @Optional() from
// @nestjs/common, so it must be required AFTER the Module._load stub is active.
// An in-memory Prisma-compatible delegate captures every state transition so the
// test can assert the full DB evidence trail: pending → processing → processed.

test('operational outbox: pending → processing → processed with DB state evidence', async () => {
  // Lazy require so @nestjs/common stub is active at the time this module loads.
  const { OperationalOutboxService } =
    require('../src/modules/operational-outbox/operational-outbox.service') as
      typeof import('../src/modules/operational-outbox/operational-outbox.service');

  // ── In-memory outbox store ──────────────────────────────────────────────
  interface OutboxRow {
    id: string;
    aggregateType: string;
    aggregateId: string;
    eventType: string;
    idempotencyKey: string;
    payload: Record<string, unknown>;
    status: string;
    attempts: number;
    lastError: string | null;
    availableAt: Date;
    processedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }

  const store = new Map<string, OutboxRow>();

  // Audit trail captures every status transition with timestamps — this is the
  // "database evidence" proving the outbox state machine ran correctly.
  const auditTrail: Array<{
    rowId: string;
    eventType: string;
    from: string;
    to: string;
    ts: string;
  }> = [];

  function recordTransition(row: OutboxRow, from: string, to: string): void {
    if (from !== to) {
      auditTrail.push({
        rowId: row.id,
        eventType: row.eventType,
        from,
        to,
        ts: new Date().toISOString(),
      });
    }
  }

  const delegate = {
    async findUnique(
      args: { where: { idempotencyKey?: string; id?: string } },
    ): Promise<OutboxRow | null> {
      if (args.where.idempotencyKey) {
        return store.get(args.where.idempotencyKey) ?? null;
      }
      if (args.where.id) {
        for (const row of store.values()) {
          if (row.id === args.where.id) return row;
        }
      }
      return null;
    },

    async upsert(args: {
      where: { idempotencyKey: string };
      update: Partial<OutboxRow>;
      create: Partial<OutboxRow>;
    }): Promise<OutboxRow> {
      const existing = store.get(args.where.idempotencyKey);
      const now = new Date();
      if (existing) {
        const prevStatus = existing.status;
        Object.assign(existing, args.update, { updatedAt: now });
        recordTransition(existing, prevStatus, existing.status);
        return existing;
      }
      const row: OutboxRow = {
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
        processedAt: null,
        lastError: null,
        attempts: 0,
        status: 'pending',
        ...args.create,
      } as OutboxRow;
      store.set(args.where.idempotencyKey, row);
      auditTrail.push({
        rowId: row.id,
        eventType: row.eventType,
        from: '(new)',
        to: row.status,
        ts: now.toISOString(),
      });
      return row;
    },

    async create(args: { data: Partial<OutboxRow> }): Promise<OutboxRow> {
      const now = new Date();
      const row: OutboxRow = {
        id: randomUUID(),
        createdAt: now,
        updatedAt: now,
        processedAt: null,
        lastError: null,
        attempts: 0,
        status: 'pending',
        ...args.data,
      } as OutboxRow;
      store.set(row.idempotencyKey, row);
      auditTrail.push({
        rowId: row.id,
        eventType: row.eventType,
        from: '(new)',
        to: row.status,
        ts: now.toISOString(),
      });
      return row;
    },

    async findMany(args: {
      where: {
        availableAt?: { lte?: Date };
        OR?: Array<{
          status?: string;
          attempts?: { lt?: number };
        }>;
        status?: string;
        updatedAt?: { lt?: Date };
      };
      orderBy?: unknown;
      take?: number;
    }): Promise<OutboxRow[]> {
      const ceiling = args.where.availableAt?.lte ?? new Date();
      const maxAttempts =
        args.where.OR?.find((c) => c.attempts?.lt !== undefined)?.attempts?.lt ?? 12;

      const results = Array.from(store.values()).filter((row) => {
        if (row.availableAt > ceiling) return false;
        if (!args.where.OR) return true;
        return args.where.OR.some((clause) => {
          if (clause.status === 'pending' && row.status === 'pending') return true;
          if (
            clause.status === 'failed' &&
            row.status === 'failed' &&
            row.attempts < maxAttempts
          ) {
            return true;
          }
          return false;
        });
      });

      // Respect availableAt asc ordering (mirrors @@index([status, availableAt])).
      results.sort((a, b) => a.availableAt.getTime() - b.availableAt.getTime());
      return args.take != null ? results.slice(0, args.take) : results;
    },

    async updateMany(args: {
      where: {
        id?: string;
        status?: string;
        updatedAt?: { lt?: Date };
      };
      data: {
        status?: string;
        attempts?: number | { increment: number };
        lastError?: string | null;
        processedAt?: Date | null;
        availableAt?: Date;
      };
    }): Promise<{ count: number }> {
      const now = new Date();
      let count = 0;

      for (const row of store.values()) {
        const idMatch = !args.where.id || row.id === args.where.id;
        const statusMatch = !args.where.status || row.status === args.where.status;
        const staleMatch =
          !args.where.updatedAt?.lt || row.updatedAt < args.where.updatedAt.lt;

        if (!idMatch || !statusMatch || !staleMatch) continue;

        const prevStatus = row.status;

        if (args.data.status !== undefined) row.status = args.data.status;

        if (typeof args.data.attempts === 'object' && 'increment' in args.data.attempts) {
          row.attempts += args.data.attempts.increment;
        } else if (typeof args.data.attempts === 'number') {
          row.attempts = args.data.attempts;
        }

        if ('lastError' in args.data) row.lastError = args.data.lastError ?? null;
        if (args.data.processedAt !== undefined) row.processedAt = args.data.processedAt;
        if (args.data.availableAt !== undefined) row.availableAt = args.data.availableAt;

        row.updatedAt = now;
        recordTransition(row, prevStatus, row.status);
        count++;
      }

      return { count };
    },
  };

  const fakePrisma = { operationalOutboxEvent: delegate };

  // Construct OperationalOutboxService with our in-memory Prisma stand-in.
  // NestJS decorators are stripped by the stub so the constructor is just
  // (prisma, realtime) with no DI overhead.
  const outbox = new OperationalOutboxService(fakePrisma as never, undefined);

  // ── Phase 1: enqueue three domain events ───────────────────────────────

  const eventInputs = [
    {
      aggregateType: 'notification',
      aggregateId: `notif-${RUN_ID}`,
      eventType: 'notification.dispatched',
      idempotencyKey: `notification:dispatched:${RUN_ID}`,
      payload: { source: 'push-notifications', runId: RUN_ID },
    },
    {
      aggregateType: 'moderation',
      aggregateId: `case-${RUN_ID}`,
      eventType: 'moderation.reviewed',
      idempotencyKey: `moderation:reviewed:${RUN_ID}`,
      payload: { reviewLane: 'senior-moderator', runId: RUN_ID },
    },
    {
      aggregateType: 'operational_outbox',
      aggregateId: `ops-${RUN_ID}`,
      eventType: 'outbox.ops.sweep',
      idempotencyKey: `outbox:ops:sweep:${RUN_ID}`,
      payload: { jobKind: 'full_sweep', runId: RUN_ID },
    },
  ];

  for (const event of eventInputs) {
    await outbox.enqueue(event as never);
  }

  const rowsAfterEnqueue = Array.from(store.values());

  assert.equal(rowsAfterEnqueue.length, 3, '3 rows written to outbox store');
  assert.ok(
    rowsAfterEnqueue.every((r) => r.status === 'pending'),
    'all rows start as pending',
  );

  console.log(
    JSON.stringify({
      event: 'e2e.outbox.enqueued',
      rowCount: rowsAfterEnqueue.length,
      rows: rowsAfterEnqueue.map((r) => ({
        id: r.id,
        eventType: r.eventType,
        status: r.status,
        idempotencyKey: r.idempotencyKey,
        enqueuedAt: r.createdAt.toISOString(),
      })),
    }),
  );

  // ── Phase 2: dispatch pending events ───────────────────────────────────

  const report = await outbox.dispatchPending({
    limit: 10,
    retryDelayMs: 1_000,
    maxAttempts: 3,
    staleProcessingMs: 300_000,
  });

  console.log(
    JSON.stringify({
      event: 'e2e.outbox.dispatch_report',
      report,
    }),
  );

  // ── Phase 3: assert DB evidence of full state machine ──────────────────

  const rowsAfterDispatch = Array.from(store.values());

  assert.equal(
    rowsAfterDispatch.filter((r) => r.status === 'processed').length,
    3,
    'all 3 rows reached processed state',
  );
  assert.ok(
    rowsAfterDispatch.every((r) => r.processedAt !== null),
    'all rows carry a processedAt timestamp',
  );
  assert.equal(report.processed, 3, 'dispatch report: 3 processed');
  assert.equal(report.failed, 0, 'dispatch report: 0 failed');
  assert.equal(report.claimed, 3, 'dispatch report: 3 claimed');

  console.log(
    JSON.stringify({
      event: 'e2e.outbox.audit_trail',
      // The audit trail proves pending→processing→processed ran for each row.
      trail: auditTrail,
      finalStates: rowsAfterDispatch.map((r) => ({
        id: r.id,
        idempotencyKey: r.idempotencyKey,
        eventType: r.eventType,
        status: r.status,
        attempts: r.attempts,
        processedAt: r.processedAt?.toISOString() ?? null,
      })),
    }),
  );

  // Verify the full state machine ran for all three rows.
  // Expected: 3× (new)→pending  +  3× pending→processing  +  3× processing→processed
  const processingTransitions = auditTrail.filter((t) => t.to === 'processing');
  const processedTransitions = auditTrail.filter((t) => t.to === 'processed');

  assert.equal(
    processingTransitions.length,
    3,
    'audit trail shows 3 pending→processing transitions',
  );
  assert.equal(
    processedTransitions.length,
    3,
    'audit trail shows 3 processing→processed transitions',
  );

  // Each event type must be present in the processing trail.
  const processedEventTypes = processedTransitions.map((t) => t.eventType).sort();
  assert.deepEqual(processedEventTypes, [
    'moderation.reviewed',
    'notification.dispatched',
    'outbox.ops.sweep',
  ]);
});
