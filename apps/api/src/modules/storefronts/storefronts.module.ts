import { Module } from '@nestjs/common';
import { StorefrontsController } from './storefronts.controller';
import { StorefrontService } from './storefront.service';

@Module({
  controllers: [StorefrontsController],
  providers: [StorefrontService],
  exports: [StorefrontService],
})
export class StorefrontsModule {}
