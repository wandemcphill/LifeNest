
import { BadRequestException, Injectable } from '@nestjs/common';

export type UserDistrictCode =
  | 'vively'
  | 'thrivemen'
  | 'nextgen'
  | 'medsphere'
  | 'herbalnest'
  | 'fitcircle';

export interface DistrictMembership {
  district: UserDistrictCode;
  joinedAt: string;
  primary: boolean;
  interests: string[];
}

export interface CreatorRoomRental {
  id: string;
  district: UserDistrictCode;
  roomType: 'creator_room' | 'support_room' | 'fitness_room';
  rentedAt: string;
  expiresAt?: string;
  active: boolean;
}

export interface UserProfile {
  id: string;
  displayName: string;
  bio?: string;
  avatarUrl?: string;
  roles: string[];
  primaryDistrict: UserDistrictCode;
  followers: number;
  activeSubscribers: number;
  roomsOwned: number;
  districtMemberships: DistrictMembership[];
  creatorRoomRentals: CreatorRoomRental[];
  creatorStatus: {
    normalUserFirst: true;
    creatorEligible: boolean;
    roomsRented: number;
    needsRoomRental: boolean;
  };
  onboarding: {
    districtSelected: boolean;
    interestsSelected: boolean;
    safetyConsentAccepted: boolean;
    profileComplete: boolean;
    parentGuardianReviewRequested: boolean;
  };
  updatedAt: string;
}

const DISTRICTS: UserDistrictCode[] = [
  'vively',
  'thrivemen',
  'nextgen',
  'medsphere',
  'herbalnest',
  'fitcircle',
];

@Injectable()
export class UserService {
  private readonly profiles = new Map<string, UserProfile>();

  getProfile(userId: string) {
    return this.cloneProfile(this.ensureProfile(userId));
  }

  listProfiles() {
    return Array.from(this.profiles.values()).map((profile) => this.cloneProfile(profile));
  }

  updateProfile(
    userId: string,
    input: {
      displayName?: string;
      bio?: string;
      avatarUrl?: string;
      safetyConsentAccepted?: boolean;
      parentGuardianReviewRequested?: boolean;
    } = {},
  ) {
    const profile = this.ensureProfile(userId);
    const updated = this.saveProfile({
      ...profile,
      displayName: this.cleanString(input.displayName) || profile.displayName,
      bio: input.bio === undefined ? profile.bio : this.cleanString(input.bio),
      avatarUrl: input.avatarUrl === undefined ? profile.avatarUrl : this.cleanString(input.avatarUrl),
      onboarding: {
        ...profile.onboarding,
        safetyConsentAccepted:
          input.safetyConsentAccepted === undefined
            ? profile.onboarding.safetyConsentAccepted
            : input.safetyConsentAccepted === true,
        parentGuardianReviewRequested:
          input.parentGuardianReviewRequested === undefined
            ? profile.onboarding.parentGuardianReviewRequested
            : input.parentGuardianReviewRequested === true,
      },
      updatedAt: new Date().toISOString(),
    });

    return this.cloneProfile(updated);
  }

  selectDistrict(userId: string, district: UserDistrictCode, interests: string[] = []) {
    const profile = this.ensureProfile(userId);
    const canonicalDistrict = this.assertDistrict(district);
    const now = new Date().toISOString();
    const currentMembership = profile.districtMemberships.find(
      (membership) => membership.district === canonicalDistrict,
    );
    const nextMemberships = profile.districtMemberships
      .filter((membership) => membership.district !== canonicalDistrict)
      .map((membership) => ({ ...membership, primary: false }));
    const membership: DistrictMembership = {
      district: canonicalDistrict,
      joinedAt: currentMembership?.joinedAt || now,
      primary: true,
      interests: this.uniqueStrings([
        ...(currentMembership?.interests || []),
        ...interests,
      ]),
    };
    const updated = this.saveProfile({
      ...profile,
      primaryDistrict: canonicalDistrict,
      districtMemberships: [membership, ...nextMemberships],
      onboarding: {
        ...profile.onboarding,
        districtSelected: true,
        interestsSelected:
          profile.onboarding.interestsSelected || membership.interests.length > 0,
      },
      updatedAt: now,
    });

    return this.cloneProfile(updated);
  }

  addDistrictInterests(userId: string, district: UserDistrictCode, interests: string[] = []) {
    const profile = this.ensureProfile(userId);
    const canonicalDistrict = this.assertDistrict(district);
    const cleanInterests = this.uniqueStrings(interests);

    if (cleanInterests.length === 0) {
      throw new BadRequestException('At least one interest is required.');
    }

    const hasMembership = profile.districtMemberships.some(
      (membership) => membership.district === canonicalDistrict,
    );
    const baseProfile = hasMembership
      ? profile
      : this.saveProfile({
          ...profile,
          primaryDistrict: canonicalDistrict,
          districtMemberships: [
            {
              district: canonicalDistrict,
              joinedAt: new Date().toISOString(),
              primary: true,
              interests: [],
            },
            ...profile.districtMemberships.map((membership) => ({
              ...membership,
              primary: false,
            })),
          ],
          onboarding: {
            ...profile.onboarding,
            districtSelected: true,
          },
          updatedAt: new Date().toISOString(),
        });
    const updatedMemberships = baseProfile.districtMemberships.map((membership) => {
      if (membership.district !== canonicalDistrict) {
        return membership;
      }

      return {
        ...membership,
        interests: this.uniqueStrings([...membership.interests, ...cleanInterests]),
      };
    });
    const updated = this.saveProfile({
      ...baseProfile,
      districtMemberships: updatedMemberships,
      onboarding: {
        ...baseProfile.onboarding,
        interestsSelected: true,
      },
      updatedAt: new Date().toISOString(),
    });

    return this.cloneProfile(updated);
  }

