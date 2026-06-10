import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import Module = require('node:module');
import test from 'node:test';

class TestBadRequestException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'BadRequestException';
  }
}

class TestConflictException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ConflictException';
  }
}

class TestForbiddenException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ForbiddenException';
  }
}

class TestNotFoundException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'NotFoundException';
  }
}

class TestUnauthorizedException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'UnauthorizedException';
  }
}

class TestServiceUnavailableException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ServiceUnavailableException';
  }
}

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  // eslint-disable-next-line @typescript-eslint/no-extraneous-class
  Logger: class TestLogger { constructor(_ctx?: string) {} debug(..._: unknown[]): void {} error(..._: unknown[]): void {} log(..._: unknown[]): void {} verbose(..._: unknown[]): void {} warn(..._: unknown[]): void {} },
  mixin: <T>(cls: T): T => cls,

  Global: () => () => undefined,
  Inject: () => () => undefined,
  Module: () => () => undefined,
  SetMetadata: () => () => undefined,
  BadRequestException: TestBadRequestException,
  Body: decoratorFactory,
  ConflictException: TestConflictException,
  Controller: decoratorFactory,
  createParamDecorator: () => decoratorFactory,
  ForbiddenException: TestForbiddenException,
  Get: decoratorFactory,
  Injectable: decoratorFactory,
  NotFoundException: TestNotFoundException,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Post: decoratorFactory,
  Query: decoratorFactory,
  ServiceUnavailableException: TestServiceUnavailableException,
  UnauthorizedException: TestUnauthorizedException,
};
const nestJwtStub = {
  JwtModule: { register: () => ({}) },
  JwtService: class TestJwtService {},
};
const nestWebsocketsStub = {
  ConnectedSocket: decoratorFactory,
  MessageBody: decoratorFactory,
  SubscribeMessage: decoratorFactory,
  WebSocketGateway: decoratorFactory,
  WebSocketServer: decoratorFactory,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

const nestCommonStubProxy = createNestCommonStub(nestCommonStub);

moduleWithLoad._load = function loadWithNestCommonStub(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStubProxy;
  }

  if (request === '@nestjs/jwt') {
    return nestJwtStub;
  }

  if (request === '@nestjs/websockets') {
    return nestWebsocketsStub;
  }

  return originalLoad(request, parent, isMain);
};

const { RoomService } = require('../src/modules/rooms/room.service') as typeof import(
  '../src/modules/rooms/room.service'
);
const { RoomsController } = require('../src/modules/rooms/controllers/rooms.controller') as typeof import(
  '../src/modules/rooms/controllers/rooms.controller'
);
const { RoomsGateway } = require('../src/modules/rooms/gateways/rooms.gateway') as typeof import(
  '../src/modules/rooms/gateways/rooms.gateway'
);
const { LiveKitTokenService } = require('../src/modules/livekit/services/livekit-token.service') as typeof import(
  '../src/modules/livekit/services/livekit-token.service'
);

type HealthcareRoomService = {
  createHealthcareRoom(input: Record<string, unknown>): any;
  updateHealthcareRoom(roomId: string, input: Record<string, unknown>): any;
  transitionHealthcareRoomLifecycle(
    roomId: string,
    input: Record<string, unknown>,
  ): any;
  recordHealthcareRoomConsent(
    roomId: string,
    input: Record<string, unknown>,
  ): any;
  enterHealthcareRoom(roomId: string, input: Record<string, unknown>): any;
  createHealthcareRoomMessage(
    roomId: string,
    input: Record<string, unknown>,
  ): any;
  listHealthcareRoomHistory(
    roomId: string,
    input: Record<string, unknown>,
  ): any;
  reportHealthcareRoomModerationIssue(
    roomId: string,
    input: Record<string, unknown>,
  ): any;
  createRoomMediaToken(roomId: string, input: Record<string, unknown>): any;
  startRecording(roomId: string, input: Record<string, unknown>): any;
  stopRecording(roomId: string, input: Record<string, unknown>): any;
  mutateHealthcareRoomClientState(
    roomId: string,
    input: Record<string, unknown>,
  ): any;
  getHealthcareRoom(roomId: string, input?: Record<string, unknown>): any;
};

