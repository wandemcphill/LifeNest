import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import {
  CurrentUser,
  type RequestUser,
} from '../../../common/auth/current-user.decorator';
import { LiveKitConsultationRoomService } from '../services/livekit-consultation-room.service';
import { LiveKitRoomRole } from '../services/livekit-token.service';

@Controller('livekit')
export class LiveKitController {
  constructor(private readonly consultationRooms: LiveKitConsultationRoomService) {}

  @Get('token')
  generateToken(
    @CurrentUser() currentUser: RequestUser | undefined,
    @Query('roomId') roomId: string,
    @Query('id') id: string,
    @Query('channel') channel: string,
    @Query('uid') uid: string,
    @Query('userId') userId: string,
    @Query('role') role?: LiveKitRoomRole,
    @Query('consultationId') consultationId?: string,
    @Query('ttlSeconds') ttlSeconds?: string,
  ) {
    const resolvedRoomId = roomId || id || channel;
    if (!resolvedRoomId) {
      throw new BadRequestException(
        'roomId is required for consent-gated LiveKit media tokens.',
      );
    }

    return this.consultationRooms.mintRoomMediaToken(
      resolvedRoomId,
      this.withCurrentUser(
        {
          uid,
          userId,
          role,
          consultationId,
          ttlSeconds: ttlSeconds ? Number(ttlSeconds) : undefined,
        },
        currentUser,
      ),
    );
  }

  @Post('token')
  createToken(
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const roomId = body?.roomId || body?.id || body?.channel || body?.channelName;
    if (!roomId) {
      throw new BadRequestException(
        'roomId is required for consent-gated LiveKit media tokens.',
      );
    }

    return this.consultationRooms.mintRoomMediaToken(
      roomId,
      this.withCurrentUser(body || {}, currentUser),
    );
  }

  @Post('consultation-rooms/:roomId/media-token')
  createConsultationMediaToken(
    @Param('roomId') roomId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.consultationRooms.mintRoomMediaToken(
      roomId,
      this.withCurrentUser(body || {}, currentUser),
    );
  }

  @Post('consultation-rooms/:roomId/join')
  joinConsultationRoom(
    @Param('roomId') roomId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.consultationRooms.joinRoom(
      roomId,
      this.withCurrentUser(body || {}, currentUser),
    );
  }

  @Post('consultation-rooms/:roomId/reconnect')
  reconnectConsultationRoom(
    @Param('roomId') roomId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.consultationRooms.reconnectRoom(
      roomId,
      this.withCurrentUser(body || {}, currentUser),
    );
  }

  @Post('consultation-rooms/:roomId/end')
  endConsultationRoom(
    @Param('roomId') roomId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.consultationRooms.endRoom(
      roomId,
      this.withCurrentUser(body || {}, currentUser),
    );
  }

  @Post('consultation-rooms/:roomId/egress-decision')
  decideConsultationRecording(
    @Param('roomId') roomId: string,
    @Body() body: any,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.consultationRooms.decideRoomRecording(
      roomId,
      this.withCurrentUser(body || {}, currentUser),
    );
  }

  private withCurrentUser(body: any = {}, currentUser?: RequestUser) {
    if (!currentUser?.id) {
      throw new UnauthorizedException(
        'Authenticated user is required for LiveKit consultation media.',
      );
    }

    return {
      ...body,
      currentUser,
      actorId: currentUser.id,
      userId: currentUser.id,
      uid: currentUser.id,
      actorRole: currentUser.role || body?.actorRole,
    };
  }
}
