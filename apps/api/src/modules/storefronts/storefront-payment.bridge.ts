import { Injectable, Optional, type OnModuleInit } from '@nestjs/common';
import { PaymentService } from '../payments/payment.service';
import { StorefrontService } from './storefront.service';

@Injectable()
export class StorefrontPaymentBridge implements OnModuleInit {
  constructor(
    private readonly storefronts: StorefrontService,
    @Optional() private readonly payments?: PaymentService,
  ) {}

  onModuleInit() {
    this.payments?.registerStorefrontPaidHandler(async (proof) => {
      await this.storefronts.applySettledStorefrontPayment(proof);
    });
  }
}
