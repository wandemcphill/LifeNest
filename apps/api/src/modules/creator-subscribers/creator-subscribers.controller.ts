import { Body, Controller, Delete, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RoomAccessService } from '../rooms/room-access.service';
import { SubscriptionService } from '../subscriptions/subscription.service';

/**
 * Creator-facing subscriber management. A creator may list/search their active
 * subscribers, grant complimentary room access (via RoomAccessService invite
 * grants), and revoke a subscriber's access (via SubscriptionService).
 */
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('creator', 'admin')
@Controller('creator/subscribers')
export class CreatorSubscribersController {
  constructor(
    private readonly subscriptions: SubscriptionService,
    private readonly roomAccess: RoomAccessService,
  ) {}

  @Get()
  async list(@CurrentUser() user: RequestUser, @Query('q') q?: string) {
    const actor = { id: user.id as string, role: user.role };
    const subscribers = await this.subscriptions.listActiveSubscribers(actor.id, actor);
    const query = (q || '').trim().toLowerCase();
    if (!query) {
      return { subscribers };
    }
    return {
      subscribers: subscribers.filter((s) => s.userId.toLowerCase().includes(query)),
    };
  }

  @Post('grant')
  async grant(@Body() body: any, @CurrentUser() user: RequestUser) {
    await this.roomAccess.grantInvite({
      roomId: body?.roomId,
      userId: body?.userId,
      invitedBy: user.id as string,
      expiresAt: body?.expiresAt ? new Date(body.expiresAt) : undefined,
    });
    return { granted: true, roomId: body?.roomId, userId: body?.userId };
  }

  @Delete(':id')
  async revoke(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    const actor = { id: user.id as string, role: user.role };
    const subscription = await this.subscriptions.revokeSubscriberAccess(id, actor);
    return { revoked: true, subscriptionId: subscription.id, status: subscription.status };
  }
}
