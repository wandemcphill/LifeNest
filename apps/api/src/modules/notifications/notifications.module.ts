import { Module } from '@nestjs/common';
import { QueueRegistryService } from '../redis/queue-registry.service';
import { NotificationRepository } from './notification.repository';
import { NotificationService } from './notification.service';
import { NotificationsController } from './notifications.controller';

@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationRepository,
    {
      provide: NotificationService,
      useFactory: (
        repository: NotificationRepository,
        queueRegistry: QueueRegistryService,
      ) => new NotificationService(undefined, repository, undefined, queueRegistry),
      inject: [NotificationRepository, QueueRegistryService],
    },
  ],
  exports: [NotificationRepository, NotificationService],
})
export class NotificationsModule {}
