import { Module } from '@nestjs/common';
import { HealthVaultEncryptionService } from './health-vault-encryption.service';
import { HealthVaultController } from './health-vault.controller';
import { HealthVaultService } from './health-vault.service';

@Module({
  controllers: [HealthVaultController],
  providers: [HealthVaultService, HealthVaultEncryptionService],
  exports: [HealthVaultService],
})
export class HealthVaultModule {}
