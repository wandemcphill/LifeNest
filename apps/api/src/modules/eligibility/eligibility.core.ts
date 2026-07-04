// Donation eligibility rules engine — DECORATOR-FREE CORE.
//
// This is the single source of truth for eligibility, shared by the API, the
// mobile UI, and the AI assistant. It is EDUCATIONAL ONLY: it never clears a
// person to donate — a verified facility always performs the final screening.
// Rules are conservative deferrals aligned with common blood-donation guidance;
// confirm specifics with a medical advisor. Not medical advice.

export type DonationKind =
  | 'blood'
  | 'plasma'
  | 'platelets'
  | 'stem_cell'
  | 'bone_marrow'
  | 'cord_blood';

export type EligibilityResult =
  | 'eligible'
  | 'deferred_temporary'
  | 'deferred_permanent'
  | 'needs_review';

export interface EligibilityAnswers {
  readonly ageYears?: number;
  readonly weightKg?: number;
  readonly daysSinceLastDonation?: number;
  readonly hadMalariaRecently?: boolean; // within ~3 months / symptomatic
  readonly isPregnantOrRecentlyPostpartum?: boolean;
  readonly recentTattooOrPiercing?: boolean; // within ~6 months
  readonly recentSurgery?: boolean; // within ~6 months
  readonly hivPositive?: boolean;
  readonly hepatitisPositive?: boolean; // B or C
  readonly recentHighRiskTravel?: boolean; // within ~1 month
  readonly feelingUnwellToday?: boolean;
}

export interface EligibilityCheckResult {
  readonly result: EligibilityResult;
  readonly reasons: string[]; // human-readable deferral reasons
  readonly nextEligibleAt?: string; // ISO, when a temporary deferral clears
  readonly educational: string;
}

const MIN_INTERVAL_DAYS: Record<DonationKind, number> = {
  blood: 90,
  plasma: 14,
  platelets: 14,
  stem_cell: 0,
  bone_marrow: 0,
  cord_blood: 0,
};

const EDUCATIONAL =
  'This is general guidance only. A verified blood bank or clinic will confirm your ' +
  'eligibility with a short screening before you donate.';

function isoInDays(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function checkEligibility(
  donationKind: DonationKind,
  answers: EligibilityAnswers = {},
): EligibilityCheckResult {
  const reasons: string[] = [];

  // Permanent deferrals (safety-critical).
  if (answers.hivPositive) {
    reasons.push('A positive HIV status permanently defers donation.');
  }
  if (answers.hepatitisPositive) {
    reasons.push('A positive hepatitis B or C status permanently defers donation.');
  }
  if (reasons.length > 0) {
    return {
      result: 'deferred_permanent',
      reasons,
      educational: EDUCATIONAL,
    };
  }

  // Facility review (age / weight thresholds vary by centre).
  if (answers.ageYears !== undefined && (answers.ageYears < 18 || answers.ageYears > 65)) {
    reasons.push('Donors are typically 18–65; a facility will assess your case.');
  }
  if (answers.weightKg !== undefined && answers.weightKg < 50) {
    reasons.push('A minimum weight (around 50kg) is usually required.');
  }

  // Temporary deferrals with an approximate clear date.
  let deferDays = 0;
  const interval = MIN_INTERVAL_DAYS[donationKind];
  if (
    answers.daysSinceLastDonation !== undefined &&
    interval > 0 &&
    answers.daysSinceLastDonation < interval
  ) {
    const remaining = interval - answers.daysSinceLastDonation;
    deferDays = Math.max(deferDays, remaining);
    reasons.push(
      `You need about ${interval} days between ${donationKind} donations (${remaining} to go).`,
    );
  }
  if (answers.hadMalariaRecently) {
    deferDays = Math.max(deferDays, 90);
    reasons.push('Recent malaria requires a temporary wait after full recovery.');
  }
  if (answers.isPregnantOrRecentlyPostpartum) {
    deferDays = Math.max(deferDays, 180);
    reasons.push('Pregnancy and the months after birth require a temporary wait.');
  }
  if (answers.recentTattooOrPiercing) {
    deferDays = Math.max(deferDays, 180);
    reasons.push('A recent tattoo or piercing requires a temporary wait.');
  }
  if (answers.recentSurgery) {
    deferDays = Math.max(deferDays, 180);
    reasons.push('Recent surgery requires a temporary wait and facility review.');
  }
  if (answers.recentHighRiskTravel) {
    deferDays = Math.max(deferDays, 28);
    reasons.push('Recent travel to some regions requires a short wait.');
  }
  if (answers.feelingUnwellToday) {
    deferDays = Math.max(deferDays, 7);
    reasons.push('Please wait until you feel well before donating.');
  }

  if (reasons.length === 0) {
    return {
      result: 'eligible',
      reasons: [],
      educational: EDUCATIONAL,
    };
  }

  // Age/weight without a temporary clock → facility review.
  if (deferDays === 0) {
    return { result: 'needs_review', reasons, educational: EDUCATIONAL };
  }

  return {
    result: 'deferred_temporary',
    reasons,
    nextEligibleAt: isoInDays(deferDays),
    educational: EDUCATIONAL,
  };
}
