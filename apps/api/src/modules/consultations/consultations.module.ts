import { Module } from "@nestjs/common";
import { HealthcareMarketplacePersistenceModule } from "../healthcare-marketplace/healthcare-marketplace-persistence.module";
import { MedicalModule } from "../medical/medical.module";
import { OrganizationsModule } from "../organizations/organizations.module";
import { ConsultationsController } from "./consultations.controller";
import { ConsultationService } from "./consultation.service";

@Module({
  imports: [MedicalModule, HealthcareMarketplacePersistenceModule, OrganizationsModule],
  controllers: [ConsultationsController],
  providers: [ConsultationService],
  exports: [ConsultationService],
})
export class ConsultationsModule {}
