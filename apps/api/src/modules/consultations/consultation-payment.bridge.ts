import { Injectable, Optional, type OnModuleInit } from '@nestjs/common';
import { PaymentService } from '../payments/payment.service';
import { ConsultationService } from './consultation.service';

@Injectable()
export class ConsultationPaymentBridge implements OnModuleInit {
  constructor(
    private readonly consultations: ConsultationService,
    @Optional() private readonly payments?: PaymentService,
  ) {}

  onModuleInit() {
    this.payments?.registerConsultationPaidHandler((consultationId) => {
      if (!this.consultations.getConsultation(consultationId)) {
        return;
      }

      this.consultations.markConsultationPaid(consultationId);
    });
  }
}
