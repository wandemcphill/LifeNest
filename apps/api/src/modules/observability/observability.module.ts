import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { ModerationModule } from '../moderation/moderation.module';
import { PaymentsModule } from '../payments/payments.module';
import { ProtectedTransactionsModule } from '../protected-transactions/protected-transactions.module';
import { RedisModule } from '../redis/redis.module';
import { VerificationModule } from '../verification/verification.module';
import { WalletModule } from '../wallet/wallet.module';
import { ObservabilityController } from './observability.controller';
import { ObservabilityService } from './observability.service';

@Module({
  imports: [
    PrismaModule,
    RedisModule,
    PaymentsModule,
    ProtectedTransactionsModule,
    WalletModule,
    ModerationModule,
    VerificationModule,
  ],
  controllers: [ObservabilityController],
  providers: [ObservabilityService],
  exports: [ObservabilityService],
})
export class ObservabilityModule {}
