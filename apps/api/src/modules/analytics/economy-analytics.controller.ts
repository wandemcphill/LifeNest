import { Controller, ForbiddenException, Get, Param, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ANALYTICS_RANGES, type AnalyticsRange, EconomyAnalyticsService } from './economy-analytics.service';

@UseGuards(JwtAuthGuard)
@Controller('analytics/economy')
export class EconomyAnalyticsController {
  constructor(private readonly analytics: EconomyAnalyticsService) {}

  @Get('creator')
  creatorSelf(@CurrentUser() user: RequestUser, @Query('range') range?: string) {
    return this.analytics.creatorDashboard(user.id as string, this.normalizeRange(range));
  }

  @Get('creator/:creatorId')
  creator(@Param('creatorId') creatorId: string, @CurrentUser() user: RequestUser, @Query('range') range?: string) {
    if (!canManageSecurity(user?.role) && user?.id !== creatorId) {
      throw new ForbiddenException('You can only view your own analytics.');
    }
    return this.analytics.creatorDashboard(creatorId, this.normalizeRange(range));
  }

  @UseGuards(RolesGuard)
  @Roles('admin')
  @Get('platform')
  platform(@Query('range') range?: string) {
    return this.analytics.platformDashboard(this.normalizeRange(range));
  }

  private normalizeRange(range?: string): AnalyticsRange {
    const value = `${range || ''}`.trim().toLowerCase();
    return (ANALYTICS_RANGES as string[]).includes(value) ? (value as AnalyticsRange) : 'lifetime';
  }
}
