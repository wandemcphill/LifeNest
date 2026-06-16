import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SubscriptionService } from './subscription.service';
import { SubscriptionExpiryScheduler } from './subscription-expiry.scheduler';
import { SubscriptionsController } from './subscriptions.controller';
import { SUBSCRIPTION_DURABLE_STORE } from './subscription-durable-store.token';
import {
  PrismaSubscriptionDurableStore,
  type SubscriptionDurableStore,
} from './subscription-durable-store';

@Module({
  controllers: [SubscriptionsController],
  providers: [
    SubscriptionService,
    SubscriptionExpiryScheduler,
    {
      // Production binding: a Postgres-backed `Subscription` table shared by every
      // API instance, so subscription rows survive restart and are visible across
      // nodes. When Prisma is unavailable the store is undefined and
      // SubscriptionService falls back to a single-instance in-memory store.
      provide: SUBSCRIPTION_DURABLE_STORE,
      inject: [{ token: PrismaService, optional: true }],
      useFactory: (prisma?: PrismaService): SubscriptionDurableStore | undefined =>
        prisma ? new PrismaSubscriptionDurableStore(prisma as never) : undefined,
    },
  ],
  exports: [SubscriptionService],
})
export class SubscriptionsModule {}
