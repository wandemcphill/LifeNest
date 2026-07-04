import { Body, Controller, Get, Post, Put, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RequireFeature } from '../feature-flags/feature-flag.decorator';
import { FeatureFlagsGuard } from '../feature-flags/feature-flags.guard';
import { BloodType, DonorService } from './donor.service';
import { DonationKind, EligibilityAnswers } from '../eligibility/eligibility.core';

@UseGuards(JwtAuthGuard, FeatureFlagsGuard)
@RequireFeature('life_network')
@Controller('donor')
export class DonorController {
  constructor(private readonly donor: DonorService) {}

  @Get('me')
  me(@CurrentUser() actor: RequestUser) {
    return this.donor.getProfile(actor.id);
  }

  @Put('me')
  update(
    @Body()
    body: {
      bloodType?: BloodType;
      isEmergencyResponder?: boolean;
      locationBucket?: string;
      consentedEmergencyMatching?: boolean;
    },
    @CurrentUser() actor: RequestUser,
  ) {
    return this.donor.updateProfile(actor.id, body ?? {});
  }

  @Post('me/eligibility')
  eligibility(
    @Body() body: { donationKind?: DonationKind; answers?: EligibilityAnswers },
    @CurrentUser() actor: RequestUser,
  ) {
    return this.donor.checkEligibility(
      actor.id,
      body?.donationKind ?? 'blood',
      body?.answers ?? {},
    );
  }
}
