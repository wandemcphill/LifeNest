import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { ConsultationsModule } from '../consultations/consultations.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { WalletModule } from '../wallet/wallet.module';
import { PaymentsController } from './payments.controller';
import { PaymentService } from './payment.service';
import { PayoutService } from './payout.service';
import { PlatformPayoutService } from './platform-payout.service';
import { PaymentProviderRegistry } from './providers/provider-registry';

@Module({
  imports: [WalletModule, AuditModule, ConsultationsModule, NotificationsModule],
  controllers: [PaymentsController],
  providers: [
    { provide: PaymentProviderRegistry, useFactory: () => new PaymentProviderRegistry() },
    PaymentService,
    PayoutService,
    PlatformPayoutService,
  ],
  exports: [PaymentService, PayoutService, PlatformPayoutService, PaymentProviderRegistry],
})
export class PaymentsModule {}
