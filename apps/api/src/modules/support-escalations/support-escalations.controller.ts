import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SupportEscalationService } from './support-escalation.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'moderator')
@Controller('admin/support-escalations')
export class SupportEscalationsController {
  constructor(private readonly escalations: SupportEscalationService) {}

  @Get()
  list(@Query('status') status?: string) {
    return this.escalations.list(status);
  }

  @Post()
  create(
    @Body()
    body: { subject: string; category?: string; priority?: string; requesterId?: string; detail?: string },
  ) {
    return this.escalations.create(body);
  }

  @Post(':id/assign')
  assign(
    @Param('id') id: string,
    @Body() body: { staffId?: string },
    @CurrentUser() user?: RequestUser,
  ) {
    return this.escalations.assign(id, body?.staffId || (user?.id as string));
  }

  @Post(':id/resolve')
  resolve(@Param('id') id: string, @Body() body: { resolutionNote?: string }) {
    return this.escalations.resolve(id, body?.resolutionNote);
  }
}
