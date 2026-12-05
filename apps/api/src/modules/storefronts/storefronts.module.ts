import { Module } from '@nestjs/common';
import { ConsultationsModule } from '../consultations/consultations.module';
import { PaymentsModule } from '../payments/payments.module';
import { StorefrontPaymentBridge } from './storefront-payment.bridge';
import { StorefrontsController } from './storefronts.controller';
import { StorefrontService } from './storefront.service';

@Module({
  imports: [ConsultationsModule, PaymentsModule],
  controllers: [StorefrontsController],
  providers: [StorefrontService, StorefrontPaymentBridge],
  exports: [StorefrontService],
})
export class StorefrontsModule {}
