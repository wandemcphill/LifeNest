import { Module } from '@nestjs/common';
import { HealthVaultController } from './health-vault.controller';
import { HealthVaultService } from './health-vault.service';

@Module({
  controllers: [HealthVaultController],
  providers: [HealthVaultService],
  exports: [HealthVaultService],
})
export class HealthVaultModule {}
