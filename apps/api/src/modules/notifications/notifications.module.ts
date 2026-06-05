import { Module } from '@nestjs/common';
import { EmailModule } from '../email/email.module';
import { PushModule } from '../push/push.module';
import { SmsModule } from '../sms/sms.module';
import { NotificationRepository } from './notification.repository';
import { NotificationService } from './notification.service';
import { NotificationsController } from './notifications.controller';

@Module({
  imports: [EmailModule, SmsModule, PushModule],
  controllers: [NotificationsController],
  providers: [NotificationRepository, NotificationService],
  exports: [NotificationRepository, NotificationService],
})
export class NotificationsModule {}
