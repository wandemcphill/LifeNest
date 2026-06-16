import { Module } from '@nestjs/common';
import { NestPulseModule } from '../nestpulse/nestpulse.module';
import { PostingFeesModule } from '../posting-fees/posting-fees.module';
import { StorageModule } from '../storage/storage.module';
import { NestReelController } from './nestreel.controller';
import { NestReelService } from './nestreel.service';

@Module({
  imports: [NestPulseModule, StorageModule, PostingFeesModule],
  controllers: [NestReelController],
  providers: [NestReelService],
  exports: [NestReelService],
})
export class NestReelModule {}
