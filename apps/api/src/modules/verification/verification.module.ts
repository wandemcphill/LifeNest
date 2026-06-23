import { Module } from "@nestjs/common";
import { AuditModule } from "../audit/audit.module";
import { HealthcareMarketplacePersistenceModule } from "../healthcare-marketplace/healthcare-marketplace-persistence.module";
import { VerificationController } from "./verification.controller";
import { VerificationService } from "./verification.service";
import { ProfessionalRoleElevationService } from "./role-elevation.service";

@Module({
  imports: [HealthcareMarketplacePersistenceModule, AuditModule],
  controllers: [VerificationController],
  providers: [VerificationService, ProfessionalRoleElevationService],
  exports: [VerificationService],
})
export class VerificationModule {}
