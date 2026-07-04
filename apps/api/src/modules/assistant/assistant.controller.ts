import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequireFeature } from '../feature-flags/feature-flag.decorator';
import { FeatureFlagsGuard } from '../feature-flags/feature-flags.guard';
import { AssistantContext, AssistantService } from './assistant.service';

@UseGuards(JwtAuthGuard, FeatureFlagsGuard)
@RequireFeature('ai_assistant')
@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Post('message')
  message(@Body() body: { context?: AssistantContext; message?: string }) {
    return this.assistant.reply({
      context: body?.context ?? 'general',
      message: body?.message ?? '',
    });
  }
}
