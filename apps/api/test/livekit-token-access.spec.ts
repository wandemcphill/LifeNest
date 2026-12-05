import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestNotFoundException extends Error {}

const decoratorFactory = () => () => undefined;
const nestCommonStub = {
  Controller: decoratorFactory,
  Get: decoratorFactory,
  Injectable: decoratorFactory,
  NotFoundException: TestNotFoundException,
  Post: decoratorFactory,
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

const { LiveKitController } = require('../src/modules/livekit/controllers/livekit.controller') as typeof import(
  '../src/modules/livekit/controllers/livekit.controller'
);

test('open LiveKit token routes do not mint a publish token', () => {
  const controller = new LiveKitController();

  assert.throws(() => controller.generateToken(), TestNotFoundException);
  assert.throws(() => controller.createToken(), TestNotFoundException);
});
