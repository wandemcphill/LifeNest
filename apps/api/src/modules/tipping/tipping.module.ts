import { Module } from '@nestjs/common';
import { WalletModule } from '../wallet/wallet.module';
import { TippingController } from './tipping.controller';
import { TippingService } from './tipping.service';

@Module({
  imports: [WalletModule],
  controllers: [TippingController],
  providers: [TippingService],
  exports: [TippingService],
})
export class TippingModule {}
