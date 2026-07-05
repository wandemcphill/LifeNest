import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CoinsModule } from '../coins/coins.module';
import { OrgCommerceModule } from '../org-commerce/org-commerce.module';
import { PaymentsModule } from '../payments/payments.module';
import { PostingFeesModule } from '../posting-fees/posting-fees.module';
import { TippingModule } from '../tipping/tipping.module';
import { AdminEconomyController } from './admin-economy.controller';
import { AdminEconomyService } from './admin-economy.service';

@Module({
  imports: [TippingModule, CoinsModule, PostingFeesModule, PaymentsModule, OrgCommerceModule, AuditModule],
  controllers: [AdminEconomyController],
  providers: [AdminEconomyService],
  exports: [AdminEconomyService],
})
export class AdminEconomyModule {}
