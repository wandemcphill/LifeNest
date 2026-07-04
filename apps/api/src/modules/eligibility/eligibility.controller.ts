import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { RequireFeature } from '../feature-flags/feature-flag.decorator';
import { FeatureFlagsGuard } from '../feature-flags/feature-flags.guard';
import { EligibilityService } from './eligibility.service';
import { DonationKind, EligibilityAnswers } from './eligibility.core';

@UseGuards(FeatureFlagsGuard)
@RequireFeature('life_network')
@Controller('life/eligibility')
export class EligibilityController {
  constructor(private readonly eligibility: EligibilityService) {}

  @Post('check')
  check(
    @Body() body: { donationKind?: DonationKind; answers?: EligibilityAnswers },
  ) {
    return this.eligibility.check(body?.donationKind ?? 'blood', body?.answers ?? {});
  }
}
