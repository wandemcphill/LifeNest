import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module';
import { WalletModule } from '../wallet/wallet.module';
import { TreasuryController } from './treasury.controller';
import { TreasuryService } from './treasury.service';
import { TreasurySweepScheduler } from './treasury-sweep.scheduler';

@Module({
  imports: [WalletModule, PaymentsModule],
  controllers: [TreasuryController],
  providers: [TreasuryService, TreasurySweepScheduler],
  exports: [TreasuryService],
})
export class TreasuryModule {}
