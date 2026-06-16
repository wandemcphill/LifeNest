import { Module } from '@nestjs/common';
import { WalletModule } from '../wallet/wallet.module';
import { TippingController } from './tipping.controller';
import { TippingService } from './tipping.service';
import { TipCommissionConfig } from './tip-commission.config';

@Module({
  imports: [WalletModule],
  controllers: [TippingController],
  providers: [
    { provide: TipCommissionConfig, useFactory: () => new TipCommissionConfig() },
    TippingService,
  ],
  exports: [TippingService, TipCommissionConfig],
})
export class TippingModule {}
