import { Controller, Get, Query } from '@nestjs/common';
import { FeedService } from './feed.service';

@Controller('feed')
export class FeedsController {
  constructor(private readonly feeds: FeedService) {}

  @Get()
  feed(
    @Query('district') district?: string,
    @Query('userId') userId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.feeds.generateFeed({
      district,
      userId,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('districts')
  districtFeeds() {
    return this.feeds.listDistrictFeeds();
  }
}
