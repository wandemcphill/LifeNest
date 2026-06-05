import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestBadRequestException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'BadRequestException';
  }
}

class TestForbiddenException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ForbiddenException';
  }
}

class TestServiceUnavailableException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'ServiceUnavailableException';
  }
}

class TestUnauthorizedException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'UnauthorizedException';
  }
}

const noopDecorator = () => undefined;
const decoratorFactory = () => noopDecorator;
const nestCommonStub = {
  BadRequestException: TestBadRequestException,
  Body: decoratorFactory,
  Controller: decoratorFactory,
  createParamDecorator: () => decoratorFactory,
  ForbiddenException: TestForbiddenException,
  Get: decoratorFactory,
  Inject: decoratorFactory,
  Injectable: decoratorFactory,
  Optional: decoratorFactory,
  Param: decoratorFactory,
  Post: decoratorFactory,
  Query: decoratorFactory,
  ServiceUnavailableException: TestServiceUnavailableException,
  UnauthorizedException: TestUnauthorizedException,
};
const moduleWithLoad = Module as typeof Module & {
  _load(request: string, parent: NodeModule | null, isMain: boolean): unknown;
};
const originalLoad = moduleWithLoad._load;

moduleWithLoad._load = function loadWithNestStubs(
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
const { LiveKitConsultationRoomService } = require('../src/modules/livekit/services/livekit-consultation-room.service') as typeof import(
  '../src/modules/livekit/services/livekit-consultation-room.service'
);
const { LiveKitTokenService } = require('../src/modules/livekit/services/livekit-token.service') as typeof import(
  '../src/modules/livekit/services/livekit-token.service'
);

type MediaContext = {
  roomId: string;
  roomName: string;
  actorId: string;
  participantRole: 'patient' | 'provider' | 'clinical_moderator';
  lifecycle: string;
  consultationId: string;
  recording: {
    enabled: boolean;
    consentRequired: boolean;
    participantConsentGranted: boolean;
    allParticipantConsentGranted: boolean;
  };
};

class FakeRoomsBridge {
  contextCalls: Array<Record<string, unknown>> = [];
  joinCalls: Array<Record<string, unknown>> = [];
  reconnectCalls: Array<Record<string, unknown>> = [];
  endCalls: Array<Record<string, unknown>> = [];

  constructor(
    private readonly options: {
      consented?: boolean;
      role?: 'patient' | 'provider' | 'clinical_moderator';
      lifecycle?: string;
      recordingEnabled?: boolean;
      recordingConsent?: boolean;
    } = {},
  ) {}

  async getLiveKitConsultationMediaContext(
    roomId: string,
    input: Record<string, unknown> = {},
  ): Promise<MediaContext> {
    this.contextCalls.push({ roomId, input });
    if (this.options.consented === false) {
      throw new TestForbiddenException(
        'Required consultation entry consent has not been granted.',
      );
    }

    return this.context(roomId, input, this.options.lifecycle || 'active');
  }

  async getLiveKitConsultationEndContext(
    roomId: string,
    input: Record<string, unknown> = {},
  ): Promise<MediaContext> {
    this.contextCalls.push({ roomId, input, end: true });
    return this.context(roomId, input, this.options.lifecycle || 'active');
  }

  async joinLiveKitConsultationRoom(
    roomId: string,
    input: Record<string, unknown> = {},
  ) {
    this.joinCalls.push({ roomId, input });
    return {
      event: {
        event: 'room:join',
        roomId,
      },
      mediaContext: this.context(roomId, input, 'active'),
    };
  }

  async markLiveKitConsultationMediaState(
    roomId: string,
    input: Record<string, unknown> = {},
  ) {
    this.reconnectCalls.push({ roomId, input });
    return {
      event: {
        event: 'room:lifecycle-changed',
        requestedMediaState: input.toLifecycle,
      },
      mediaContext: this.context(roomId, input, `${input.toLifecycle || 'reconnecting'}`),
    };
  }

  async endLiveKitConsultationRoom(
    roomId: string,
    input: Record<string, unknown> = {},
  ) {
    this.endCalls.push({ roomId, input });
    return {
      id: roomId,
      status: 'ended',
      healthcareLifecycle: 'ended',
    };
  }

  private context(
    roomId: string,
    input: Record<string, unknown>,
    lifecycle: string,
  ): MediaContext {
    return {
      roomId,
      roomName: `healthcare-room-${roomId}`,
      actorId: `${input.actorId || input.userId || input.uid || 'patient-livekit'}`,
      participantRole: this.options.role || 'patient',
      lifecycle,
      consultationId: `${input.consultationId || 'consultation-livekit'}`,
      recording: {
        enabled: this.options.recordingEnabled !== false,
        consentRequired: true,
        participantConsentGranted: this.options.recordingConsent !== false,
        allParticipantConsentGranted: this.options.recordingConsent !== false,
      },
    };
  }
}

class FakeLiveKitProvider {
  validateCalls = 0;
  endCalls: Array<Record<string, unknown>> = [];
  egressCalls: Array<Record<string, unknown>> = [];

  constructor(private readonly options: { unavailable?: boolean } = {}) {}

  async validateCredentials() {
    this.validateCalls += 1;
    return {
      provider: 'livekit' as const,
      status: 'sent' as const,
      action: 'validate' as const,
    };
  }

  async endRoom(
    credentials: { apiKey: string; apiSecret: string; serverUrl: string },
    input: { roomName: string; reason?: string },
  ) {
    if (this.options.unavailable) {
      throw new TestServiceUnavailableException(
        'LiveKit server SDK is unavailable in this runtime.',
      );
    }

    this.endCalls.push({ credentials, input });
    return {
      provider: 'livekit' as const,
      status: 'sent' as const,
      action: 'room_end' as const,
    };
  }

  async startRoomCompositeEgress(
    credentials: { apiKey: string; apiSecret: string; serverUrl: string },
    input: { roomName: string; output?: Record<string, unknown> },
  ) {
    if (this.options.unavailable) {
      throw new TestServiceUnavailableException(
        'LiveKit egress client is unavailable in this runtime.',
      );
    }

    this.egressCalls.push({ credentials, input });
    return {
      provider: 'livekit' as const,
      status: 'sent' as const,
      action: 'egress_start' as const,
      egressId: 'egress-test-1',
    };
  }
}

function createFlow(
  options: {
    rooms?: FakeRoomsBridge;
    provider?: FakeLiveKitProvider;
  } = {},
) {
  const rooms = options.rooms || new FakeRoomsBridge();
  const provider = options.provider || new FakeLiveKitProvider();
  const service = new LiveKitConsultationRoomService(
    new LiveKitTokenService(),
    rooms,
    provider,
  );

  return { service, rooms, provider };
}

async function withLiveKitEnv<T>(
  overrides: Record<string, string | undefined>,
  fn: () => Promise<T> | T,
) {
  const names = [
    'LIVEKIT_API_KEY',
    'LIVEKIT_API_SECRET',
    'LIVEKIT_WS_URL',
    'LIVEKIT_EGRESS_ENABLED',
    'LIVEKIT_ROOM_END_PROVIDER_SYNC',
    'LIVEKIT_VALIDATE_AT_BOOT',
    'LIFENEST_RTC_TOKEN_TTL_SECONDS',
  ];
  const previous = new Map(names.map((name) => [name, process.env[name]]));

  for (const name of names) {
    delete process.env[name];
  }

  for (const [name, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete process.env[name];
    } else {
      process.env[name] = value;
    }
  }

  try {
    return await fn();
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  }
}

function liveKitCredentials(overrides: Record<string, string | undefined> = {}) {
  return {
    LIVEKIT_API_KEY: 'livekit-test-key',
    LIVEKIT_API_SECRET: 'livekit-test-secret',
    LIVEKIT_WS_URL: 'wss://livekit.test',
    ...overrides,
  };
}

function jwtPayload(token: string) {
  const [, body] = token.split('.');
  assert.ok(body, 'LiveKit JWT payload must be present.');
  return JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
    exp: number;
    video: {
      room: string;
      roomJoin: boolean;
      canSubscribe: boolean;
      canPublish: boolean;
    };
  };
}

