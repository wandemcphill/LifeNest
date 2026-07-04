import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const decoratorFactory = () => () => undefined;
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;
const nestCommonStub = createNestCommonStub();
const nestWebsocketsStub = {
  ConnectedSocket: decoratorFactory,
  MessageBody: decoratorFactory,
  SubscribeMessage: decoratorFactory,
  WebSocketGateway: decoratorFactory,
  WebSocketServer: decoratorFactory,
};
const nestJwtStub = {
  JwtModule: { register: () => ({}) },
  JwtService: class TestJwtService {},
};
class TestRedis {
  connect() { return Promise.resolve(); }
  on() { return this; }
  publish() { return Promise.resolve(1); }
  quit() { return Promise.resolve(); }
  subscribe() { return Promise.resolve(1); }
}

moduleWithLoad._load = function loadWithStage4Stubs(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }

  if (request === '@nestjs/websockets') {
    return nestWebsocketsStub;
  }

  if (request === '../realtime') {
    return {
      RealtimeEventService: class TestRealtimeEventService {
        publish() { return undefined; }
      },
    };
  }

  if (request === '@nestjs/jwt') {
    return nestJwtStub;
  }

  if (request === 'ioredis') {
    return TestRedis;
  }

  return originalLoad(request, parent, isMain);
};

const { ReplayProcessingQueue } = require('../src/queues/replay-processing.queue') as typeof import(
  '../src/queues/replay-processing.queue'
);
const { ReplayService } = require('../src/modules/replays/replay.service') as typeof import(
  '../src/modules/replays/replay.service'
);
const { ReplaysController } = require('../src/modules/replays/replays.controller') as typeof import(
  '../src/modules/replays/replays.controller'
);
const { RoomService } = require('../src/modules/rooms/room.service') as typeof import(
  '../src/modules/rooms/room.service'
);
const { RoomsController } = require('../src/modules/rooms/controllers/rooms.controller') as typeof import(
  '../src/modules/rooms/controllers/rooms.controller'
);
const { ConsultationService } = require('../src/modules/consultations/consultation.service') as typeof import(
  '../src/modules/consultations/consultation.service'
);
const { ConsultationsController } = require('../src/modules/consultations/consultations.controller') as typeof import(
  '../src/modules/consultations/consultations.controller'
);

function user(id: string, role = 'user') {
  return {
    id,
    email: `${id}@example.test`,
    role,
    verified: true,
  };
}

test('room replay routes require room participant access and standalone replay routes do not leak room replays', async () => {
  const replayQueue = new ReplayProcessingQueue();
  const replayService = new ReplayService(replayQueue);
  const roomService = new RoomService(undefined, replayService);
  const roomsController = new RoomsController(roomService, replayService);
  const replaysController = new ReplaysController(
    replayService,
    replayQueue,
    { processReplay: (id: string) => replayService.processReplay(id) } as any,
  );
  const provider = user('provider-stage4-room', 'doctor') as any;
  const patient = user('patient-stage4-room') as any;
  const stranger = user('stranger-stage4-room') as any;
  const admin = user('admin-stage4-room', 'admin') as any;

  const room = await roomService.createHealthcareRoom({
    id: 'room-stage4-access',
    roomType: 'consultation',
    patientId: patient.id,
    providerId: provider.id,
    providerVerificationStatus: 'verified',
    scheduledFor: '2026-06-08T10:00:00.000Z',
  }) as any;

  const saved = await roomsController.saveRoomReplay(
    room.id,
    { title: 'Provider recording' },
    provider,
  ) as any;

  assert.equal(saved.roomId, room.id);
  assert.equal(saved.creatorId, provider.id);
  assert.equal((await roomsController.getRoomReplays(room.id, patient) as any).length, 1);
  await assert.rejects(
    () => roomsController.getRoomReplays(room.id, stranger),
    /access|participant/i,
  );
  await assert.rejects(
    () => roomsController.processRoomReplay(room.id, saved.id, stranger),
    /access|participant/i,
  );

  assert.deepEqual(replaysController.list(undefined, stranger) as any, []);
  assert.throws(
    () =>
      replaysController.save(
        { roomId: room.id, creatorId: stranger.id, title: 'Spoofed replay' },
        stranger,
      ),
    /room participant|replay writes/i,
  );

  const processed = replaysController.process(saved.id, provider) as any;
  assert.equal(processed.status, 'ready');
  assert.equal((replaysController.list(room.id, admin) as any).length, 1);
  assert.equal((replaysController.archive(saved.id, admin) as any).status, 'archived');
});

test('legacy consultation listing, detail, and lifecycle are scoped to patient, provider, or security role', async () => {
  const consultations = new ConsultationService();
  const controller = new ConsultationsController(consultations);
  const patientA = user('patient-stage4-a') as any;
  const providerA = user('provider-stage4-a', 'doctor') as any;
  const patientB = user('patient-stage4-b') as any;
  const providerB = user('provider-stage4-b', 'doctor') as any;
  const stranger = user('stranger-stage4-consult') as any;
  const admin = user('admin-stage4-consult', 'admin') as any;

  const bookingA = await controller.book(
    {
      patientId: patientA.id,
      professionalId: providerA.id,
      scheduledFor: '2026-06-08T11:00:00.000Z',
      durationMinutes: 30,
    },
    patientA,
  ) as any;
  const bookingB = await controller.book(
    {
      patientId: patientB.id,
      professionalId: providerB.id,
      scheduledFor: '2026-06-08T12:00:00.000Z',
      durationMinutes: 30,
    },
    patientB,
  ) as any;

  assert.deepEqual(
    (controller.list(undefined, undefined, providerA) as any).map((item: any) => item.id),
    [bookingA.id],
  );
  assert.deepEqual(
    (controller.list(undefined, undefined, patientB) as any).map((item: any) => item.id),
    [bookingB.id],
  );
  assert.equal((controller.list(undefined, undefined, admin) as any).length, 2);
  await assert.rejects(() => controller.get(bookingA.id, stranger), /access/i);
  assert.equal(((await controller.get(bookingA.id, providerA)) as any).id, bookingA.id);
  assert.equal(((await controller.get(bookingA.id, admin)) as any).id, bookingA.id);

  await assert.rejects(() => controller.start(bookingA.id, {}, stranger), /access|provider/i);
  await assert.rejects(() => controller.start(bookingA.id, {}, patientA), /provider/i);
  assert.equal(((await controller.confirm(bookingA.id, {}, providerA)) as any).status, 'confirmed');
  assert.equal(((await controller.start(bookingA.id, {}, admin)) as any).status, 'live');
});
