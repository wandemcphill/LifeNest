import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ObservabilityService } from './observability.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'moderator')
@Controller('ops/observability')
export class ObservabilityController {
  constructor(private readonly observability: ObservabilityService) {}

  @Get('coverage')
  coverage() {
    return this.observability.coverageReport();
  }

  @Get('metrics')
  metrics() {
    return this.observability.collectMetrics();
  }

  @Get('incidents')
  incidents() {
    return this.observability.generateIncidentSnapshots();
  }

  @Get('incidents/:kind')
  incident(@Param('kind') kind: any) {
    return this.observability.generateIncidentSnapshots(kind);
  }
}