test('LiveKit consultation media token is consent-gated and signed', async () => {
  await withLiveKitEnv(liveKitCredentials(), async () => {
    const { service } = createFlow();
    const response = await service.mintRoomMediaToken('room-livekit-1', {
      actorId: 'patient-livekit',
      role: 'patient',
      ttlSeconds: 120,
      recordingRequested: true,
    });

    assert.equal(response.contract, 'lifenest.livekit.consultation.media-token.v1');
    assert.equal(response.media.roomName, 'healthcare-room-room-livekit-1');
    assert.equal(response.media.participantIdentity, 'patient-livekit');
    assert.equal(response.media.expiresInSeconds, 120);
    assert.equal(response.recording.decision, 'disabled_by_config');

    const payload = jwtPayload(response.media.token);
    assert.equal(payload.video.roomJoin, true);
    assert.equal(payload.video.room, 'healthcare-room-room-livekit-1');
    assert.equal(payload.video.canSubscribe, true);
  });
});

test('LiveKit consultation media token fails closed when consent is denied', async () => {
  await withLiveKitEnv(liveKitCredentials(), async () => {
    const { service } = createFlow({
      rooms: new FakeRoomsBridge({ consented: false }),
    });

    await assert.rejects(
      () =>
        service.mintRoomMediaToken('room-livekit-2', {
          actorId: 'patient-livekit',
          role: 'patient',
        }),
      TestForbiddenException,
    );
  });
});