function createHealthcareRooms() {
  return new RoomService() as unknown as HealthcareRoomService;
}

function requireMethod<T extends keyof HealthcareRoomService>(
  service: HealthcareRoomService,
  methodName: T,
) {
  assert.equal(
    typeof service[methodName],
    'function',
    `RoomService.${methodName} is expected for healthcare room hardening.`,
  );

  return service[methodName].bind(service) as HealthcareRoomService[T];
}

function createConsultationRoom(
  service: HealthcareRoomService,
  overrides: Record<string, unknown> = {},
) {
  const createHealthcareRoom = requireMethod(service, 'createHealthcareRoom');

  return createHealthcareRoom({
    title: 'Follow-up consultation',
    roomType: 'consultation',
    patientId: 'patient-room-hardening',
    providerId: 'provider-room-hardening',
    providerVerificationStatus: 'verified',
    status: 'scheduled',
    scheduledFor: '2026-06-02T10:00:00.000Z',
    ...overrides,
  });
}

test('healthcare room type is immutable after creation', async () => {
  const service = createHealthcareRooms();
  const updateHealthcareRoom = requireMethod(service, 'updateHealthcareRoom');
  const getHealthcareRoom = requireMethod(service, 'getHealthcareRoom');
  const room = await createConsultationRoom(service);

  assert.equal(room.roomType, 'consultation');
  await assert.rejects(
    async () =>
      updateHealthcareRoom(room.id, {
        actorId: 'provider-room-hardening',
        roomType: 'support',
      }),
    /room type|immutable/i,
  );

  const persisted = await getHealthcareRoom(room.id, {
    actorId: 'provider-room-hardening',
  });
  assert.equal(persisted.roomType, 'consultation');
});

test('healthcare room lifecycle allows only scheduled to waiting to active to ended', async () => {
  const service = createHealthcareRooms();
  const transitionHealthcareRoomLifecycle = requireMethod(
    service,
    'transitionHealthcareRoomLifecycle',
  );
  const room = await createConsultationRoom(service);

  const waiting = await transitionHealthcareRoomLifecycle(room.id, {
    actorId: 'provider-room-hardening',
    nextStatus: 'waiting',
    expectedStatus: 'scheduled',
  });
  assert.equal(waiting.status, 'waiting');

  const active = await transitionHealthcareRoomLifecycle(room.id, {
    actorId: 'provider-room-hardening',
    nextStatus: 'active',
    expectedStatus: 'waiting',
  });
  assert.equal(active.status, 'active');

  const ended = await transitionHealthcareRoomLifecycle(room.id, {
    actorId: 'provider-room-hardening',
    nextStatus: 'ended',
    expectedStatus: 'active',
  });
  assert.equal(ended.status, 'ended');

  await assert.rejects(
    async () =>
      transitionHealthcareRoomLifecycle(room.id, {
        actorId: 'provider-room-hardening',
        nextStatus: 'active',
        expectedStatus: 'ended',
      }),
    /lifecycle|transition|terminal|ended/i,
  );
});

test('recording consent is required before patient enters a consultation room', async () => {
  const service = createHealthcareRooms();
  const enterHealthcareRoom = requireMethod(service, 'enterHealthcareRoom');
  const recordHealthcareRoomConsent = requireMethod(
    service,
    'recordHealthcareRoomConsent',
  );
  const room = await createConsultationRoom(service, {
    recordingEnabled: true,
    recordingConsentRequired: true,
  });

  await assert.rejects(
    async () =>
      enterHealthcareRoom(room.id, {
        actorId: 'patient-room-hardening',
        actorRole: 'patient',
      }),
    /consent|recording/i,
  );

  const consent = await recordHealthcareRoomConsent(room.id, {
    actorId: 'patient-room-hardening',
    actorRole: 'patient',
    consentType: 'consultation_entry',
    granted: true,
    policyVersion: 'rooms-entry-consent-2026-06',
  });
  assert.equal(consent.granted, true);

  const recordingConsent = await recordHealthcareRoomConsent(room.id, {
    actorId: 'patient-room-hardening',
    actorRole: 'patient',
    consentType: 'recording',
    granted: true,
    policyVersion: 'rooms-recording-consent-2026-06',
  });
  assert.equal(recordingConsent.granted, true);
  assert.equal(recordingConsent.actorId, 'patient-room-hardening');

  const entry = await enterHealthcareRoom(room.id, {
    actorId: 'patient-room-hardening',
    actorRole: 'patient',
  });
  assert.equal(entry.room.id, room.id);
  assert.equal(entry.room.roomType, 'consultation');
});

