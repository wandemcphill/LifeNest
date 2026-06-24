import { Module } from '@nestjs/common';
import { WalletModule } from '../wallet/wallet.module';
import { TippingController } from './tipping.controller';
import { TippingService } from './tipping.service';
import { TipCommissionConfig } from './tip-commission.config';
import { TipReconciliationService } from './tip-reconciliation.service';
import { CreatorEarningsReleaseService } from './creator-earnings-release.service';

@Module({
  imports: [WalletModule],
  controllers: [TippingController],
  providers: [
    { provide: TipCommissionConfig, useFactory: () => new TipCommissionConfig() },
    TippingService,
    // R4 — reverses orphaned tip debits left by a crash before the Tip row commits.
    TipReconciliationService,
    // R5 — releases held creator earnings to the creator wallet once the hold ends.
    CreatorEarningsReleaseService,
  ],
  exports: [
    TippingService,
    TipCommissionConfig,
    TipReconciliationService,
    CreatorEarningsReleaseService,
  ],
})
export class TippingModule {}
