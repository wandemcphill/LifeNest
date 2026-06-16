import { Body, Controller, ForbiddenException, Get, Param, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../../common/auth/roles';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RoomModerationService } from '../room-moderation.service';
import { RoomService } from '../room.service';

@UseGuards(JwtAuthGuard)
@Controller('rooms/:roomId/moderation')
export class RoomModerationController {
  constructor(
    private readonly moderation: RoomModerationService,
    private readonly rooms: RoomService,
  ) {}

  @Get()
  async getState(@Param('roomId') roomId: string, @CurrentUser() user: RequestUser) {
    await this.assertCanModerate(roomId, user);
    return this.moderation.getState(roomId);
  }

  @Post('ban')
  async ban(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.act(roomId, body, user, 'banParticipant');
  }

  @Post('unban')
  async unban(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.act(roomId, body, user, 'unbanParticipant');
  }

  @Post('kick')
  async kick(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.act(roomId, body, user, 'kickParticipant');
  }

  @Post('mute')
  async mute(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.act(roomId, body, user, 'muteParticipant');
  }

  @Post('unmute')
  async unmute(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.act(roomId, body, user, 'unmuteParticipant');
  }

  @Post('deafen')
  async deafen(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.act(roomId, body, user, 'deafenParticipant');
  }

  @Post('undeafen')
  async undeafen(@Param('roomId') roomId: string, @Body() body: any, @CurrentUser() user: RequestUser) {
    return this.act(roomId, body, user, 'undeafenParticipant');
  }

  private async act(
    roomId: string,
    body: any,
    user: RequestUser,
    method: 'banParticipant' | 'unbanParticipant' | 'kickParticipant' | 'muteParticipant' | 'unmuteParticipant' | 'deafenParticipant' | 'undeafenParticipant',
  ) {
    await this.assertCanModerate(roomId, user);
    return this.moderation[method]({
      roomId,
      targetUserId: body?.userId || body?.targetUserId,
      performedBy: user.id as string,
      reason: body?.reason,
    });
  }

  private async assertCanModerate(roomId: string, user: RequestUser): Promise<void> {
    if (canManageSecurity(user?.role)) {
      return;
    }
    const isHost = await this.rooms.isRoomHost(roomId, user?.id as string).catch(() => false);
    if (!isHost) {
      throw new ForbiddenException('Only the room host or a moderator can moderate this room.');
    }
  }
}