test('healthcare room APIs deny non-participant access and mutation', async () => {
  const service = createHealthcareRooms();
  const enterHealthcareRoom = requireMethod(service, 'enterHealthcareRoom');
  const createHealthcareRoomMessage = requireMethod(
    service,
    'createHealthcareRoomMessage',
  );
  const listHealthcareRoomHistory = requireMethod(
    service,
    'listHealthcareRoomHistory',
  );
  const room = await createConsultationRoom(service);

  await assert.rejects(
    async () =>
      enterHealthcareRoom(room.id, {
        actorId: 'patient-stranger',
        actorRole: 'patient',
      }),
    TestForbiddenException,
  );
  await assert.rejects(
    async () =>
      createHealthcareRoomMessage(room.id, {
        actorId: 'patient-stranger',
        body: 'I should not be able to write into this room.',
      }),
    TestForbiddenException,
  );
  await assert.rejects(
    async () =>
      listHealthcareRoomHistory(room.id, {
        actorId: 'patient-stranger',
      }),
    TestForbiddenException,
  );
});

test('healthcare room moderation reports preserve source lineage', async () => {
  const service = createHealthcareRooms();
  const createHealthcareRoomMessage = requireMethod(
    service,
    'createHealthcareRoomMessage',
  );
  const reportHealthcareRoomModerationIssue = requireMethod(
    service,
    'reportHealthcareRoomModerationIssue',
  );
  const room = await createConsultationRoom(service);

  const message = await createHealthcareRoomMessage(room.id, {
    actorId: 'provider-room-hardening',
    body: 'This message should retain room moderation lineage.',
  });
  const report = await reportHealthcareRoomModerationIssue(room.id, {
    reporterId: 'patient-room-hardening',
    reportedActorId: 'provider-room-hardening',
    reportedMessageId: message.id,
    reason: 'room_safety_review',
    source: 'consultation_chat',
  });

  assert.equal(report.roomId, room.id);
  assert.equal(report.roomType, 'consultation');
  assert.equal(report.reporterId, 'patient-room-hardening');
  assert.equal(report.reportedActorId, 'provider-room-hardening');
  assert.equal(report.reportedMessageId, message.id);
  assert.equal(report.lineage.parentEntityType, 'room_message');
  assert.equal(report.lineage.parentEntityId, message.id);
  assert.equal(report.lineage.roomId, room.id);
  assert.equal(report.lineage.consultationId, room.consultationId);
});

test('healthcare room client mutations reject stale expected versions', async () => {
  const service = createHealthcareRooms();
  const mutateHealthcareRoomClientState = requireMethod(
    service,
    'mutateHealthcareRoomClientState',
  );
  const room = await createConsultationRoom(service);

  assert.equal(typeof room.version, 'number');
  const updated = await mutateHealthcareRoomClientState(room.id, {
    actorId: 'patient-room-hardening',
    expectedVersion: room.version,
    mutation: {
      patientNotesDraft: 'Symptoms worsened after walking upstairs.',
    },
  });
  assert.equal(updated.version, room.version + 1);
  assert.equal(
    updated.patientState.patientNotesDraft,
    'Symptoms worsened after walking upstairs.',
  );

  await assert.rejects(
    async () =>
      mutateHealthcareRoomClientState(room.id, {
        actorId: 'patient-room-hardening',
        expectedVersion: room.version,
        mutation: {
          patientNotesDraft: 'Stale write should not win.',
        },
      }),
    /stale|version|conflict/i,
  );
});

