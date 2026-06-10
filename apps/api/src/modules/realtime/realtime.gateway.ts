import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import {
  canManageSecurity,
  normalizeAuthRole,
  type AuthRole,
} from '../../common/auth/roles';
import type { RequestUser } from '../../common/auth/current-user.decorator';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  RealtimeEnvelope,
  RealtimeEventService,
  RealtimeRecoveryQuery,
} from './realtime-event.service';

@WebSocketGateway({
  cors: true,
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  private server?: Server;
  private unsubscribe?: () => void;

  constructor(
    private readonly realtime: RealtimeEventService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  afterInit(server: Server): void {
    this.server = server;
    this.unsubscribe = this.realtime.subscribe((event) => this.fanout(event));
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const currentUser = await this.resolveSocketUser(client);
      client.join(this.userRoom(currentUser.id));
      client.emit('realtime:connected', {
        userId: currentUser.id,
        serverTime: new Date().toISOString(),
        lastAck: this.realtime.lastAck(currentUser.id),
      });
    } catch {
      client.emit('realtime:unauthenticated', {
        serverTime: new Date().toISOString(),
      });
    }
  }

  handleDisconnect(_client: Socket): void {
    // Socket.IO leaves rooms automatically. Recovery is client-driven on reconnect.
  }

  @SubscribeMessage('realtime:subscribe')
  async subscribe(
    @MessageBody() data: any,
    @ConnectedSocket() client: Socket,
  ) {
    const currentUser = await this.resolveSocketUser(client);
    client.join(this.userRoom(currentUser.id));
    const roomIds = await this.authorizedRoomIds(
      currentUser,
      this.sanitizedRoomIds(data?.roomIds),
    );

    for (const roomId of roomIds) {
      client.join(this.roomRoom(roomId));
    }

    return {
      event: 'realtime:subscribed',
      userId: currentUser.id,
      roomIds,
      serverTime: new Date().toISOString(),
    };
  }

  @SubscribeMessage('realtime:recover')
  async recover(
    @MessageBody() data: any,
    @ConnectedSocket() client: Socket,
  ) {
    const currentUser = await this.resolveSocketUser(client);
    client.join(this.userRoom(currentUser.id));
    const roomIds = await this.authorizedRoomIds(
      currentUser,
      this.sanitizedRoomIds(data?.roomIds),
    );

    const query: RealtimeRecoveryQuery = {
      userId: currentUser.id,
      roomIds,
      domains: this.authorizedDomains(currentUser, this.sanitizedDomains(data?.domains)),
      sinceSequence: this.optionalNumber(data?.sinceSequence ?? data?.lastSequence),
      lastEventId: this.optionalString(data?.lastEventId),
      limit: this.optionalNumber(data?.limit),
    };
    const recovery = this.realtime.recover(query);
    client.emit('realtime:recovery', recovery);
    return {
      event: 'realtime:recovery',
      data: recovery,
    };
  }

  @SubscribeMessage('realtime:ack')
  async ack(
    @MessageBody() data: any,
    @ConnectedSocket() client: Socket,
  ) {
    const currentUser = await this.resolveSocketUser(client);
    this.realtime.ack(currentUser.id, data?.sequence ?? data?.lastSequence);
    return {
      event: 'realtime:acknowledged',
      userId: currentUser.id,
      lastAck: this.realtime.lastAck(currentUser.id),
    };
  }

  private fanout(envelope: RealtimeEnvelope): void {
    const server = this.server;
    if (!server) {
      return;
    }

    for (const userId of envelope.userIds) {
      server.to(this.userRoom(userId)).emit('realtime:event', envelope);

      if (envelope.domain === 'notification') {
        server.to(this.userRoom(userId)).emit(envelope.event, envelope.payload);
        server.to(this.userRoom(userId)).emit('notifications:badge-refresh', {
          userId,
          reason: envelope.event,
          sequence: envelope.sequence,
        });
      }
    }

    if (envelope.roomId) {
      server.to(this.roomRoom(envelope.roomId)).emit('realtime:event', envelope);
    }
  }

  private async resolveSocketUser(client: Socket): Promise<RequestUser> {
    const cachedUser = client?.data?.currentUser as RequestUser | undefined;
    if (cachedUser?.id && cachedUser.sessionId) {
      const currentUser = await this.loadActiveSocketUser(
        cachedUser.id,
        cachedUser.sessionId,
        cachedUser.deviceId,
      );
      client.data = {
        ...(client.data || {}),
        currentUser,
      };
      return currentUser;
    }

    const token = this.socketToken(client);
    if (!token) {
      throw new UnauthorizedException('Authentication is required for realtime operations.');
    }

    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Realtime session is invalid or expired.');
    }

    if (!payload?.sub || !payload?.sid) {
      throw new UnauthorizedException('Realtime session is missing.');
    }

    const currentUser = await this.loadActiveSocketUser(
      payload.sub,
      payload.sid,
      payload.did,
    );
    client.data = {
      ...(client.data || {}),
      currentUser,
    };
    return currentUser;
  }

  private async loadActiveSocketUser(
    userId: string,
    sessionId: string,
    deviceId?: string,
  ): Promise<RequestUser> {
    const [user, session] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId } }),
      this.prisma.refreshToken.findUnique({ where: { id: sessionId } }),
    ]);

    if (
      !user ||
      !session ||
      session.userId !== user.id ||
      session.revokedAt ||
      session.expiresAt.getTime() < Date.now()
    ) {
      throw new UnauthorizedException('Realtime session is no longer active.');
    }

    if (deviceId) {
      const deviceSession = await this.prisma.deviceSession.findUnique({
        where: {
          userId_deviceId: {
            userId: user.id,
            deviceId,
          },
        },
      });

      if (!deviceSession || deviceSession.revokedAt) {
        throw new UnauthorizedException('Realtime device session is no longer active.');
      }
    }

    return {
      id: user.id,
      email: user.email,
      role: (normalizeAuthRole(user.role) ?? 'user') as AuthRole,
      verified: Boolean(user.isVerified),
      sessionId,
      deviceId,
    };
  }

  private async authorizedRoomIds(
    currentUser: RequestUser,
    requestedRoomIds: readonly string[],
  ): Promise<readonly string[]> {
    if (!requestedRoomIds.length) {
      return [];
    }

    if (canManageSecurity(currentUser.role)) {
      return requestedRoomIds;
    }

    const uniqueRoomIds = [...new Set(requestedRoomIds)];
    const rows = await this.prisma.room.findMany({
      where: {
        id: { in: uniqueRoomIds },
        healthcareType: { in: ['consultation', 'support'] },
        creatorLiveEnabled: false,
        healthcareParticipants: {
          some: {
            userId: currentUser.id,
            removedAt: null,
          },
        },
      },
      select: { id: true },
    });
    const allowed = new Set(rows.map((row) => row.id));

    if (allowed.size !== uniqueRoomIds.length) {
      throw new ForbiddenException('Realtime room subscriptions require room participation.');
    }

    return requestedRoomIds.filter((roomId) => allowed.has(roomId));
  }

  private authorizedDomains(
    currentUser: RequestUser,
    requestedDomains: readonly string[],
  ): readonly string[] {
    if (!requestedDomains.length) {
      return [];
    }

    if (canManageSecurity(currentUser.role)) {
      return requestedDomains;
    }

    throw new ForbiddenException('Realtime domain recovery requires operational privileges.');
  }

  private socketToken(client: Socket) {
    const authToken = client?.handshake?.auth?.token;
    const authorization = client?.handshake?.headers?.authorization;
    const queryToken = client?.handshake?.query?.token;
    const token = Array.isArray(queryToken) ? queryToken[0] : queryToken;

    return this.bearerToken(authToken) || this.bearerToken(authorization) || this.bearerToken(token);
  }

  private bearerToken(value: unknown) {
    const raw = Array.isArray(value) ? value[0] : value;
    const token = `${raw || ''}`.trim();
    if (!token) {
      return undefined;
    }

    return token.toLowerCase().startsWith('bearer ') ? token.slice(7).trim() : token;
  }

  private userRoom(userId: string) {
    return `user:${userId}`;
  }

  private roomRoom(roomId: string) {
    return `room:${roomId}`;
  }

  private sanitizedRoomIds(value: unknown): readonly string[] {
    return this.sanitizedStrings(value, 25);
  }

  private sanitizedDomains(value: unknown): readonly string[] {
    return this.sanitizedStrings(value, 20).map((domain) =>
      domain.toLowerCase().replace(/[^a-z0-9:_-]+/g, '_'),
    );
  }

  private sanitizedStrings(value: unknown, limit: number): string[] {
    if (!Array.isArray(value)) {
      return [];
    }

    const seen = new Set<string>();
    for (const item of value) {
      const text = this.optionalString(item);
      if (text) {
        seen.add(text);
      }
      if (seen.size >= limit) {
        break;
      }
    }

    return [...seen];
  }

  private optionalString(value: unknown): string | undefined {
    const text = `${value ?? ''}`.trim();
    return text || undefined;
  }

  private optionalNumber(value: unknown): number | undefined {
    const number = Number(value);
    return Number.isFinite(number) ? number : undefined;
  }
}
