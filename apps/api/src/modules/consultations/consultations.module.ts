import { Module, forwardRef } from "@nestjs/common";
import { HealthcareMarketplacePersistenceModule } from "../healthcare-marketplace/healthcare-marketplace-persistence.module";
import { MedicalModule } from "../medical/medical.module";
import { CareCircleModule } from "../care-circle/care-circle.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PaymentsModule } from "../payments/payments.module";
import { RoomsModule } from "../rooms/rooms.module";
import { ConsultationPaymentBridge } from "./consultation-payment.bridge";
import { ConsultationsController } from "./consultations.controller";
import { ConsultationService } from "./consultation.service";

@Module({
  imports: [
    MedicalModule,
    HealthcareMarketplacePersistenceModule,
    PaymentsModule,
    CareCircleModule,
    NotificationsModule,
    forwardRef(() => RoomsModule),
  ],
  controllers: [ConsultationsController],
  providers: [ConsultationService, ConsultationPaymentBridge],
  exports: [ConsultationService],
})
export class ConsultationsModule {}
