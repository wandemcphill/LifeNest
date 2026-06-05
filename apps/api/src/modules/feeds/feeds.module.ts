import { Module } from '@nestjs/common';
import { FeedService } from './feed.service';
import { FeedsController } from './feeds.controller';

@Module({
  controllers: [FeedsController],
  providers: [FeedService],
  exports: [FeedService],
})
export class FeedsModule {}
