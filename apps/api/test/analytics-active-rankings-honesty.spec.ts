import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestServiceUnavailableException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ServiceUnavailableException';
  }
}

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  Body: decoratorFactory,
  Controller: decoratorFactory,
  Get: decoratorFactory,
  Injectable: decoratorFactory,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Post: decoratorFactory,
  Query: decoratorFactory,
  ServiceUnavailableException: TestServiceUnavailableException,
  SetMetadata: decoratorFactory,
  createParamDecorator: () => decoratorFactory,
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
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }
  return originalLoad(request, parent, isMain);
};

const { AnalyticsService } = require('../src/modules/analytics/analytics.service') as typeof import(
  '../src/modules/analytics/analytics.service'
);
const { AnalyticsController } = require('../src/modules/analytics/analytics.controller') as typeof import(
  '../src/modules/analytics/analytics.controller'
);

test('active room and replay rankings stay unavailable without a durable analytics source', () => {
  const previous = process.env.LIFENEST_ANALYTICS_DURABLE;
  delete process.env.LIFENEST_ANALYTICS_DURABLE;

  try {
    const analytics = new AnalyticsService();
    const controller = new AnalyticsController(analytics);

    assert.throws(
      () => controller.activeRooms(),
      (error: unknown) =>
        error instanceof TestServiceUnavailableException &&
        /durable analytics source/i.test((error as Error).message),
    );
    assert.throws(
      () => controller.activeReplays(),
      (error: unknown) =>
        error instanceof TestServiceUnavailableException &&
        /durable analytics source/i.test((error as Error).message),
    );

    // Recommendation inputs may still read process-local rankings; only the unscoped
    // active endpoints are gated so admin dashboards cannot present seeded lists as live.
    const inputs = controller.recommendationInputs();
    assert.ok(Array.isArray(inputs.activeRooms));
    assert.ok(inputs.activeRooms.length > 0);
  } finally {
    if (previous === undefined) {
      delete process.env.LIFENEST_ANALYTICS_DURABLE;
    } else {
      process.env.LIFENEST_ANALYTICS_DURABLE = previous;
    }
  }
});

test('active room rankings are readable when durable analytics is enabled', () => {
  const previous = process.env.LIFENEST_ANALYTICS_DURABLE;
  process.env.LIFENEST_ANALYTICS_DURABLE = '1';

  try {
    const analytics = new AnalyticsService();
    const controller = new AnalyticsController(analytics);
    const rooms = controller.activeRooms();
    assert.ok(Array.isArray(rooms));
    assert.ok(rooms.length > 0);
    assert.ok(rooms.every((room) => typeof room.id === 'string' && room.id.length > 0));
  } finally {
    if (previous === undefined) {
      delete process.env.LIFENEST_ANALYTICS_DURABLE;
    } else {
      process.env.LIFENEST_ANALYTICS_DURABLE = previous;
    }
  }
});
