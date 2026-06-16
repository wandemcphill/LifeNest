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
  if (request.includes('notifications/notification.service')) {
    return { NotificationService: class NotificationService {} };
  }
  return originalLoad(request, parent, isMain);
};

const { LiveKitRoomAdminService } = require('../src/modules/livekit/services/livekit-room-admin.service') as typeof import('../src/modules/livekit/services/livekit-room-admin.service');
const { StageService } = require('../src/modules/rooms/stage.service') as typeof import('../src/modules/rooms/stage.service');

function adminWithFetch() {
  const calls: any[] = [];
  process.env.LIVEKIT_API_KEY = 'key';
  process.env.LIVEKIT_API_SECRET = 'secret';
  process.env.LIVEKIT_WS_URL = 'wss://lk.test';
  const fetchImpl = async (url: string, init: any) => {
    calls.push({ url, body: JSON.parse(init.body), auth: init.headers.Authorization });
    return { ok: true, status: 200, async text() { return ''; } };
  };
  return { admin: new LiveKitRoomAdminService(fetchImpl as any), calls };
}

test('UpdateParticipant posts permissions to LiveKit twirp with admin JWT', async () => {
  const { admin, calls } = adminWithFetch();
  await admin.updateParticipant('room-1', 'user-1', { canPublish: true, canSubscribe: true, canPublishData: false });
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/twirp\/livekit\.RoomService\/UpdateParticipant$/);
  assert.equal(calls[0].body.room, 'room-1');
  assert.equal(calls[0].body.identity, 'user-1');
  assert.deepEqual(calls[0].body.permission, { can_publish: true, can_subscribe: true, can_publish_data: false });
  assert.match(calls[0].auth, /^Bearer /);
});

test('RemoveParticipant calls the twirp endpoint', async () => {
  const { admin, calls } = adminWithFetch();
  await admin.removeParticipant('room-1', 'user-9');
  assert.match(calls[0].url, /RemoveParticipant$/);
  assert.deepEqual(calls[0].body, { room: 'room-1', identity: 'user-9' });
});

test('deafen revokes subscribe permission on the live session', async () => {
  const { admin, calls } = adminWithFetch();
  await admin.setParticipantDeafened('room-1', 'user-5', true);
  assert.match(calls[0].url, /UpdateParticipant$/);
  assert.deepEqual(calls[0].body.permission, { can_subscribe: false });
});

test('audience mode revokes publish but keeps subscribe', async () => {
  const { admin, calls } = adminWithFetch();
  await admin.setAudienceMode('room-1', 'user-6', true);
  assert.deepEqual(calls[0].body.permission, {
    can_publish: false,
    can_subscribe: true,
    can_publish_data: false,
  });
});

test('promoting out of audience mode restores publish', async () => {
  const { admin, calls } = adminWithFetch();
  await admin.setAudienceMode('room-1', 'user-6', false);
  assert.deepEqual(calls[0].body.permission, {
    can_publish: true,
    can_subscribe: true,
    can_publish_data: true,
  });
});

test('promote grants SPEAKER publish rights; demote returns to AUDIENCE', async () => {
  const updates: any[] = [];
  const rtc = {
    updateParticipant: async (_r: string, u: string, p: any) => void updates.push({ u, p }),
    setParticipantMuted: async () => undefined,
  } as any;
  const stage = new StageService(rtc);

  const promoted = await stage.promote({ roomId: 'room-1', userId: 'fan-1', actorId: 'host-1' });
  assert.equal(promoted, 'SPEAKER');
  assert.equal(stage.getRole('room-1', 'fan-1'), 'SPEAKER');
  assert.deepEqual(updates[0].p, { canPublish: true, canSubscribe: true, canPublishData: true });

  const demoted = await stage.demote({ roomId: 'room-1', userId: 'fan-1', actorId: 'host-1' });
  assert.equal(demoted, 'AUDIENCE');
  assert.deepEqual(updates[1].p, { canPublish: false, canSubscribe: true, canPublishData: false });
});

