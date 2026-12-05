import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestForbiddenException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ForbiddenException';
  }
}

const decoratorFactory = () => () => undefined;
const nestCommonStub = {
  ForbiddenException: TestForbiddenException,
  Injectable: decoratorFactory,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

moduleWithLoad._load = function loadWithNestStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }

  if (request === '@nestjs/core') {
    return { Reflector: class Reflector {} };
  }

  return originalLoad(request, parent, isMain);
};

const { ResourceOwnerGuard } = require('../src/common/guards/resource-owner.guard') as typeof import(
  '../src/common/guards/resource-owner.guard'
);

function context(request: Record<string, unknown>) {
  return {
    getHandler() {
      return function handler() {
        return undefined;
      };
    },
    getClass() {
      return class Handler {};
    },
    switchToHttp() {
      return { getRequest: () => request };
    },
  };
}

test('resource owner guard denies a declared route when the owner id is missing', () => {
  const guard = new ResourceOwnerGuard({
    getAllAndOverride: () => ({ params: ['id'] }),
  } as any);

  assert.throws(
    () =>
      guard.canActivate(
        context({
          user: { id: 'user-1', role: 'user' },
          params: {},
          body: {},
          query: {},
        }) as any,
      ),
    /do not have access/,
  );
});

test('resource owner guard allows the owner and an explicit skip', () => {
  const guard = new ResourceOwnerGuard({
    getAllAndOverride: () => ({ params: ['id'] }),
  } as any);
  const skipped = new ResourceOwnerGuard({
    getAllAndOverride: () => ({ skip: true }),
  } as any);
  const request = {
    user: { id: 'user-1', role: 'user' },
    params: { id: 'user-1' },
    body: {},
    query: {},
  };

  assert.equal(guard.canActivate(context(request) as any), true);
  assert.equal(
    skipped.canActivate(
      context({
        user: { id: 'user-1', role: 'user' },
        params: {},
        body: {},
        query: {},
      }) as any,
    ),
    true,
  );
});
