import { Module } from '@nestjs/common';
import { OrganizationsModule } from '../organizations/organizations.module';
import { OrgCommerceController } from './org-commerce.controller';
import { OrgCommerceService } from './org-commerce.service';

@Module({
  imports: [OrganizationsModule],
  controllers: [OrgCommerceController],
  providers: [OrgCommerceService],
  exports: [OrgCommerceService],
})
export class OrgCommerceModule {}
