import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { ProtectedTransactionsModule } from '../protected-transactions/protected-transactions.module';
import { OrgCommerceCommissionConfig } from './org-commerce-commission.config';
import { OrgCommerceController } from './org-commerce.controller';
import { OrgCommerceService } from './org-commerce.service';

@Module({
  // ProtectedTransactionsModule provides the escrow rails a booking pays over —
  // no new money path, we reuse protected-transactions + wallet + payments.
  imports: [OrganizationsModule, ProtectedTransactionsModule],
  controllers: [OrgCommerceController],
  providers: [
    OrgCommerceService,
    // Singleton so the admin economy panel and the service share one instance.
    { provide: OrgCommerceCommissionConfig, useFactory: () => new OrgCommerceCommissionConfig() },
  ],
  exports: [OrgCommerceService, OrgCommerceCommissionConfig],
})
export class OrgCommerceModule {}
