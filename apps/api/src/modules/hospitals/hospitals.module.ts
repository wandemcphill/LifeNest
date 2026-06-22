import { Module } from '@nestjs/common';
import { HospitalDirectoryService } from '../hospital-directory/hospital-directory.service';
import { HospitalsController } from './hospitals.controller';

@Module({
  controllers: [HospitalsController],
  providers: [HospitalDirectoryService],
  exports: [HospitalDirectoryService],
})
export class HospitalsModule {}