  rentCreatorRoom(
    userId: string,
    input: {
      district?: UserDistrictCode;
      roomType?: CreatorRoomRental['roomType'];
      expiresAt?: string;
    } = {},
  ) {
    const profile = this.ensureProfile(userId);
    const district = this.assertDistrict(input.district || profile.primaryDistrict);
    const roomType = input.roomType || 'creator_room';

    if (!['creator_room', 'support_room', 'fitness_room'].includes(roomType)) {
      throw new BadRequestException('Creator room rental type is invalid.');
    }

    const rental: CreatorRoomRental = {
      id: `room-rental-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      district,
      roomType,
      rentedAt: new Date().toISOString(),
      expiresAt: input.expiresAt,
      active: true,
    };
    const roles = profile.roles.includes('creator')
      ? profile.roles
      : [...profile.roles, 'creator'];
    const updated = this.saveProfile({
      ...profile,
      roles,
      roomsOwned: profile.roomsOwned + 1,
      creatorRoomRentals: [...profile.creatorRoomRentals, rental],
      updatedAt: rental.rentedAt,
    });

    return {
      rental,
      profile: this.cloneProfile(updated),
      creatorRule: 'Users become creators only after renting rooms.',
    };
  }

  getOnboardingState(userId: string) {
    const profile = this.ensureProfile(userId);
    return {
      userId,
      ...profile.onboarding,
      primaryDistrict: profile.primaryDistrict,
      nextSteps: this.onboardingNextSteps(profile),
    };
  }

  private ensureProfile(userId: string) {
    const id = this.cleanString(userId);

    if (!id) {
      throw new BadRequestException('User id is required.');
    }

    const existing = this.profiles.get(id);

    if (existing) {
      return existing;
    }

    const now = new Date().toISOString();
    const profile: UserProfile = {
      id,
      displayName: 'LifeNest Member',
      roles: ['user'],
      primaryDistrict: 'vively',
      followers: 2104,
      activeSubscribers: 182,
      roomsOwned: 0,
      districtMemberships: [
        {
          district: 'vively',
          joinedAt: now,
          primary: true,
          interests: [],
        },
      ],
      creatorRoomRentals: [],
      creatorStatus: {
        normalUserFirst: true,
        creatorEligible: false,
        roomsRented: 0,
        needsRoomRental: true,
      },
      onboarding: {
        districtSelected: true,
        interestsSelected: false,
        safetyConsentAccepted: false,
        profileComplete: false,
        parentGuardianReviewRequested: false,
      },
      updatedAt: now,
    };

    this.profiles.set(id, profile);
    return profile;
  }

  private saveProfile(profile: UserProfile) {
    const activeRentals = profile.creatorRoomRentals.filter((rental) => rental.active);
    const updated: UserProfile = {
      ...profile,
      creatorStatus: {
        normalUserFirst: true,
        creatorEligible: activeRentals.length > 0,
        roomsRented: activeRentals.length,
        needsRoomRental: activeRentals.length === 0,
      },
      onboarding: {
        ...profile.onboarding,
        profileComplete:
          Boolean(profile.displayName) &&
          profile.onboarding.districtSelected &&
          profile.onboarding.interestsSelected &&
          profile.onboarding.safetyConsentAccepted,
      },
    };

    this.profiles.set(profile.id, updated);
    return updated;
  }

  private onboardingNextSteps(profile: UserProfile) {
    const steps: string[] = [];

    if (!profile.onboarding.districtSelected) {
      steps.push('choose_primary_district');
    }

    if (!profile.onboarding.interestsSelected) {
      steps.push('choose_wellness_interests');
    }

    if (!profile.onboarding.safetyConsentAccepted) {
      steps.push('accept_support_group_safety_consent');
    }

    if (profile.creatorStatus.needsRoomRental) {
      steps.push('rent_room_to_become_creator');
    }

    return steps;
  }

  private assertDistrict(district: string): UserDistrictCode {
    const normalized = this.cleanString(district)?.toLowerCase() as UserDistrictCode;

    if (!DISTRICTS.includes(normalized)) {
      throw new BadRequestException('District is not part of the LifeNest canon.');
    }

    return normalized;
  }

  private cloneProfile(profile: UserProfile): UserProfile {
    return {
      ...profile,
      roles: [...profile.roles],
      districtMemberships: profile.districtMemberships.map((membership) => ({
        ...membership,
        interests: [...membership.interests],
      })),
      creatorRoomRentals: profile.creatorRoomRentals.map((rental) => ({ ...rental })),
      creatorStatus: { ...profile.creatorStatus },
      onboarding: { ...profile.onboarding },
    };
  }

  private uniqueStrings(values: string[]) {
    return [...new Set(values.map((value) => this.cleanString(value)).filter(Boolean) as string[])];
  }

  private cleanString(value?: string) {
    const normalized = `${value ?? ''}`.trim();
    return normalized || undefined;
  }
}
