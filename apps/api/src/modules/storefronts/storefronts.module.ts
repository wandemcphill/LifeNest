import { Module } from '@nestjs/common';
import { ConsultationsModule } from '../consultations/consultations.module';
import { StorefrontsController } from './storefronts.controller';
import { StorefrontService } from './storefront.service';

@Module({
  imports: [ConsultationsModule],
  controllers: [StorefrontsController],
  providers: [StorefrontService],
  exports: [StorefrontService],
})
export class StorefrontsModule {}
