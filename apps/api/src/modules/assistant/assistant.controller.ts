import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AssistantContext, AssistantService } from './assistant.service';

@UseGuards(JwtAuthGuard)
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