test('new healthcare room responses do not expose legacy Vively runtime copy', async () => {
  const service = createHealthcareRooms();
  const getHealthcareRoom = requireMethod(service, 'getHealthcareRoom');
  const enterHealthcareRoom = requireMethod(service, 'enterHealthcareRoom');
  const room = await createConsultationRoom(service, {
    title: 'Healthcare room copy check',
  });

  await requireMethod(service, 'recordHealthcareRoomConsent')(room.id, {
    actorId: 'patient-room-hardening',
    actorRole: 'patient',
    consentType: 'consultation_entry',
    granted: true,
    policyVersion: 'rooms-entry-consent-2026-06',
  });

  const response = await getHealthcareRoom(room.id, {
    actorId: 'patient-room-hardening',
  });
  const entry = await enterHealthcareRoom(room.id, {
    actorId: 'patient-room-hardening',
    actorRole: 'patient',
  });
  const serialized = JSON.stringify({ response, entry });

  assert.doesNotMatch(serialized, /Vively/);
  assert.doesNotMatch(serialized, /vively/);
  assert.equal(response.platform, undefined);
  assert.equal(entry.room.platform, undefined);
});

test('healthcare rooms fail closed without durable storage in production runtime', async () => {
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  try {
    const service = createHealthcareRooms();
    const getHealthcareRoom = requireMethod(service, 'getHealthcareRoom');
    const createHealthcareRoom = requireMethod(service, 'createHealthcareRoom');

    await assert.rejects(
      async () =>
        getHealthcareRoom('lifenest-consultation-room', {
          actorId: 'patient-lifenest-001',
        }),
      TestServiceUnavailableException,
    );

    await assert.rejects(
      async () =>
        createHealthcareRoom({
          roomType: 'consultation',
          patientId: 'patient-room-hardening',
          providerId: 'provider-room-hardening',
          providerVerificationStatus: 'verified',
        }),
      TestServiceUnavailableException,
    );
  } finally {
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
  }
});

test('rooms controller prefers authenticated current user over supplied actor ids', async () => {
  let receivedInput: any;
  const controller = new RoomsController(
    {
      joinRoom: (_roomId: string, input: any) => {
        receivedInput = input;
        return { ok: true };
      },
    } as any,
    {} as any,
  );

  await controller.joinRoom(
    'room-controller-auth',
    {
      actorId: 'provider-spoofed',
      userId: 'provider-spoofed',
      actorRole: 'doctor',
    },
    {
      id: 'patient-current-user',
      email: 'patient@example.test',
      role: 'user',
      verified: true,
    },
  );

  assert.equal(receivedInput.actorId, 'patient-current-user');
  assert.equal(receivedInput.userId, 'patient-current-user');
  assert.equal(receivedInput.actorRole, 'user');
  assert.equal(receivedInput.currentUser.id, 'patient-current-user');
});

