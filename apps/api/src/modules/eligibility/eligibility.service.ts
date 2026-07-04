import { Injectable } from '@nestjs/common';
import {
  checkEligibility,
  DonationKind,
  EligibilityAnswers,
  EligibilityCheckResult,
} from './eligibility.core';

/**
 * Thin injectable wrapper around the decorator-free eligibility core, so the
 * API, mobile UI, and AI assistant all resolve eligibility through one source of
 * truth. Educational only — a verified facility performs the final screening.
 */
@Injectable()
export class EligibilityService {
  check(
    donationKind: DonationKind,
    answers: EligibilityAnswers = {},
  ): EligibilityCheckResult {
    return checkEligibility(donationKind, answers);
  }
}
