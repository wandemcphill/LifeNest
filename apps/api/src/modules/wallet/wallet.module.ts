import { Module } from '@nestjs/common';
import { ResourceOwnerGuard } from '../../common/guards/resource-owner.guard';
import { AuditModule } from '../audit/audit.module';
import { WalletController } from './controllers/wallet.controller';
import { WalletService } from './wallet.service';

@Module({
  imports: [AuditModule],
  controllers: [WalletController],
  providers: [WalletService, ResourceOwnerGuard],
  exports: [WalletService],
})
export class WalletModule {}
