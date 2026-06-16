import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CoinsModule } from '../coins/coins.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TippingModule } from '../tipping/tipping.module';
import { WalletModule } from '../wallet/wallet.module';
import { LivestreamBoostService } from './livestream-boost.service';
import { LivestreamBoostsController } from './livestream-boosts.controller';

@Module({
  imports: [WalletModule, CoinsModule, TippingModule, NotificationsModule, AuditModule],
  controllers: [LivestreamBoostsController],
  providers: [LivestreamBoostService],
  exports: [LivestreamBoostService],
})
export class LivestreamBoostsModule {}
