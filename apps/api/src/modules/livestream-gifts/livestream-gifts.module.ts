import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { CoinsModule } from '../coins/coins.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TippingModule } from '../tipping/tipping.module';
import { WalletModule } from '../wallet/wallet.module';
import { LivestreamGiftService } from './livestream-gift.service';
import { LivestreamGiftsController } from './livestream-gifts.controller';

@Module({
  imports: [WalletModule, CoinsModule, TippingModule, NotificationsModule, AuditModule],
  controllers: [LivestreamGiftsController],
  providers: [LivestreamGiftService],
  exports: [LivestreamGiftService],
})
export class LivestreamGiftsModule {}
