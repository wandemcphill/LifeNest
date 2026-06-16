import { Body, Controller, ForbiddenException, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import {
  CheckAccessInput,
  SubscribeInput,
  SubscriptionService,
  SubscriptionStatus,
} from './subscription.service';

@UseGuards(JwtAuthGuard)
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Post()
  subscribe(@Body() body: SubscribeInput, @CurrentUser() actor: RequestUser) {
    return this.subscriptions.subscribe(body, actor);
  }

  @Get()
  list(
    @CurrentUser() actor: RequestUser,
    @Query('userId') userId?: string,
    @Query('creatorId') creatorId?: string,
    @Query('status') status?: SubscriptionStatus,
  ) {
    return this.subscriptions.listSubscriptions({ userId, creatorId, status }, actor);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string, @CurrentUser() actor: RequestUser) {
    return this.subscriptions.cancelSubscription(id, actor);
  }

  @Post('access/check')
  checkAccess(@Body() body: CheckAccessInput, @CurrentUser() actor: RequestUser) {
    return this.subscriptions.checkAccess(body, actor);
  }

  @Get('revenue')
  revenue(@CurrentUser() actor: RequestUser, @Query('creatorId') creatorId?: string) {
    return this.subscriptions.revenueSummary(creatorId, actor);
  }

  @Get('subscribers')
  subscribers(@CurrentUser() actor: RequestUser, @Query('creatorId') creatorId?: string) {
    return this.subscriptions.listActiveSubscribers(creatorId as string, actor);
  }

  @Get('subscribers/:userId/verify')
  verifySubscriber(
    @Param('userId') userId: string,
    @CurrentUser() actor: RequestUser,
    @Query('creatorId') creatorId?: string,
  ) {
    return this.subscriptions.verifySubscriberInRoom(
      (creatorId as string) || actor.id,
      userId,
      actor,
    );
  }

  @Post('expire-due')
  expireDue(@CurrentUser() actor: RequestUser) {
    if (actor.role !== 'admin') {
      throw new ForbiddenException('Only admins can run subscription expiry.');
    }
    return this.subscriptions.expireDueSubscriptions();
  }
}
