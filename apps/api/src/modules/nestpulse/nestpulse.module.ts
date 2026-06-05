import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { NestPulseController } from './nestpulse.controller';
import { NestPulseService } from './nestpulse.service';

@Module({
  imports: [NotificationsModule],
  controllers: [NestPulseController],
  providers: [NestPulseService],
  exports: [NestPulseService],
})
export class NestPulseModule {}