test('LiveKit consultation media token expiry is capped', async () => {
  await withLiveKitEnv(liveKitCredentials(), async () => {
    const { service } = createFlow();
    const response = await service.mintRoomMediaToken('room-livekit-3', {
      actorId: 'patient-livekit',
      role: 'patient',
      ttlSeconds: 60 * 60,
    });

    assert.equal(response.media.expiresInSeconds, 15 * 60);
    const payload = jwtPayload(response.media.token);
    assert.ok(payload.exp > Math.floor(Date.now() / 1000));
  });
});

test('LiveKit reconnect path records degraded media state through Rooms', async () => {
  await withLiveKitEnv(liveKitCredentials(), async () => {
    const rooms = new FakeRoomsBridge();
    const { service } = createFlow({ rooms });
    const response = await service.reconnectRoom('room-livekit-4', {
      actorId: 'patient-livekit',
      role: 'patient',
      state: 'degraded',
    });

    assert.equal(response.contract, 'lifenest.livekit.consultation.reconnect.v1');
    assert.equal(response.mediaState, 'degraded');
    assert.equal(rooms.reconnectCalls.length, 1);
    assert.equal((rooms.reconnectCalls[0].input as any).toLifecycle, 'degraded');
  });
});

test('LiveKit room end calls provider sync when enabled and ends through Rooms', async () => {
  await withLiveKitEnv(
    liveKitCredentials({ LIVEKIT_ROOM_END_PROVIDER_SYNC: 'true' }),
    async () => {
      const rooms = new FakeRoomsBridge({ role: 'provider' });
      const provider = new FakeLiveKitProvider();
      const { service } = createFlow({ rooms, provider });
      const response = await service.endRoom('room-livekit-5', {
        actorId: 'provider-livekit',
        role: 'provider',
      });

      assert.equal(response.contract, 'lifenest.livekit.consultation.end.v1');
      assert.equal(response.lifecycle, 'ended');
      assert.equal(provider.endCalls.length, 1);
      assert.equal(rooms.endCalls.length, 1);
    },
  );
});

test('LiveKit room end fails closed when provider sync is unavailable', async () => {
  await withLiveKitEnv(
    liveKitCredentials({ LIVEKIT_ROOM_END_PROVIDER_SYNC: 'true' }),
    async () => {
      const rooms = new FakeRoomsBridge({ role: 'provider' });
      const provider = new FakeLiveKitProvider({ unavailable: true });
      const { service } = createFlow({ rooms, provider });

      await assert.rejects(
        () =>
          service.endRoom('room-livekit-6', {
            actorId: 'provider-livekit',
            role: 'provider',
          }),
        TestServiceUnavailableException,
      );
      assert.equal(rooms.endCalls.length, 0);
    },
  );
});

test('LiveKit egress decision denies recording when room recording is disabled', async () => {
  await withLiveKitEnv(
    liveKitCredentials({ LIVEKIT_EGRESS_ENABLED: 'true' }),
    async () => {
      const provider = new FakeLiveKitProvider();
      const { service } = createFlow({
        rooms: new FakeRoomsBridge({ recordingEnabled: false }),
        provider,
      });
      const response = await service.decideRoomRecording('room-livekit-7', {
        actorId: 'provider-livekit',
        role: 'provider',
        recordingRequested: true,
      });

      assert.equal(response.recording.decision, 'denied_room_recording_disabled');
      assert.equal(provider.egressCalls.length, 0);
    },
  );
});

test('LiveKit controller binds token requests to CurrentUser identity', async () => {
  const calls: Array<Record<string, unknown>> = [];
  const controller = new LiveKitController({
    async mintRoomMediaToken(roomId: string, input: Record<string, unknown>) {
      calls.push({ roomId, input });
      return { ok: true };
    },
  } as any);

  await controller.createToken(
    {
      roomId: 'room-livekit-8',
      actorId: 'spoofed-user',
      userId: 'spoofed-user',
      uid: 'spoofed-user',
      role: 'patient',
    },
    {
      id: 'patient-authenticated',
      email: 'patient@example.test',
      role: 'user',
      verified: true,
    } as any,
  );

  assert.equal(calls.length, 1);
  const input = calls[0].input as any;
  assert.equal(input.actorId, 'patient-authenticated');
  assert.equal(input.userId, 'patient-authenticated');
  assert.equal(input.uid, 'patient-authenticated');
});
