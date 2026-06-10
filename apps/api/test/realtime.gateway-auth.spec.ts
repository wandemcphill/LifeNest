import { createNestCommonStub } from './helpers/nest-common-stub';
import assert from 'node:assert/strict';
import Module = require('node:module');
import test from 'node:test';

const decoratorFactory = () => () => undefined;
const nestCommonStub = createNestCommonStub();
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

moduleWithLoad._load = function loadWithNestStubs(
  request: string,
  parent: NodeModule | null,
  isMain: boolean,
) {
  if (request === '@nestjs/common') {
    return nestCommonStub;
  }

  if (request === '@nestjs/jwt') {
    return nestJwtStub;
  }

  if (request === '@nestjs/websockets') {
    return nestWebsocketsStub;
  }

  return originalLoad(request, parent, isMain);
};

const { RealtimeGateway } = require('../src/modules/realtime/realtime.gateway') as typeof import(
  '../src/modules/realtime/realtime.gateway'
);

function activePrisma(overrides: Record<string, unknown> = {}) {
  return {
    user: {
      findUnique: async () => ({
        id: 'patient-1',
        email: 'patient@example.test',
        role: 'user',
        isVerified: true,
      }),
    },
    refreshToken: {
      findUnique: async () => ({
        id: 'session-1',
        userId: 'patient-1',
        revokedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
      }),
    },
    deviceSession: {
      findUnique: async () => ({
        userId: 'patient-1',
        deviceId: 'device-1',
        revokedAt: null,
      }),
    },
    room: {
      findMany: async ({ where }: any) => {
        const ids = where?.id?.in || [];
        return ids
          .filter((id: string) => id === 'room-allowed')
          .map((id: string) => ({ id }));
      },
    },
    ...overrides,
  } as any;
}

function gatewayFixture(input: {
  role?: string;
  prisma?: any;
  verifyPayload?: Record<string, unknown>;
} = {}) {
  let recoveryQuery: any;
  const realtime = {
    lastAck: () => 0,
    ack: () => undefined,
    subscribe: () => () => undefined,
    recover: (query: any) => {
      recoveryQuery = query;
      return {
        recoveredAt: new Date().toISOString(),
        lastSequence: 1,
        events: [],
        authoritativeRefresh: [],
      };
    },
  };
  const jwt = {
    verifyAsync: async () => ({
      sub: 'patient-1',
      sid: 'session-1',
      did: 'device-1',
      ...input.verifyPayload,
    }),
  };
  const prisma =
    input.prisma ||
    activePrisma({
      user: {
        findUnique: async () => ({
          id: 'patient-1',
          email: 'patient@example.test',
          role: input.role || 'user',
          isVerified: true,
        }),
      },
    });
  const gateway = new RealtimeGateway(realtime as any, jwt as any, prisma as any);

  return {
    gateway,
    realtime,
    recoveryQuery: () => recoveryQuery,
  };
}

function socket(token = 'Bearer realtime-token') {
  const joined: string[] = [];
  const emitted: Array<{ event: string; payload: unknown }> = [];
  return {
    data: {},
    handshake: {
      auth: { token },
      headers: {},
      query: {},
    },
    join: (room: string) => {
      joined.push(room);
    },
    emit: (event: string, payload: unknown) => {
      emitted.push({ event, payload });
    },
    joined,
    emitted,
  } as any;
}

test('normal realtime recovery cannot request domain-wide scopes', async () => {
  const { gateway, recoveryQuery } = gatewayFixture();

  await assert.rejects(
    async () => gateway.recover({ domains: ['wallet'] }, socket()),
    /Realtime domain recovery requires operational privileges/,
  );

  assert.equal(recoveryQuery(), undefined);
});

test('normal realtime recovery rejects arbitrary room ids', async () => {
  const { gateway, recoveryQuery } = gatewayFixture();

  await assert.rejects(
    async () => gateway.recover({ roomIds: ['room-allowed', 'room-denied'] }, socket()),
    /Realtime room subscriptions require room participation/,
  );

  assert.equal(recoveryQuery(), undefined);
});

test('participant realtime recovery is scoped to user and authorized room ids', async () => {
  const { gateway, recoveryQuery } = gatewayFixture();
  const client = socket();

  await gateway.recover(
    {
      roomIds: ['room-allowed'],
      sinceSequence: 4,
      limit: 25,
    },
    client,
  );

  assert.deepEqual(client.joined, ['user:patient-1']);
  assert.deepEqual(recoveryQuery(), {
    userId: 'patient-1',
    roomIds: ['room-allowed'],
    domains: [],
    sinceSequence: 4,
    lastEventId: undefined,
    limit: 25,
  });
});

test('admin realtime recovery may request domain scopes', async () => {
  const { gateway, recoveryQuery } = gatewayFixture({ role: 'admin' });

  await gateway.recover({ domains: ['wallet', 'provider_marketplace'] }, socket());

  assert.deepEqual(recoveryQuery().domains, ['wallet', 'provider_marketplace']);
});

test('cached realtime socket identity is revalidated against revoked sessions', async () => {
  const { gateway } = gatewayFixture({
    prisma: activePrisma({
      refreshToken: {
        findUnique: async () => ({
          id: 'session-1',
          userId: 'patient-1',
          revokedAt: new Date(),
          expiresAt: new Date(Date.now() + 60_000),
        }),
      },
    }),
  });
  const client = socket();
  client.data.currentUser = {
    id: 'patient-1',
    role: 'user',
    sessionId: 'session-1',
    deviceId: 'device-1',
  };

  await assert.rejects(
    async () => gateway.ack({ sequence: 2 }, client),
    /Realtime session is no longer active/,
  );
});
