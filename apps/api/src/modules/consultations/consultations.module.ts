import { Module } from "@nestjs/common";
import { HealthcareMarketplacePersistenceModule } from "../healthcare-marketplace/healthcare-marketplace-persistence.module";
import { MedicalModule } from "../medical/medical.module";
import { PaymentsModule } from "../payments/payments.module";
import { ConsultationPaymentBridge } from "./consultation-payment.bridge";
import { ConsultationsController } from "./consultations.controller";
import { ConsultationService } from "./consultation.service";

@Module({
  imports: [MedicalModule, HealthcareMarketplacePersistenceModule, PaymentsModule],
  controllers: [ConsultationsController],
  providers: [ConsultationService, ConsultationPaymentBridge],
  exports: [ConsultationService],
})
export class ConsultationsModule {}
