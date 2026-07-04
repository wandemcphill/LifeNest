import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStub = createNestCommonStub();

moduleWithLoad._load = function loadWithStubs(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }
  return originalLoad(request, parent, isMain);
};

const { FeatureFlagsService } = require('../src/modules/feature-flags/feature-flags.service') as typeof import('../src/modules/feature-flags/feature-flags.service');
const { FeatureFlagsGuard } = require('../src/modules/feature-flags/feature-flags.guard') as typeof import('../src/modules/feature-flags/feature-flags.guard');

function makeContext() {
  return {
    getHandler: () => 'handler',
    getClass: () => 'class',
  } as any;
}

function reflectorReturning(flag: string | undefined) {
  return { getAllAndOverride: () => flag } as any;
}

test('flags default to enabled when no override or env is set', () => {
  const service = new FeatureFlagsService();
  assert.equal(service.isEnabled('life_network'), true);
  assert.equal(service.isEnabled('ai_assistant'), true);
  assert.deepEqual(Object.values(service.getAll()).every(Boolean), true);
});

test('an explicit override disables a flag; assertEnabled then throws 404', () => {
  const service = new FeatureFlagsService({ life_credits: false });
  assert.equal(service.isEnabled('life_credits'), false);
  assert.equal(service.isEnabled('life_network'), true);
  assert.throws(() => service.assertEnabled('life_credits'), /not available/);
});

test('guard allows a handler with no flag metadata', () => {
  const service = new FeatureFlagsService();
  const guard = new FeatureFlagsGuard(reflectorReturning(undefined), service);
  assert.equal(guard.canActivate(makeContext()), true);
});

test('guard allows an enabled flag and blocks a disabled one', () => {
  const service = new FeatureFlagsService({ institution_console: false });
  const enabledGuard = new FeatureFlagsGuard(reflectorReturning('life_network'), service);
  assert.equal(enabledGuard.canActivate(makeContext()), true);

  const blockedGuard = new FeatureFlagsGuard(reflectorReturning('institution_console'), service);
  assert.throws(() => blockedGuard.canActivate(makeContext()), /not available/);
});
