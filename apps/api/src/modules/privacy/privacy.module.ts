import { Module } from '@nestjs/common';
import { ConsentService } from './consent.service';
import { EncryptionService } from './encryption.service';
import { PhiRecordService } from './phi-record.service';

@Module({
  providers: [ConsentService, EncryptionService, PhiRecordService],
  exports: [ConsentService, EncryptionService, PhiRecordService],
})
export class PrivacyModule {}
