import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Socket } from 'socket.io';
import {
  normalizeAuthRole,
  type AuthRole,
} from '../../../common/auth/roles';
import type { RequestUser } from '../../../common/auth/current-user.decorator';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { ROOM_REALTIME_EVENTS, RoomService } from '../room.service';

@WebSocketGateway({
  cors: true,
})
export class RoomsGateway {
  constructor(
    private readonly rooms: RoomService,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  @SubscribeMessage('room:join')
  joinRoom(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.join(data, client);
  }

  @SubscribeMessage('join-room')
  joinRoomLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.join(data, client);
  }

  @SubscribeMessage('room:leave')
  leaveRoom(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.leave(data, client);
  }

  @SubscribeMessage('leave-room')
  leaveRoomLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.leave(data, client);
  }

  @SubscribeMessage('chat:message')
  createThreadMessage(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.threadMessage(data, client);
  }

  @SubscribeMessage('room-thread-message')
  createThreadMessageLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.threadMessage(data, client);
  }

  @SubscribeMessage('room:consent')
  async recordRoomConsent(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.recordRoomConsent(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('room:lifecycle-transition')
  async transitionRoomLifecycle(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.transitionRoomLifecycle(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('room:report')
  async reportRoomLineage(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.reportRoomLineage(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('stage:raise-hand')
  async raiseHand(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.raiseHand(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('raise-hand')
  async raiseHandLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.raiseHand(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('stage:audio-request')
  async requestAudio(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.requestAudio(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('request-audio')
  async requestAudioLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.requestAudio(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('stage:request')
  async requestStage(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.requestStage(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('request-stage')
  async requestStageLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.requestStage(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('stage:request-review')
  async reviewStageRequest(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.reviewStageRequest(
      this.requireRoomId(data),
      data.requestId,
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('review-stage-request')
  async reviewStageRequestLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.reviewStageRequest(
      this.requireRoomId(data),
      data.requestId,
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('stage:request-cancel')
  async cancelRequest(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.cancelRequest(
      this.requireRoomId(data),
      data.requestId,
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('request-cancel')
  async cancelRequestLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.cancelRequest(
      this.requireRoomId(data),
      data.requestId,
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('stage:request-expire')
  async expireRequests(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.expireRequests(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('request-expire')
  async expireRequestsLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.expireRequests(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('reaction:burst')
  async reactionBurst(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.createReactionBurst(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('reaction-burst')
  async reactionBurstLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.createReactionBurst(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('recording:start')
  async startRecording(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.startRecording(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('recording-start')
  async startRecordingLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.startRecording(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('recording:stop')
  async stopRecording(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.stopRecording(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('recording-stop')
  async stopRecordingLegacy(@MessageBody() data: any, @ConnectedSocket() client: Socket) {
    return this.rooms.stopRecording(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  @SubscribeMessage('room-events')
  getRoomEvents() {
    return {
      event: 'room.events',
      data: ROOM_REALTIME_EVENTS,
    };
  }

  private async join(data: any, client: Socket) {
    const roomId = this.requireRoomId(data);
    const result = await this.rooms.joinRoom(
      roomId,
      await this.withSocketUser(data, client),
    );
    client.join?.(this.roomSocketRoom(roomId));
    return result;
  }

  private async leave(data: any, client: Socket) {
    const roomId = this.requireRoomId(data);
    const result = await this.rooms.leaveRoom(
      roomId,
      await this.withSocketUser(data, client),
    );
    client.leave?.(this.roomSocketRoom(roomId));
    return result;
  }

  private async threadMessage(data: any, client: Socket) {
    return this.rooms.createThreadMessage(
      this.requireRoomId(data),
      await this.withSocketUser(data, client),
    );
  }

  private requireRoomId(data: any) {
    const roomId = `${data?.roomId || data?.id || ''}`.trim();
    if (!roomId) {
      throw new BadRequestException('roomId is required for room websocket operations.');
    }

    return roomId;
  }

  private async withSocketUser(data: any = {}, client: Socket) {
    const currentUser = await this.resolveSocketUser(client);
    return {
      ...data,
      currentUser,
      actorId: currentUser.id,
      actorRole: currentUser.role,
      userId: currentUser.id,
    };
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
      throw new UnauthorizedException('Authentication is required for room websocket operations.');
    }

    let payload: any;
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException('Room websocket session is invalid or expired.');
    }

    if (!payload?.sub || !payload?.sid) {
      throw new UnauthorizedException('Room websocket session is missing.');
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
      throw new UnauthorizedException('Room websocket session is no longer active.');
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
        throw new UnauthorizedException('Room websocket device session is no longer active.');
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

  private roomSocketRoom(roomId: string) {
    return `room:${roomId}`;
  }
}
