import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { PrivacyModule } from '../privacy/privacy.module';
import { ProtectedTransactionsModule } from '../protected-transactions/protected-transactions.module';
import { ContentLicenseController } from './content-license.controller';
import { ContentLicenseService } from './content-license.service';

@Module({
  // ProtectedTransactionsModule provides the escrow rails a license pays over —
  // no new money path (the split is the content_license commission category).
  // PrivacyModule backs the rightsCleared attestation with a real consent grant.
  imports: [OrganizationsModule, ProtectedTransactionsModule, PrivacyModule, AuditModule],
  controllers: [ContentLicenseController],
  providers: [ContentLicenseService],
  exports: [ContentLicenseService],
})
export class ContentLicenseModule {}
