import { Module } from '@nestjs/common';
import { EligibilityModule } from '../eligibility/eligibility.module';
import { DonorController } from './donor.controller';
import { DonorService } from './donor.service';

@Module({
  imports: [EligibilityModule],
  controllers: [DonorController],
  providers: [DonorService],
  exports: [DonorService],
})
export class DonorModule {}
