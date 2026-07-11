import { Controller, Get, NotFoundException, Param } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator';
import { HospitalDirectoryService } from '../hospital-directory/hospital-directory.service';

// Public-facing facility directory/profile surface. Only approved hospitals
// are exposed here -- submitted/in_review/rejected/suspended entries stay
// admin-only (see HospitalsController under admin/hospitals).
@Public()
@Controller('hospitals')
export class HospitalFacilitiesController {
  constructor(private readonly hospitals: HospitalDirectoryService) {}

  @Get()
  list() {
    return this.hospitals.listHospitals('approved');
  }

  @Get(':id')
  get(@Param('id') id: string) {
    const hospital = this.hospitals.getHospital(id);
    if (!hospital || hospital.verificationStatus !== 'approved') {
      throw new NotFoundException(`Facility ${id} was not found.`);
    }

    return hospital;
  }
}
