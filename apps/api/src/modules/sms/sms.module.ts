import { Global, Module } from '@nestjs/common';
import { SmsService } from './sms.service';

/**
 * Global so any module (AuthModule, etc.) can inject SmsService without
 * re-importing, matching EmailModule's pattern.
 */
@Global()
@Module({
  providers: [SmsService],
  exports: [SmsService],
})
export class SmsModule {}
