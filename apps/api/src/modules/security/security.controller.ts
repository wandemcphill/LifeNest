import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SecurityService } from './security.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'moderator')
@Controller('security')
export class SecurityController {
  constructor(private readonly security: SecurityService) {}

  @Get('signals')
  listSignals(@Query('subjectId') subjectId?: string) {
    return this.security.listSignals(subjectId);
  }

  @Get('signals/:subjectId')
  getSubjectSignals(@Param('subjectId') subjectId: string) {
    return this.security.detectSuspiciousActivity(subjectId);
  }

  @Get('rate-limits')
  listRateLimits(@Query('key') key?: string) {
    return this.security.listRateLimitBuckets(key);
  }
}
