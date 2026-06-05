import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { HealthcareMarketplacePersistenceModule } from "../healthcare-marketplace/healthcare-marketplace-persistence.module";
import { HospitalDirectoryService } from "../hospital-directory/hospital-directory.service";
import { LabDirectoryService } from "../lab-directory/lab-directory.service";
import { PharmacyVerificationService } from "../pharmacy-verification/pharmacy-verification.service";
import { ProfessionalService } from "../professionals/professional.service";
import { SearchModule } from "../search/search.module";
import { MedicalController } from "./medical.controller";
import { MedicalSearchService } from "./medical-search.service";

@Module({
  imports: [SearchModule, HealthcareMarketplacePersistenceModule, AuditModule],
  controllers: [MedicalController],
  providers: [
    HospitalDirectoryService,
    LabDirectoryService,
    PharmacyVerificationService,
    ProfessionalService,
    MedicalSearchService,
  ],
  exports: [
    HospitalDirectoryService,
    LabDirectoryService,
    PharmacyVerificationService,
    ProfessionalService,
    MedicalSearchService,
  ],
})
export class MedicalModule {}
