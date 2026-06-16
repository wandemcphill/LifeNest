import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { EconomyAnalyticsController } from './economy-analytics.controller';
import { EconomyAnalyticsService } from './economy-analytics.service';

@Module({
  controllers: [AnalyticsController, EconomyAnalyticsController],
  providers: [AnalyticsService, EconomyAnalyticsService],
  exports: [AnalyticsService, EconomyAnalyticsService],
})
export class AnalyticsModule {}
