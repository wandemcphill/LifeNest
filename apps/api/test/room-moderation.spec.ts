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
  if (request.includes('common/prisma/prisma.service')) {
    return { PrismaService: class PrismaService {} };
  }
  if (request.includes('audit/audit.service')) {
    return { AuditService: class AuditService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { RoomModerationService } = require('../src/modules/rooms/room-moderation.service') as typeof import('../src/modules/rooms/room-moderation.service');

function input(targetUserId: string) {
  return { roomId: 'room-1', targetUserId, performedBy: 'host-1', reason: 'spam' };
}

test('ban marks the user banned and applies removal to LiveKit', async () => {
  const removed: string[] = [];
  const rtc = { removeParticipant: async (_r: string, u: string) => void removed.push(u) };
  const svc = new RoomModerationService(undefined, undefined, rtc as any);

  await svc.banParticipant(input('fan-1'));
  assert.equal(svc.isBanned('room-1', 'fan-1'), true);
  assert.deepEqual(removed, ['fan-1']);
  assert.deepEqual(svc.getState('room-1').banned, ['fan-1']);
});

test('unban lifts the ban', async () => {
  const svc = new RoomModerationService();
  await svc.banParticipant(input('fan-1'));
  await svc.unbanParticipant(input('fan-1'));
  assert.equal(svc.isBanned('room-1', 'fan-1'), false);
});

test('assertNotBanned throws for a banned user', async () => {
  const svc = new RoomModerationService();
  await svc.banParticipant(input('fan-1'));
  assert.throws(() => svc.assertNotBanned('room-1', 'fan-1'), /banned/);
  assert.doesNotThrow(() => svc.assertNotBanned('room-1', 'someone-else'));
});

test('kick removes from live session without persisting a ban', async () => {
  const removed: string[] = [];
  const rtc = { removeParticipant: async (_r: string, u: string) => void removed.push(u) };
  const svc = new RoomModerationService(undefined, undefined, rtc as any);
  await svc.kickParticipant(input('fan-2'));
  assert.deepEqual(removed, ['fan-2']);
  assert.equal(svc.isBanned('room-1', 'fan-2'), false);
});

test('mute/unmute and deafen/undeafen toggle state', async () => {
  const muted: Array<[string, boolean]> = [];
  const rtc = {
    removeParticipant: async () => undefined,
    setParticipantMuted: async (_r: string, u: string, m: boolean) => void muted.push([u, m]),
  };
  const svc = new RoomModerationService(undefined, undefined, rtc as any);

  await svc.muteParticipant(input('fan-3'));
  assert.equal(svc.isMuted('room-1', 'fan-3'), true);
  await svc.deafenParticipant(input('fan-3'));
  assert.equal(svc.isDeafened('room-1', 'fan-3'), true);

  await svc.unmuteParticipant(input('fan-3'));
  await svc.undeafenParticipant(input('fan-3'));
  assert.equal(svc.isMuted('room-1', 'fan-3'), false);
  assert.equal(svc.isDeafened('room-1', 'fan-3'), false);
  assert.deepEqual(muted, [['fan-3', true], ['fan-3', false]]);
});

test('deafen/undeafen revokes and restores LiveKit subscribe permission', async () => {
  const deafened: Array<[string, boolean]> = [];
  const rtc = {
    removeParticipant: async () => undefined,
    setParticipantMuted: async () => undefined,
    setParticipantDeafened: async (_r: string, u: string, d: boolean) => void deafened.push([u, d]),
  };
  const svc = new RoomModerationService(undefined, undefined, rtc as any);

  await svc.deafenParticipant(input('fan-9'));
  await svc.undeafenParticipant(input('fan-9'));

  assert.deepEqual(deafened, [['fan-9', true], ['fan-9', false]]);
});

test('ban clears any prior mute/deafen for the user', async () => {
  const svc = new RoomModerationService();
  await svc.muteParticipant(input('fan-4'));
  await svc.deafenParticipant(input('fan-4'));
  await svc.banParticipant(input('fan-4'));
  const state = svc.getState('room-1');
  assert.deepEqual(state.banned, ['fan-4']);
  assert.equal(state.muted.includes('fan-4'), false);
  assert.equal(state.deafened.includes('fan-4'), false);
});