test('rooms websocket operations require active JWT session and bind socket user', async () => {
  const missingAuthGateway = new RoomsGateway(
    {
      joinRoom: () => ({ ok: true }),
    } as any,
    {
      verifyAsync: async () => {
        throw new Error('should not verify without a token');
      },
    } as any,
    {} as any,
  );

  await assert.rejects(
    async () =>
      missingAuthGateway.joinRoom(
        { roomId: 'room-websocket-auth' },
        {
          data: {},
          handshake: { auth: {}, headers: {}, query: {} },
        } as any,
      ),
    TestUnauthorizedException,
  );

  let receivedInput: any;
  const joinedRooms: string[] = [];
  const socket: any = {
    data: {},
    handshake: {
      auth: { token: 'Bearer valid-room-token' },
      headers: {},
      query: {},
    },
    join: (room: string) => {
      joinedRooms.push(room);
    },
  };
  const gateway = new RoomsGateway(
    {
      joinRoom: (_roomId: string, input: any) => {
        receivedInput = input;
        return { ok: true };
      },
    } as any,
    {
      verifyAsync: async (token: string) => {
        assert.equal(token, 'valid-room-token');
        return { sub: 'patient-socket-user', sid: 'session-socket-user' };
      },
    } as any,
    {
      user: {
        findUnique: async () => ({
          id: 'patient-socket-user',
          email: 'patient-socket@example.test',
          role: 'user',
          isVerified: true,
        }),
      },
      refreshToken: {
        findUnique: async () => ({
          id: 'session-socket-user',
          userId: 'patient-socket-user',
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
        }),
      },
      deviceSession: {
        findUnique: async () => undefined,
      },
    } as any,
  );

  await gateway.joinRoom(
    {
      roomId: 'room-websocket-auth',
      actorId: 'provider-spoofed',
      userId: 'provider-spoofed',
      actorRole: 'doctor',
    },
    socket,
  );

  assert.equal(receivedInput.actorId, 'patient-socket-user');
  assert.equal(receivedInput.userId, 'patient-socket-user');
  assert.equal(receivedInput.actorRole, 'user');
  assert.equal(receivedInput.currentUser.id, 'patient-socket-user');
  assert.equal(socket.data.currentUser.id, 'patient-socket-user');
  assert.deepEqual(joinedRooms, ['room:room-websocket-auth']);
});

test('secure room media token service fails closed without LiveKit configuration', async () => {
  await withLiveKitEnv(undefined, () => {
    const service = new LiveKitTokenService();

    assert.throws(
      () => service.generateRtcToken('room-secure-media', 'patient-media', 'patient'),
      TestServiceUnavailableException,
    );
  });
});

test('secure room media token service mints signed LiveKit grants without fake social permissions', async () => {
  await withLiveKitEnv(
    {
      LIVEKIT_API_KEY: 'test-livekit-key',
      LIVEKIT_API_SECRET: 'test-livekit-secret',
      LIVEKIT_WS_URL: 'wss://livekit.lifenest.test',
      LIFENEST_RTC_TOKEN_TTL_SECONDS: '600',
    },
    () => {
      const service = new LiveKitTokenService();
      const grant = service.generateRtcToken(
        'healthcare-room-media',
        'provider-media',
        'provider',
      );

      assert.equal(grant.provider, 'livekit');
      assert.equal(grant.platform, 'LifeNest');
      assert.equal(grant.serverUrl, 'wss://livekit.lifenest.test');
      assert.equal(grant.permissions.canPublishAudio, true);
      assert.equal(grant.permissions.canPublishVideo, true);
      assert.equal(grant.permissions.canSubscribe, true);
      assert.equal(grant.permissions.canChat, false);
      assert.equal(grant.permissions.canTip, false);
      assert.equal(grant.readiness.fakeToken, false);
      assert.doesNotMatch(grant.token, /^legacy-rtc-/i);
      assert.doesNotMatch(JSON.stringify(grant), /Vively/);

      const claims = verifyLiveKitJwt(grant.token, 'test-livekit-secret');
      assert.equal(claims.iss, 'test-livekit-key');
      assert.equal(claims.sub, 'provider-media');
      assert.equal(claims.video.roomJoin, true);
      assert.equal(claims.video.room, 'healthcare-room-media');
      assert.equal(claims.video.canPublish, true);
      assert.equal(claims.video.canSubscribe, true);
    },
  );
});

