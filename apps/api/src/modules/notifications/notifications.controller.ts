import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { deliverChannel, type DeliveryChannel } from './channel-delivery';
import { NotificationService, NotificationState, NotificationStatus } from './notification.service';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationService) {}

  @Post()
  async enqueue(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.notifications.enqueueDurable({
      ...body,
      userId: this.writeUserId(body?.userId, currentUser),
    });
  }

  @Post('channels')
  deliverConfiguredChannel(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    if (!canManageSecurity(currentUser?.role)) {
      throw new ForbiddenException('Only an admin or moderator can send a channel message.');
    }
    const channel = body?.channel;
    if (channel !== 'email' && channel !== 'sms' && channel !== 'push') {
      throw new BadRequestException('channel must be email, sms, or push.');
    }
    return deliverChannel(channel as DeliveryChannel, {
      to: body?.to,
      subject: body?.subject,
      text: body?.text,
      deviceToken: body?.deviceToken,
      title: body?.title,
      body: body?.body,
    });
  }

  @Post('livestream-reminders')
  async livestreamReminder(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.notifications.sendLivestreamReminder(
      this.writeUserId(body?.userId, currentUser),
      body?.metadata,
    );
  }

  @Get()
  list(
    @Query('userId') userId?: string,
    @Query('status') status?: NotificationStatus | NotificationState,
    @Query('state') state?: NotificationState,
    @Query('limit') limit?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.notifications.listNotifications(
      this.readUserId(userId, currentUser),
      state || status,
      {
        limit: limit ? Number(limit) : undefined,
      },
    );
  }

  @Get('unread-count')
  unreadCountForCurrentUser(@CurrentUser() currentUser?: RequestUser) {
    if (canManageSecurity(currentUser?.role) && currentUser?.id) {
      return this.notifications.unreadCount(currentUser.id);
    }

    return this.notifications.unreadCount(this.readUserId(undefined, currentUser) || '');
  }

  @Get('users/:userId/unread-count')
  unreadCount(@Param('userId') userId: string, @CurrentUser() currentUser?: RequestUser) {
    this.assertUserScope(userId, currentUser);
    return this.notifications.unreadCount(userId);
  }

  @Post(':id/delivered')
  async markDelivered(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const notification = await this.notifications.getNotification(id);
    this.assertUserScope(notification.userId, currentUser);
    return this.notifications.markDelivered(id);
  }

  @Post('read-all')
  markAllRead(@CurrentUser() currentUser?: RequestUser, @Body('userId') userId?: string) {
    return this.notifications.markAllRead(this.readUserId(userId, currentUser) || '');
  }

  @Post(':id/read')
  async markRead(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const notification = await this.notifications.getNotification(id);
    this.assertUserScope(notification.userId, currentUser);
    return this.notifications.markRead(id);
  }

  @Post(':id/archive')
  async archive(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const notification = await this.notifications.getNotification(id);
    this.assertUserScope(notification.userId, currentUser);
    return this.notifications.archive(id);
  }

  @Post(':id/failed')
  async markFailed(
    @Param('id') id: string,
    @Body('failureReason') failureReason?: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const notification = await this.notifications.getNotification(id);
    this.assertUserScope(notification.userId, currentUser);
    const reason = typeof failureReason === 'string' ? failureReason.trim().slice(0, 180) : '';
    return this.notifications.markFailed(id, reason || undefined);
  }

  private writeUserId(requestedUserId: unknown, currentUser?: RequestUser) {
    if (canManageSecurity(currentUser?.role)) {
      return `${requestedUserId || ''}`.trim();
    }

    if (!currentUser?.id) {
      throw new ForbiddenException('Notifications require a signed-in user.');
    }

    return currentUser.id;
  }

  private readUserId(requestedUserId: string | undefined, currentUser?: RequestUser) {
    if (canManageSecurity(currentUser?.role)) {
      return requestedUserId;
    }

    if (!currentUser?.id) {
      throw new ForbiddenException('Notifications require a signed-in user.');
    }

    if (requestedUserId && requestedUserId !== currentUser.id) {
      throw new ForbiddenException('You do not have access to these notifications.');
    }

    return currentUser.id;
  }

  private assertUserScope(userId: string, currentUser?: RequestUser) {
    if (userId && (userId === currentUser?.id || canManageSecurity(currentUser?.role))) {
      return;
    }

    throw new ForbiddenException('You do not have access to this notification resource.');
  }
}
