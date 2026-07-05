import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { ProtectedTransactionsModule } from '../protected-transactions/protected-transactions.module';
import { ContentLicenseController } from './content-license.controller';
import { ContentLicenseService } from './content-license.service';

@Module({
  // ProtectedTransactionsModule provides the escrow rails a license pays over —
  // no new money path (the split is the content_license commission category).
  imports: [OrganizationsModule, ProtectedTransactionsModule],
  controllers: [ContentLicenseController],
  providers: [ContentLicenseService],
  exports: [ContentLicenseService],
})
export class ContentLicenseModule {}
