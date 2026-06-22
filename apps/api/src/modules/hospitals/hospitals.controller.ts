import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  HospitalDirectoryService,
  type HospitalVerificationState,
} from '../hospital-directory/hospital-directory.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('admin/hospitals')
export class HospitalsController {
  constructor(private readonly hospitals: HospitalDirectoryService) {}

  @Get()
  list(@Query('status') status?: HospitalVerificationState) {
    return this.hospitals.listHospitals(status);
  }

  @Get('services')
  services() {
    return { services: this.hospitals.listHospitalServices() };
  }

  @Post()
  register(@Body() body: { name?: string; address?: string; services?: string[] }) {
    return this.hospitals.registerHospital(body ?? {});
  }

  @Post(':id/review')
  beginReview(@Param('id') id: string) {
    return this.hospitals.beginHospitalReview(id);
  }

  @Post(':id/approve')
  approve(@Param('id') id: string) {
    return this.hospitals.approveHospital(id);
  }

  @Post(':id/reject')
  reject(@Param('id') id: string) {
    return this.hospitals.rejectHospital(id);
  }

  @Post(':id/suspend')
  suspend(@Param('id') id: string) {
    return this.hospitals.suspendHospital(id);
  }
}
