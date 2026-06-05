import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { AuditService } from './audit.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'moderator')
@Controller('audit')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  listEvents(
    @Query('actorId') actorId?: string,
    @Query('entityType') entityType?: string,
    @Query('action') action?: string,
    @Query('limit') limit?: string,
  ) {
    return this.audit.list({
      actorId,
      entityType,
      action,
      limit: this.parseLimit(limit),
    });
  }

  @Get('actors/:actorId')
  listActorEvents(@Param('actorId') actorId: string, @Query('limit') limit?: string) {
    return this.audit.listByActor(actorId, this.parseLimit(limit));
  }

  private parseLimit(limit?: string): number | undefined {
    const parsed = Number(limit);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
}
