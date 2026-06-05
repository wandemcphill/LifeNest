import { Module } from '@nestjs/common';
import { AiModerationService } from '../ai-moderation/ai-moderation.service';
import { AiController } from './ai.controller';
import { MedicineRecognitionService } from './medicine-recognition.service';
import { ReportInterpretationService } from './report-interpretation.service';

@Module({
  controllers: [AiController],
  providers: [
    MedicineRecognitionService,
    AiModerationService,
    ReportInterpretationService,
  ],
  exports: [
    MedicineRecognitionService,
    AiModerationService,
    ReportInterpretationService,
  ],
})
export class AiModule {}
