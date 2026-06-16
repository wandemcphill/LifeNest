import { Body, Controller, ForbiddenException, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../../common/auth/roles';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RoomService } from '../room.service';
import { StageService } from '../stage.service';

@UseGuards(JwtAuthGuard)
@Controller('rooms/:roomId/stage')
export class StageController {
  constructor(
    private readonly stage: StageService,
    private readonly rooms: RoomService,
  ) {}

  @Post('raise-hand')
  async raiseHand(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    const hostId = await this.rooms.isRoomHost(roomId, user.id as string).then(() => undefined).catch(() => undefined);
    return this.stage.raiseHand({
      roomId,
      userId: user.id as string,
      hostId: body?.hostId ?? hostId,
      requestType: body?.requestType,
    });
  }

  @Get('requests')
  async listRequests(@Param('roomId') roomId: string, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    return this.stage.listRequests(roomId);
  }

  @Post('requests/:requestId/approve')
  async approve(@Param('roomId') roomId: string, @Param('requestId') requestId: string, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    return this.stage.approveRequest(requestId, user.id as string);
  }

  @Post('requests/:requestId/decline')
  async decline(@Param('roomId') roomId: string, @Param('requestId') requestId: string, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    return this.stage.declineRequest(requestId, user.id as string);
  }

  @Post('remove')
  async remove(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    await this.stage.removeFromStage({ roomId, userId: body?.userId, decidedBy: user.id as string });
    return { roomId, userId: body?.userId, removed: true };
  }

  @Post('mute')
  async mute(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    await this.stage.muteStageParticipant({ roomId, userId: body?.userId, decidedBy: user.id as string, muted: body?.muted });
    return { roomId, userId: body?.userId, muted: body?.muted ?? true };
  }

  @Post('permissions')
  async permissions(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    await this.stage.updatePermissions(
      roomId,
      body?.userId,
      { canPublish: body?.canPublish, canSubscribe: body?.canSubscribe, canPublishData: body?.canPublishData },
      user.id as string,
    );
    return { roomId, userId: body?.userId };
  }

  @Post('role')
  async assignRole(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    const role = await this.stage.assignRole({ roomId, userId: body?.userId, role: body?.role, actorId: user.id as string });
    return { roomId, userId: body?.userId, role };
  }

  @Post('promote')
  async promote(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    const role = await this.stage.promote({ roomId, userId: body?.userId, role: body?.role, actorId: user.id as string });
    return { roomId, userId: body?.userId, role };
  }

  @Post('demote')
  async demote(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    const role = await this.stage.demote({ roomId, userId: body?.userId, actorId: user.id as string });
    return { roomId, userId: body?.userId, role };
  }

  @Post('audience-only')
  async audienceOnly(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    const audienceOnly = body?.audienceOnly ?? true;
    await this.stage.setAudienceOnly({ roomId, userId: body?.userId, audienceOnly, actorId: user.id as string });
    return { roomId, userId: body?.userId, audienceOnly };
  }

  @Post('private-conversation/start')
  async startPrivate(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    return this.stage.startPrivateConversation({
      roomId,
      creatorId: user.id as string,
      participantId: body?.participantId,
      otherParticipantIds: body?.otherParticipantIds,
    });
  }

  @Post('private-conversation/end')
  async endPrivate(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    await this.assertHost(roomId, user);
    await this.stage.endPrivateConversation({ roomId, creatorId: user.id as string, restoreParticipantIds: body?.restoreParticipantIds });
    return { roomId, ended: true };
  }

  private async assertHost(roomId: string, user: RequestUser): Promise<void> {
    if (canManageSecurity(user?.role)) {
      return;
    }
    const isHost = await this.rooms.isRoomHost(roomId, user?.id as string).catch(() => false);
    if (!isHost) {
      throw new ForbiddenException('Only the room host or a moderator can manage the stage.');
    }
  }
}
