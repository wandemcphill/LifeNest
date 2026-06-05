import { Module } from '@nestjs/common';
import { NestPulseModule } from '../nestpulse/nestpulse.module';
import { NestReelController } from './nestreel.controller';
import { NestReelService } from './nestreel.service';

@Module({
  imports: [NestPulseModule],
  controllers: [NestReelController],
  providers: [NestReelService],
  exports: [NestReelService],
})
export class NestReelModule {}
