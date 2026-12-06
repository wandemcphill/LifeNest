import { Body, Controller, Get, Param, Post, Query, ServiceUnavailableException } from '@nestjs/common';
import {
  AnalyticsEntityType,
  AnalyticsEventFilter,
  AnalyticsEventInput,
  AnalyticsService,
} from './analytics.service';
import { Roles } from '../../common/decorators/roles.decorator';

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Post('events')
  track(@Body() body: AnalyticsEventInput) {
    return this.analytics.trackEvent(body);
  }

  @Post('events/batch')
  trackBatch(@Body() body: AnalyticsEventInput[] | { events?: AnalyticsEventInput[] }) {
    return this.analytics.trackEvents(body);
  }

  @Get('events')
  @Roles('admin', 'moderator')
  list(
    @Query('userId') userId?: string,
    @Query('creatorId') creatorId?: string,
    @Query('entityId') entityId?: string,
    @Query('entityType') entityType?: AnalyticsEntityType,
    @Query('roomId') roomId?: string,
    @Query('replayId') replayId?: string,
    @Query('eventName') eventName?: string,
    @Query('district') district?: string,
    @Query('since') since?: string,
    @Query('until') until?: string,
  ) {
    return this.analytics.listEvents(
      this.filterFromQuery({
        userId,
        creatorId,
        entityId,
        entityType,
        roomId,
        replayId,
        eventName,
        district,
        since,
        until,
      }),
    );
  }

  @Get('pipeline')
  @Roles('admin', 'moderator')
  pipeline(@Query('district') district?: string) {
    return this.analytics.pipelineSummary(this.filterFromQuery({ district }));
  }

  @Get('report')
  @Roles('admin', 'moderator')
  report(
    @Query('district') district?: string,
    @Query('creatorId') creatorId?: string,
    @Query('since') since?: string,
    @Query('until') until?: string,
  ) {
    return this.analytics.report(
      this.filterFromQuery({ district, creatorId, since, until }),
    );
  }

  @Get('creators/:creatorId')
  creator(@Param('creatorId') creatorId: string) {
    return this.analytics.generateCreatorInsights(creatorId);
  }

  @Get('rooms/:roomId')
  room(@Param('roomId') roomId: string) {
    return this.analytics.roomAnalytics(roomId);
  }

  @Get('active/rooms')
  @Roles('admin', 'moderator')
  activeRooms(@Query('district') district?: string, @Query('limit') limit?: string) {
    this.assertDurableActiveRankings();
    return this.analytics.activeRooms({
      district,
      limit: this.toPositiveInt(limit, 10),
    });
  }

  @Get('active/replays')
  @Roles('admin', 'moderator')
  activeReplays(@Query('district') district?: string, @Query('limit') limit?: string) {
    this.assertDurableActiveRankings();
    return this.analytics.activeReplays({
      district,
      limit: this.toPositiveInt(limit, 10),
    });
  }

  private assertDurableActiveRankings() {
    if (`${process.env.LIFENEST_ANALYTICS_DURABLE || ''}`.trim() === '1') {
      return;
    }
    throw new ServiceUnavailableException(
      'Active room and replay rankings are unavailable without a durable analytics source.',
    );
  }

  @Get('retention')
  @Roles('admin', 'moderator')
  retention(@Query('district') district?: string) {
    return this.analytics.retentionMetrics(this.filterFromQuery({ district }));
  }

  @Get('recommendation-inputs')
  @Roles('admin', 'moderator')
  recommendationInputs(
    @Query('userId') userId?: string,
    @Query('district') district?: string,
    @Query('limit') limit?: string,
  ) {
    return this.analytics.getRecommendationRankingInputs({
      userId,
      district,
      limit: this.toPositiveInt(limit, 5),
    });
  }

  private filterFromQuery(filter: AnalyticsEventFilter): AnalyticsEventFilter {
    return Object.entries(filter).reduce<AnalyticsEventFilter>((output, [key, value]) => {
      if (value !== undefined && value !== '') {
        return { ...output, [key]: value };
      }

      return output;
    }, {});
  }

  private toPositiveInt(value: string | undefined, fallback: number) {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }
}
