import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

// FcmService is a decorated Nest provider whose constructor param metadata pulls
// in FirebaseAdminService, which `require`s firebase-admin at module load. Stub
// @nestjs/common (decorators) and firebase-admin (never installed in tests) so
// the real FcmService class can be imported and exercised against fakes.
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStubProxy = createNestCommonStub();

moduleWithLoad._load = function loadWithStubs(request: string, parent: NodeModule | null, isMain: boolean) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }
  if (request === 'firebase-admin') {
    return {};
  }
  return originalLoad(request, parent, isMain);
};

const { FcmService } = require('../src/modules/firebase/fcm.service') as typeof import(
  '../src/modules/firebase/fcm.service'
);

type MulticastResponse = {
  successCount: number;
  failureCount: number;
  responses: Array<{ success: boolean; messageId?: string; error?: { code: string } }>;
};

function fakeMessaging(impl: (tokens: string[]) => MulticastResponse | Promise<MulticastResponse>) {
  const calls: any[] = [];
  return {
    calls,
    sendEachForMulticast: async (message: { tokens: string[] }) => {
      calls.push(message);
      return impl(message.tokens);
    },
  };
}

function fakeRepo() {
  const removed: string[] = [];
  return {
    removed,
    getTokensForUser: async () => [],
    getTokensForUsers: async () => ({}),
    removeTokens: async (tokens: string[]) => {
      removed.push(...tokens);
    },
  };
}

const payload = { title: 'Visit reminder', body: 'Your consultation starts soon', data: { route: '/x' } };

test('invalid token cleanup: stale FCM tokens are removed from the device repository', async () => {
  const repo = fakeRepo();
  const messaging = fakeMessaging((tokens) => ({
    successCount: 1,
    failureCount: 2,
    responses: [
      { success: true, messageId: 'projects/ln/messages/ok-1' },
      { success: false, error: { code: 'messaging/invalid-registration-token' } },
      { success: false, error: { code: 'messaging/registration-token-not-registered' } },
    ],
  }));
  const service = new FcmService({ messaging } as any, repo as any);

  const result = await service.sendToTokens(['good-1', 'stale-1', 'stale-2'], payload);

  assert.equal(messaging.calls.length, 1, 'a real multicast was dispatched');
  assert.equal(result.successCount, 1);
  assert.equal(result.failureCount, 2);
  assert.deepEqual(result.invalidTokens, ['stale-1', 'stale-2']);
  assert.deepEqual(result.messageIds, ['projects/ln/messages/ok-1']);
  // The cleanup actually deleted exactly the stale tokens.
  assert.deepEqual(repo.removed, ['stale-1', 'stale-2']);
});

test('successful delivery logging: all-success multicast returns message ids and removes nothing', async () => {
  const repo = fakeRepo();
  const messaging = fakeMessaging(() => ({
    successCount: 2,
    failureCount: 0,
    responses: [
      { success: true, messageId: 'msg-a' },
      { success: true, messageId: 'msg-b' },
    ],
  }));
  const service = new FcmService({ messaging } as any, repo as any);

  const result = await service.sendToTokens(['t-a', 't-b'], payload);

  assert.equal(result.successCount, 2);
  assert.equal(result.failureCount, 0);
  assert.deepEqual(result.invalidTokens, []);
  assert.deepEqual(result.messageIds, ['msg-a', 'msg-b']);
  assert.deepEqual(repo.removed, [], 'no tokens removed when none are stale');
});

test('non-invalid failures are reported but never trigger token removal', async () => {
  const repo = fakeRepo();
  const messaging = fakeMessaging(() => ({
    successCount: 0,
    failureCount: 1,
    responses: [{ success: false, error: { code: 'messaging/internal-error' } }],
  }));
  const service = new FcmService({ messaging } as any, repo as any);

  const result = await service.sendToTokens(['transient-1'], payload);

  assert.equal(result.failureCount, 1);
  assert.deepEqual(result.invalidTokens, [], 'transient errors are not treated as invalid tokens');
  assert.deepEqual(repo.removed, []);
});

test('provider not configured: no messaging client → counts as failure, no throw, no removal', async () => {
  const repo = fakeRepo();
  const service = new FcmService({ messaging: null } as any, repo as any);

  const result = await service.sendToTokens(['a', 'b', 'c'], payload);

  assert.equal(result.successCount, 0);
  assert.equal(result.failureCount, 3);
  assert.deepEqual(result.invalidTokens, []);
  assert.deepEqual(repo.removed, []);
});

test('multicast throw is caught and surfaced as a total failure (processor will retry)', async () => {
  const repo = fakeRepo();
  const messaging = {
    sendEachForMulticast: async () => {
      throw new Error('FCM network down');
    },
  };
  const service = new FcmService({ messaging } as any, repo as any);

  const result = await service.sendToTokens(['a', 'b'], payload);

  assert.equal(result.successCount, 0);
  assert.equal(result.failureCount, 2);
  assert.deepEqual(result.invalidTokens, []);
  assert.deepEqual(repo.removed, []);
});
