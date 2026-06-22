import { Global, Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QueueRegistryService } from '../redis/queue-registry.service';
import { EmailService } from './email.service';

/**
 * Global so any module (AuthModule, etc.) can inject EmailService without
 * re-importing. RedisModule is also @Global, so QueueRegistryService resolves.
 */
@Global()
@Module({
  providers: [
    {
      provide: EmailService,
      useFactory: (prisma: PrismaService, queueRegistry: QueueRegistryService) =>
        new EmailService(prisma, queueRegistry),
      inject: [PrismaService, QueueRegistryService],
    },
  ],
  exports: [EmailService],
})
export class EmailModule {}
