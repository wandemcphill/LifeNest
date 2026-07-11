import { Module } from '@nestjs/common';
import { CreatorContentController } from './creator-content.controller';
import { CreatorContentService } from './creator-content.service';

@Module({
  controllers: [CreatorContentController],
  providers: [CreatorContentService],
  exports: [CreatorContentService],
})
export class CreatorContentModule {}