test('healthcare room media tokens require participant access and ready lifecycle', async () => {
  await withLiveKitEnv(
    {
      LIVEKIT_API_KEY: 'test-livekit-key',
      LIVEKIT_API_SECRET: 'test-livekit-secret',
      LIVEKIT_WS_URL: 'wss://livekit.lifenest.test',
    },
    async () => {
      const service = new RoomService(
        undefined,
        undefined,
        undefined,
        new LiveKitTokenService(),
      ) as unknown as HealthcareRoomService;
      const createRoomMediaToken = requireMethod(service, 'createRoomMediaToken');
      const transitionHealthcareRoomLifecycle = requireMethod(
        service,
        'transitionHealthcareRoomLifecycle',
      );
      const room = await createConsultationRoom(service);

      await assert.rejects(
        async () =>
          createRoomMediaToken(room.id, {
            actorId: 'provider-room-hardening',
            role: 'provider',
          }),
        /ready|entry|media/i,
      );

      await transitionHealthcareRoomLifecycle(room.id, {
        actorId: 'provider-room-hardening',
        nextStatus: 'waiting',
        expectedStatus: 'scheduled',
      });

      await assert.rejects(
        async () =>
          createRoomMediaToken(room.id, {
            actorId: 'patient-stranger',
            role: 'patient',
          }),
        TestForbiddenException,
      );

      const grant = await createRoomMediaToken(room.id, {
        actorId: 'provider-room-hardening',
        role: 'provider',
      });

      assert.equal(grant.provider, 'livekit');
      assert.equal(grant.roomName, `healthcare-room-${room.id}`);
      assert.equal(grant.participantIdentity, 'provider-room-hardening');
      assert.equal(grant.permissions.canTip, false);
      assert.equal(grant.permissions.canChat, false);
      assert.doesNotMatch(JSON.stringify(grant), /Vively/);
    },
  );
});

test('healthcare room recording stop creates replay lineage', async () => {
  const service = createHealthcareRooms();
  const recordHealthcareRoomConsent = requireMethod(
    service,
    'recordHealthcareRoomConsent',
  );
  const startRecording = requireMethod(service, 'startRecording');
  const stopRecording = requireMethod(service, 'stopRecording');
  const room = await createConsultationRoom(service, {
    recordingEnabled: true,
    recordingConsentRequired: true,
  });

  for (const [actorId, role] of [
    ['patient-room-hardening', 'patient'],
    ['provider-room-hardening', 'provider'],
  ]) {
    await recordHealthcareRoomConsent(room.id, {
      actorId,
      actorRole: role,
      consentType: 'recording',
      granted: true,
      policyVersion: 'rooms-recording-consent-2026-06',
    });
  }

  const started = await startRecording(room.id, {
    actorId: 'provider-room-hardening',
    role: 'provider',
  });
  assert.equal(started.event, 'recording:started');
  assert.match(started.recording.id, /^recording-/);
  assert.equal(started.activeRecordingId, started.recording.id);

  const stopped = await stopRecording(room.id, {
    actorId: 'provider-room-hardening',
    role: 'provider',
    recordingId: started.recording.id,
  });

  assert.equal(stopped.event, 'recording:stopped');
  assert.equal(stopped.recording.id, started.recording.id);
  assert.equal(stopped.recording.status, 'stopped');
  assert.equal(stopped.recording.replayId, stopped.replay.id);
  assert.equal(stopped.recording.replayJobId, stopped.replay.jobId);
  assert.equal(stopped.replay.roomId, room.id);
  assert.equal(stopped.replay.recordingId, started.recording.id);
  assert.equal(stopped.replay.sourceType, 'local_recording');
  assert.doesNotMatch(JSON.stringify(stopped), /Vively/);
});

function verifyLiveKitJwt(token: string, secret: string): any {
  const [header, payload, signature] = token.split('.');
  assert.ok(header);
  assert.ok(payload);
  assert.ok(signature);
  const expected = createHmac('sha256', secret)
    .update(`${header}.${payload}`)
    .digest('base64url');
  assert.equal(signature, expected);

  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
}

async function withLiveKitEnv<T>(
  values: Record<string, string> | undefined,
  callback: () => T | Promise<T>,
): Promise<T> {
  const keys = [
    'LIVEKIT_API_KEY',
    'LIVEKIT_API_SECRET',
    'LIVEKIT_WS_URL',
    'LIFENEST_RTC_TOKEN_TTL_SECONDS',
  ];
  const previous = new Map<string, string | undefined>();
  for (const key of keys) {
    previous.set(key, process.env[key]);
    delete process.env[key];
  }

  if (values) {
    for (const [key, value] of Object.entries(values)) {
      process.env[key] = value;
    }
  }

  try {
    return await callback();
  } finally {
    for (const key of keys) {
      const value = previous.get(key);
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}
