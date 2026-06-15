/**
 * Operational-resilience certification: health endpoint degradation + recovery.
 *
 * Proves the contract of src/modules/health/health.controller.ts against fake
 * dependencies (no real Postgres/Redis required):
 *  - GET /health (liveness) is always 'healthy' — the orchestrator keeps the
 *    process alive even while dependencies flap.
 *  - GET /ready (readiness) aggregates postgres/migrations/redis/bullmq. When a
 *    dependency is down it returns 'degraded' AND throws ServiceUnavailableException
 *    (HTTP 503) so the load balancer / Render health check pulls the instance
 *    out of rotation.
 *  - RECOVERY: because every check runs live per request, once the dependency
 *    comes back the very next /ready call returns 'ready' again — no restart,
 *    no cached unhealthy state.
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
moduleWithLoad._load = function loadWithNestCommonStub(request, parent, isMain) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }
  return originalLoad(request, parent, isMain);
};

const { HealthController } = require('../src/modules/health/health.controller') as typeof import(
  '../src/modules/health/health.controller'
);
const { ServiceUnavailableException } = nestCommonStub as any;

interface DepState {
  postgresUp: boolean;
  redisUp: boolean;
  bullmqUp: boolean;
}

function createController(state: DepState) {
  const fakePrisma = {
    $queryRaw: async () => {
      if (!state.postgresUp) throw new Error('connection refused');
      return [{ ok: 1 }];
    },
    $queryRawUnsafe: async (query: string) => {
      if (!state.postgresUp) throw new Error('connection refused');
      if (query.includes('finished_at IS NULL')) return [{ count: 0 }];
      return [{ count: 5 }]; // applied migrations
    },
  };
  const fakeQueues = {
    checkRedis: async () => state.redisUp,
    checkBullMqProducers: async () => state.bullmqUp,
    describeRuntimeRoles: () => ({ role: 'web' }),
  };
  return new HealthController(fakePrisma as any, fakeQueues as any);
}

test('liveness /health is always healthy', () => {
  const controller = createController({ postgresUp: false, redisUp: false, bullmqUp: false });
  const body = controller.health();
  assert.equal(body.status, 'healthy');
  assert.equal(body.service, 'lifenest-api');
});

test('readiness is ready when every dependency is up', async () => {
  const controller = createController({ postgresUp: true, redisUp: true, bullmqUp: true });
  const body = await controller.ready();
  assert.equal(body.status, 'ready');
  assert.equal(body.checks.postgres, 'healthy');
  assert.equal(body.checks.prismaMigrations, 'healthy');
  assert.equal(body.checks.redis, 'healthy');
  assert.equal(body.checks.bullmq, 'healthy');
});

test('readiness degrades to 503 when Postgres is down', async () => {
  const controller = createController({ postgresUp: false, redisUp: true, bullmqUp: true });
  await assert.rejects(
    () => controller.ready(),
    (err: any) => {
      assert.ok(err instanceof ServiceUnavailableException, 'must throw 503 ServiceUnavailableException');
      const body = err.getResponse();
      assert.equal(body.status, 'degraded');
      assert.equal(body.checks.postgres, 'unavailable');
      assert.equal(err.getStatus(), 503);
      return true;
    },
  );
});

test('readiness degrades when Redis is down even though Postgres is healthy', async () => {
  const controller = createController({ postgresUp: true, redisUp: false, bullmqUp: true });
  await assert.rejects(() => controller.ready(), (err: any) => {
    assert.equal(err.getResponse().status, 'degraded');
    assert.equal(err.getResponse().checks.redis, 'unavailable');
    assert.equal(err.getResponse().checks.postgres, 'healthy');
    return true;
  });
});

test('recovery: readiness returns to ready on the next call once the dependency heals', async () => {
  const state: DepState = { postgresUp: false, redisUp: true, bullmqUp: true };
  const controller = createController(state);

  // 1) Down -> degraded 503.
  await assert.rejects(() => controller.ready());

  // 2) Dependency heals.
  state.postgresUp = true;

  // 3) Next request observes the live recovery — no restart, no stale state.
  const body = await controller.ready();
  assert.equal(body.status, 'ready');
  assert.equal(body.checks.postgres, 'healthy');
});

test.after(() => {
  moduleWithLoad._load = originalLoad;
});
