import { Module } from '@nestjs/common';
import { ConsultationsModule } from '../consultations/consultations.module';
import { ConsultationService } from '../consultations/consultation.service';
import { StorefrontsController } from './storefronts.controller';
import { StorefrontService } from './storefront.service';

@Module({
  imports: [ConsultationsModule],
  controllers: [StorefrontsController],
  providers: [
    StorefrontService,
    { provide: 'ConsultationService', useExisting: ConsultationService },
  ],
  exports: [StorefrontService],
})
export class StorefrontsModule {}
