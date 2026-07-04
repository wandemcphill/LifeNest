import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EligibilityService } from '../eligibility/eligibility.service';
import {
  DonationKind,
  EligibilityAnswers,
  EligibilityCheckResult,
} from '../eligibility/eligibility.core';

export type BloodType =
  | 'O-'
  | 'O+'
  | 'A-'
  | 'A+'
  | 'B-'
  | 'B+'
  | 'AB-'
  | 'AB+';

export interface DonorProfile {
  userId: string;
  bloodType?: BloodType;
  isEmergencyResponder: boolean;
  // Coarse location bucket only — exact coordinates never leave the device.
  locationBucket?: string;
  lastDonationAt?: string;
  lifetimeDonations: number;
  consentedEmergencyMatching: boolean;
  nextEligibleAt?: string; // derived
  updatedAt: string;
}

const BLOOD_DONATION_INTERVAL_DAYS = 90;

/**
 * Donor identity: blood type, emergency-responder opt-in, coarse location, and
 * donation history. The donor card and history are the foundation the emergency
 * matching engine (Phase 2) builds on. In-memory authoritative + best-effort
 * Prisma persistence.
 */
@Injectable()
export class DonorService {
  private readonly profiles = new Map<string, DonorProfile>();

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly eligibility?: EligibilityService,
  ) {}

  getProfile(userId: string): DonorProfile {
    const existing = this.profiles.get(userId);
    if (existing) {
      return this.withDerived(existing);
    }
    const created: DonorProfile = {
      userId,
      isEmergencyResponder: false,
      lifetimeDonations: 0,
      consentedEmergencyMatching: false,
      updatedAt: new Date().toISOString(),
    };
    this.profiles.set(userId, created);
    return this.withDerived(created);
  }

  updateProfile(
    userId: string,
    patch: Partial<
      Pick<
        DonorProfile,
        | 'bloodType'
        | 'isEmergencyResponder'
        | 'locationBucket'
        | 'consentedEmergencyMatching'
      >
    >,
  ): DonorProfile {
    const profile = this.getRaw(userId);
    if (patch.bloodType !== undefined) profile.bloodType = patch.bloodType;
    if (patch.isEmergencyResponder !== undefined)
      profile.isEmergencyResponder = patch.isEmergencyResponder;
    if (patch.locationBucket !== undefined)
      profile.locationBucket = patch.locationBucket;
    if (patch.consentedEmergencyMatching !== undefined)
      profile.consentedEmergencyMatching = patch.consentedEmergencyMatching;
    profile.updatedAt = new Date().toISOString();
    void this.persist(profile);
    return this.withDerived(profile);
  }

  /**
   * Records a completed donation. In production this is attributed by a verified
   * facility (the impact-closure loop), never self-reported for impact.
   */
  recordDonation(userId: string, at: string = new Date().toISOString()): DonorProfile {
    const profile = this.getRaw(userId);
    profile.lastDonationAt = at;
    profile.lifetimeDonations += 1;
    profile.updatedAt = new Date().toISOString();
    void this.persist(profile);
    return this.withDerived(profile);
  }

  /**
   * Runs an eligibility check, folding the donor's stored last-donation date into
   * the answers so the "days since last donation" rule is applied automatically.
   */
  checkEligibility(
    userId: string,
    donationKind: DonationKind,
    answers: EligibilityAnswers = {},
  ): EligibilityCheckResult {
    const profile = this.profiles.get(userId);
    const merged: EligibilityAnswers = {
      ...answers,
      daysSinceLastDonation:
        answers.daysSinceLastDonation ??
        this.daysSince(profile?.lastDonationAt),
    };
    if (!this.eligibility) {
      // Should not happen in wiring; fail safe to needs_review.
      return {
        result: 'needs_review',
        reasons: ['Eligibility service unavailable.'],
        educational:
          'A verified blood bank or clinic will confirm your eligibility.',
      };
    }
    return this.eligibility.check(donationKind, merged);
  }

  private getRaw(userId: string): DonorProfile {
    this.getProfile(userId); // ensure exists
    return this.profiles.get(userId)!;
  }

  private withDerived(profile: DonorProfile): DonorProfile {
    let nextEligibleAt: string | undefined;
    if (profile.lastDonationAt) {
      nextEligibleAt = new Date(
        new Date(profile.lastDonationAt).getTime() +
          BLOOD_DONATION_INTERVAL_DAYS * 24 * 60 * 60 * 1000,
      ).toISOString();
    }
    return { ...profile, nextEligibleAt };
  }

  private daysSince(iso?: string): number | undefined {
    if (!iso) return undefined;
    const ms = Date.now() - new Date(iso).getTime();
    return Math.max(0, Math.floor(ms / (24 * 60 * 60 * 1000)));
  }

  private async persist(profile: DonorProfile): Promise<void> {
    const db = this.prisma as any;
    if (!db?.donorProfile?.upsert) {
      return;
    }
    try {
      const data = {
        bloodType: profile.bloodType,
        isEmergencyResponder: profile.isEmergencyResponder,
        locationBucket: profile.locationBucket,
        lastDonationAt: profile.lastDonationAt
          ? new Date(profile.lastDonationAt)
          : null,
        lifetimeDonations: profile.lifetimeDonations,
        consentedEmergencyMatching: profile.consentedEmergencyMatching,
      };
      await db.donorProfile.upsert({
        where: { userId: profile.userId },
        update: data,
        create: { userId: profile.userId, ...data },
      });
    } catch {
      // best-effort
    }
  }
}
