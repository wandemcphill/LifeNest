import { Global, Module } from '@nestjs/common';
import { CommissionPolicyService } from './commission-policy.service';

// Global so wallet/payments/tipping and the admin economy panel all share one
// instance — the single source of truth for take-rates.
@Global()
@Module({
  providers: [
    { provide: CommissionPolicyService, useFactory: () => new CommissionPolicyService() },
  ],
  exports: [CommissionPolicyService],
})
export class CommissionPolicyModule {}
