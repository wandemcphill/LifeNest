import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestNotFoundException extends Error {}
class TestForbiddenException extends Error {}
function decoratorFactory(...args: unknown[]) {
  if (args.length === 1 && typeof args[0] === 'function') {
    return args[0];
  }
  return function decorator() {
    return undefined;
  };
}
const nestCommonStub = {
  BadRequestException: class BadRequestException extends Error {},
  createParamDecorator: decoratorFactory,
  Body: decoratorFactory,
  Controller: decoratorFactory,
  ForbiddenException: TestForbiddenException,
  Get: decoratorFactory,
  Inject: decoratorFactory,
  Injectable: decoratorFactory,
  NotFoundException: TestNotFoundException,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Post: decoratorFactory,
  Query: decoratorFactory,
  forwardRef: (handle: () => unknown) => handle,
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

const { ReplayService } = require('../src/modules/replays/replay.service') as typeof import(
  '../src/modules/replays/replay.service'
);

function queue() {
  return {
    addReplayJob(replayId: string) {
      return { id: `job-${replayId}` };
    },
    startReplayJob() {
      return undefined;
    },
    completeReplayJob(_jobId: string, payload: Record<string, unknown>) {
      return { payload };
    },
    listReplayJobs() {
      return [];
    },
  };
}

test('local recordings are unavailable and a saved replay can be read by id', async () => {
  const replayQueue = queue();
  const replays = new ReplayService(replayQueue as never);
  const saved = replays.saveReplay({
    roomId: 'room-1',
    actorId: 'creator-1',
    sourceUrl: 'local://rooms/room-1/recordings/1',
    title: 'Local recording',
  });
  const processed = replays.processReplay(saved.id);

  assert.equal(processed.status, 'unavailable');
  assert.deepEqual(processed.qualities, []);

  const playable = replays.saveReplay({
    roomId: 'room-1',
    actorId: 'creator-1',
    sourceUrl: 'https://cdn.example/replay.mp4',
    title: 'Stored recording',
  });
  const ready = replays.processReplay(playable.id);
  assert.equal(ready.status, 'ready');
  assert.deepEqual(ready.qualities, ['240p', '480p', '720p']);

  const detail = replays.getReplay(saved.id);
  assert.equal(detail.id, saved.id);
  assert.equal(detail.status, 'unavailable');
});
