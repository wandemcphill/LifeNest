import { Body, Controller, Post } from '@nestjs/common';
import { EligibilityService } from './eligibility.service';
import { DonationKind, EligibilityAnswers } from './eligibility.core';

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
