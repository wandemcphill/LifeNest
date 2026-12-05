import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const recordedRoles: Array<{ property?: string; roles: readonly string[] }> = [];
const decoratorFactory = () => () => undefined;
const nestCommonStub = {
  BadRequestException: class extends Error {},
  Body: decoratorFactory,
  Controller: decoratorFactory,
  ForbiddenException: class extends Error {},
  Get: decoratorFactory,
  Inject: decoratorFactory,
  Injectable: decoratorFactory,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Post: decoratorFactory,
  Query: decoratorFactory,
  SetMetadata: (key: string, value: readonly string[]) => (_target: unknown, property?: string) => {
    if (key === 'roles') {
      recordedRoles.push({ property, roles: value });
    }
  },
  UseGuards: decoratorFactory,
  createParamDecorator: () => decoratorFactory,
  forwardRef: () => ({}),
};
const validatorStub = new Proxy(
  {},
  {
    get: () => () => () => undefined,
  },
);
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

  if (request === 'class-validator' || request === 'class-transformer') {
    return validatorStub;
  }

  return originalLoad(request, parent, isMain);
};

const { WalletController } = require('../src/modules/wallet/controllers/wallet.controller') as typeof import(
  '../src/modules/wallet/controllers/wallet.controller'
);
void WalletController;

test('wallet credit is limited to platform admins', () => {
  const credit = recordedRoles.find((entry) => entry.property === 'credit');
  assert.deepEqual(credit?.roles, ['admin']);
  assert.equal(
    recordedRoles.some((entry) => entry.roles.includes('moderator')),
    false,
  );
});
