import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

class TestUnauthorizedException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = 'UnauthorizedException';
  }
}

const decoratorFactory = () => () => undefined;
const nestCommonStub = {
  BadRequestException: class extends Error {},
  ConflictException: class extends Error {},
  ForbiddenException: class extends Error {},
  Inject: decoratorFactory,
  Injectable: decoratorFactory,
  NotFoundException: class extends Error {},
  Optional: decoratorFactory,
  ServiceUnavailableException: class extends Error {},
  UnauthorizedException: TestUnauthorizedException,
  forwardRef: () => ({}),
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

moduleWithLoad._load = function loadWithNestStub(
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

  if (request === '@nestjs/jwt') {
    return { JwtService: class JwtService {} };
  }

  if (request === 'ioredis' || request === 'bullmq') {
    return { default: class Redis {}, Redis: class Redis {} };
  }

  return originalLoad(request, parent, isMain);
};

const { RealtimeGateway } = require('../src/modules/realtime/realtime.gateway') as typeof import(
  '../src/modules/realtime/realtime.gateway'
);

function gatewayFor(participant: boolean) {
  return new RealtimeGateway(
    {
      subscribe() {
        return () => undefined;
      },
      recover() {
        return { events: [] };
      },
      lastAck() {
        return 0;
      },
      ack() {
        return undefined;
      },
    } as any,
    {
      async verifyAsync() {
        return { sub: 'stranger', sid: 'session-1' };
      },
    } as any,
    {
      user: {
        findUnique: async () => ({
          id: 'stranger',
          email: 'stranger@example.com',
          role: 'user',
          isVerified: true,
        }),
      },
      refreshToken: {
        findUnique: async () => ({
          id: 'session-1',
          userId: 'stranger',
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
        }),
      },
      deviceSession: {
        findUnique: async () => null,
      },
    } as any,
    {
      hasActiveParticipant: async () => participant,
    } as any,
  );
}

test('a stranger socket does not join a room', async () => {
  const joined: string[] = [];
  const client = {
    handshake: { auth: { token: 'token' }, headers: {} },
    data: {},
    join(room: string) {
      joined.push(room);
    },
    emit() {
      return undefined;
    },
    disconnect() {
      return undefined;
    },
  };
  const result = await gatewayFor(false).subscribe({ roomIds: ['room-secret'] }, client as any);

  assert.deepEqual(result.roomIds, []);
  assert.equal(joined.includes('room:room-secret'), false);
  assert.equal(joined.includes('user:stranger'), true);
});

test('failed realtime authentication disconnects the socket', async () => {
  const gateway = gatewayFor(false);
  (gateway as any).jwt = {
    async verifyAsync() {
      throw new Error('expired');
    },
  };
  let disconnected = false;
  const events: string[] = [];
  const client = {
    handshake: { auth: { token: 'token' }, headers: {} },
    data: {},
    join() {
      return undefined;
    },
    emit(event: string) {
      events.push(event);
    },
    disconnect(close: boolean) {
      disconnected = close;
    },
  };

  await gateway.handleConnection(client as any);
  assert.equal(events.includes('realtime:unauthenticated'), true);
  assert.equal(disconnected, true);
});
