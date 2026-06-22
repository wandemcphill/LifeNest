import { Module } from '@nestjs/common';
import { SupportEscalationService } from './support-escalation.service';
import { SupportEscalationsController } from './support-escalations.controller';

@Module({
  controllers: [SupportEscalationsController],
  providers: [SupportEscalationService],
  exports: [SupportEscalationService],
})
export class SupportEscalationsModule {}
