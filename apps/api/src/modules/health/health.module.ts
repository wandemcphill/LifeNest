import { Module } from '@nestjs/common';
import { RedisModule } from '../redis/redis.module';
import { CoinsModule } from '../coins/coins.module';
import { WalletModule } from '../wallet/wallet.module';
import { HealthController } from './health.controller';

@Module({
  imports: [RedisModule, WalletModule, CoinsModule],
  controllers: [HealthController],
})
export class HealthModule {}
