import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { SubscriptionService, SubscriptionStatus } from './subscription.service';

@Controller('subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionService) {}

  @Post()
  subscribe(@Body() body: any) {
    return this.subscriptions.subscribe(body);
  }

  @Get()
  list(
    @Query('userId') userId?: string,
    @Query('creatorId') creatorId?: string,
    @Query('status') status?: SubscriptionStatus,
  ) {
    return this.subscriptions.listSubscriptions({ userId, creatorId, status });
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string) {
    return this.subscriptions.cancelSubscription(id);
  }

  @Post('access/check')
  checkAccess(@Body() body: any) {
    return this.subscriptions.checkAccess(body);
  }

  @Get('revenue')
  revenue(@Query('creatorId') creatorId?: string) {
    return this.subscriptions.revenueSummary(creatorId);
  }
}
