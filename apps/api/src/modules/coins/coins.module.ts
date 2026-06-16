import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PaymentsModule } from '../payments/payments.module';
import { TippingModule } from '../tipping/tipping.module';
import { WalletModule } from '../wallet/wallet.module';
import { CoinConversionService } from './coin-conversion.service';
import { CoinLedgerService } from './coin-ledger.service';
import { CoinPurchaseService } from './coin-purchase.service';
import { CoinTippingService } from './coin-tipping.service';
import { CoinsController } from './coins.controller';

@Module({
  imports: [PaymentsModule, WalletModule, NotificationsModule, AuditModule, TippingModule],
  controllers: [CoinsController],
  providers: [CoinLedgerService, CoinPurchaseService, CoinConversionService, CoinTippingService],
  exports: [CoinLedgerService, CoinPurchaseService, CoinConversionService, CoinTippingService],
})
export class CoinsModule {}