test('assignRole supports HOST/MODERATOR and lists roles per room', async () => {
  const stage = new StageService();
  await stage.assignRole({ roomId: 'room-1', userId: 'host-1', role: 'HOST' });
  await stage.assignRole({ roomId: 'room-1', userId: 'mod-1', role: 'MODERATOR' });
  const roles = stage.listRoles('room-1').sort((a, b) => a.userId.localeCompare(b.userId));
  assert.deepEqual(roles, [
    { userId: 'host-1', role: 'HOST' },
    { userId: 'mod-1', role: 'MODERATOR' },
  ]);
});

test('stage setAudienceOnly applies audience mode to the live session', async () => {
  const calls: any[] = [];
  const rtc = {
    updateParticipant: async () => undefined,
    setParticipantMuted: async () => undefined,
    setAudienceMode: async (r: string, u: string, a: boolean) => void calls.push({ r, u, a }),
  } as any;
  const stage = new StageService(rtc);
  await stage.setAudienceOnly({ roomId: 'room-1', userId: 'fan-1', audienceOnly: true, actorId: 'host-1' });
  assert.deepEqual(calls, [{ r: 'room-1', u: 'fan-1', a: true }]);
});

test('raise hand creates a request and is idempotent while pending', async () => {
  const stage = new StageService();
  const first = await stage.raiseHand({ roomId: 'room-1', userId: 'fan-1' });
  const second = await stage.raiseHand({ roomId: 'room-1', userId: 'fan-1' });
  assert.equal(first.id, second.id);
  assert.equal(first.status, 'requested');
  assert.equal(stage.listRequests('room-1', 'requested').length, 1);
});

test('approving a raised hand promotes the user to speaker (canPublish)', async () => {
  const updates: any[] = [];
  const rtc = { updateParticipant: async (r: string, u: string, p: any) => void updates.push({ r, u, p }), setParticipantMuted: async () => undefined } as any;
  const stage = new StageService(rtc);
  const req = await stage.raiseHand({ roomId: 'room-1', userId: 'fan-1' });
  const approved = await stage.approveRequest(req.id, 'host-1');
  assert.equal(approved.status, 'approved');
  assert.equal(approved.decidedBy, 'host-1');
  assert.deepEqual(updates[0].p, { canPublish: true, canPublishData: true });
});

test('removeFromStage revokes publish and cancels the approval', async () => {
  const updates: any[] = [];
  const rtc = { updateParticipant: async (r: string, u: string, p: any) => void updates.push(p), setParticipantMuted: async () => undefined } as any;
  const stage = new StageService(rtc);
  const req = await stage.raiseHand({ roomId: 'room-1', userId: 'fan-1' });
  await stage.approveRequest(req.id, 'host-1');
  await stage.removeFromStage({ roomId: 'room-1', userId: 'fan-1', decidedBy: 'host-1' });
  assert.deepEqual(updates[updates.length - 1], { canPublish: false });
});

test('private conversation enables the pair and mutes everyone else', async () => {
  const updates: any[] = [];
  const rtc = { updateParticipant: async (r: string, u: string, p: any) => void updates.push({ u, p }), setParticipantMuted: async () => undefined } as any;
  const stage = new StageService(rtc);
  await stage.startPrivateConversation({
    roomId: 'room-1',
    creatorId: 'host-1',
    participantId: 'fan-1',
    otherParticipantIds: ['fan-2', 'fan-3', 'host-1'],
  });
  const state = stage.getPrivateConversation('room-1');
  assert.equal(state?.participantId, 'fan-1');
  // host-1 + fan-1 enabled, fan-2 + fan-3 muted (host-1 in others list is skipped)
  const muted = updates.filter((u) => u.p.canPublish === false).map((u) => u.u);
  assert.deepEqual(muted.sort(), ['fan-2', 'fan-3']);

  await stage.endPrivateConversation({ roomId: 'room-1', creatorId: 'host-1', restoreParticipantIds: ['fan-2', 'fan-3'] });
  assert.equal(stage.getPrivateConversation('room-1'), undefined);
});
