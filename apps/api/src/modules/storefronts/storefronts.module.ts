import { Module } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StorefrontsController } from './storefronts.controller';
import { StorefrontService } from './storefront.service';
import { STOREFRONT_DURABLE_STORE } from './storefront-durable-store.token';
import {
  PrismaStorefrontDurableStore,
  type StorefrontDurableStore,
} from './storefront-durable-store';

@Module({
  controllers: [StorefrontsController],
  providers: [
    StorefrontService,
    {
      // Production binding: Postgres-backed storefront tables shared by every API
      // instance, so storefronts, products, carts, orders, inventory, followers,
      // and ratings survive restart and are visible across nodes. When Prisma is
      // unavailable the store is undefined and StorefrontService falls back to a
      // single-instance in-memory store.
      provide: STOREFRONT_DURABLE_STORE,
      inject: [{ token: PrismaService, optional: true }],
      useFactory: (prisma?: PrismaService): StorefrontDurableStore | undefined =>
        prisma ? new PrismaStorefrontDurableStore(prisma as never) : undefined,
    },
  ],
  exports: [StorefrontService],
})
export class StorefrontsModule {}
