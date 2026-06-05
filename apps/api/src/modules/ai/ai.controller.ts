import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import {
  AiModerationService,
  MedicalOutputReviewRequest,
  MedicalTriageRequest,
} from '../ai-moderation/ai-moderation.service';
import {
  MedicineRecognitionRequest,
  MedicineRecognitionService,
} from './medicine-recognition.service';
import {
  CreateReportInterpretationRequest,
  ReportInterpretationService,
} from './report-interpretation.service';

@Controller('ai')
export class AiController {
  constructor(
    private readonly medicineRecognition: MedicineRecognitionService,
    private readonly aiModeration: AiModerationService,
    private readonly reportInterpretations: ReportInterpretationService,
  ) {}

  @Post('medicine-recognition')
  analyzeMedicineImage(@Body() body: MedicineRecognitionRequest | string) {
    return this.medicineRecognition.analyzeMedicineImage(body);
  }

  @Post('moderation/conversation')
  analyzeConversation(@Body() body: MedicalTriageRequest | string) {
    return this.aiModeration.analyzeConversation(body);
  }

  @Post('triage/danger')
  detectMedicalDanger(@Body() body: MedicalTriageRequest | string) {
    return this.aiModeration.detectMedicalDanger(body);
  }

  @Post('medical-output/review')
  assessMedicalOutput(@Body() body: MedicalOutputReviewRequest | string) {
    return this.aiModeration.assessMedicalOutput(body);
  }

  @Post('report-interpretations')
  createReportInterpretation(
    @Body() body: CreateReportInterpretationRequest | string,
  ) {
    return this.reportInterpretations.createInterpretation(body);
  }

  @Get('report-interpretations/:interpretationId')
  getReportInterpretation(@Param('interpretationId') interpretationId: string) {
    return this.reportInterpretations.getInterpretation(interpretationId);
  }
}
