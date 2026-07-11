import { Module } from '@nestjs/common';
import { HospitalDirectoryService } from '../hospital-directory/hospital-directory.service';
import { HospitalFacilitiesController } from './hospital-facilities.controller';
import { HospitalsController } from './hospitals.controller';

@Module({
  controllers: [HospitalsController, HospitalFacilitiesController],
  providers: [HospitalDirectoryService],
  exports: [HospitalDirectoryService],
})
export class HospitalsModule {}
