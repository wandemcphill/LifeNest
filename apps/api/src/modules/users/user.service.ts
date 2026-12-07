
import { randomUUID } from 'crypto';
import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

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
  primaryDistrict: UserDistrictCode | null;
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
  private persistQueue: Promise<void> = Promise.resolve();

  constructor(@Optional() private readonly prisma?: PrismaService) {}

  get usesPersistence() {
    return typeof this.prisma?.user?.findUnique === 'function';
  }

  getProfile(userId: string) {
    return this.cloneProfile(this.ensureProfile(userId));
  }

  listProfiles() {
    return Array.from(this.profiles.values()).map((profile) => this.cloneProfile(profile));
  }

  async listPersistedProfiles() {
    if (!this.usesPersistence) {
      return this.listProfiles();
    }

    const users = await this.prisma.user.findMany({
      include: { districtMemberships: true },
      orderBy: { createdAt: 'asc' },
    });

    return users.map((user) => this.cloneProfile(this.profileFromRecord(user)));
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
    _userId: string,
    _input: {
      district?: UserDistrictCode;
      roomType?: CreatorRoomRental['roomType'];
      expiresAt?: string;
      paymentReference?: string;
    } = {},
  ) {
    throw new BadRequestException(
      'Creator room rental requires a settled payment reference. Unpaid rentals do not grant the creator role.',
    );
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
      displayName: '',
      roles: ['user'],
      primaryDistrict: null,
      followers: 0,
      activeSubscribers: 0,
      roomsOwned: 0,
      districtMemberships: [],
      creatorRoomRentals: [],
      creatorStatus: {
        normalUserFirst: true,
        creatorEligible: false,
        roomsRented: 0,
        needsRoomRental: true,
      },
      onboarding: {
        districtSelected: false,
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
    this.enqueuePersist(updated);
    return updated;
  }

  async loadProfile(userId: string) {
    const id = this.cleanString(userId);
    if (!id) {
      throw new BadRequestException('User id is required.');
    }

    if (!this.usesPersistence) {
      return this.getProfile(id);
    }

    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { districtMemberships: true },
    });

    if (!user) {
      return null;
    }

    return this.cloneProfile(this.profileFromRecord(user));
  }

  async flushPersistence() {
    await this.persistQueue;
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

    return steps;
  }

  private enqueuePersist(profile: UserProfile) {
    if (!this.usesPersistence) {
      return;
    }

    const snapshot = this.cloneProfile(profile);
    this.persistQueue = this.persistQueue.catch(() => undefined).then(() => this.writeProfile(snapshot));
  }

  private async writeProfile(profile: UserProfile) {
    await this.prisma.$transaction(async (tx: PrismaService) => {
      await tx.user.update({
        where: { id: profile.id },
        data: {
          displayName: profile.displayName || null,
          bio: profile.bio ?? null,
          avatarUrl: profile.avatarUrl ?? null,
          onboardingCompleted: profile.onboarding.profileComplete,
          onboardingState: {
            districtSelected: profile.onboarding.districtSelected,
            interestsSelected: profile.onboarding.interestsSelected,
            safetyConsentAccepted: profile.onboarding.safetyConsentAccepted,
            parentGuardianReviewRequested: profile.onboarding.parentGuardianReviewRequested,
          },
        },
      });
      await tx.districtMembership.deleteMany({ where: { userId: profile.id } });
      if (profile.districtMemberships.length === 0) {
        return;
      }

      await tx.districtMembership.createMany({
        data: profile.districtMemberships.map((membership) => ({
          id: randomUUID(),
          userId: profile.id,
          district: membership.district,
          primary: membership.primary,
          interests: membership.interests,
          joinedAt: new Date(membership.joinedAt),
        })),
      });
    });
  }

  private profileFromRecord(user: {
    id: string;
    displayName?: string | null;
    fullName?: string | null;
    bio?: string | null;
    avatarUrl?: string | null;
    role?: string | null;
    onboardingState?: unknown;
    updatedAt?: Date | string;
    districtMemberships?: Array<{
      district: UserDistrictCode;
      primary?: boolean;
      interests?: string[] | null;
      joinedAt?: Date | string;
    }>;
  }) {
    const memberships = (user.districtMemberships ?? []).map((membership) => ({
      district: membership.district,
      joinedAt: membership.joinedAt instanceof Date
        ? membership.joinedAt.toISOString()
        : `${membership.joinedAt ?? new Date().toISOString()}`,
      primary: membership.primary === true,
      interests: Array.isArray(membership.interests) ? [...membership.interests] : [],
    }));
    const state = this.record(user.onboardingState);
    const displayName = this.cleanString(user.displayName ?? undefined)
      || this.cleanString(user.fullName ?? undefined)
      || '';
    const districtSelected = memberships.length > 0 || state.districtSelected === true;
    const interestsSelected = memberships.some((membership) => membership.interests.length > 0)
      || state.interestsSelected === true;
    const safetyConsentAccepted = state.safetyConsentAccepted === true;
    const primary = memberships.find((membership) => membership.primary)?.district
      ?? memberships[0]?.district
      ?? null;
    const updatedAt = user.updatedAt instanceof Date
      ? user.updatedAt.toISOString()
      : this.cleanString(typeof user.updatedAt === 'string' ? user.updatedAt : undefined)
        || new Date().toISOString();
    const profile: UserProfile = {
      id: user.id,
      displayName,
      bio: this.cleanString(user.bio ?? undefined),
      avatarUrl: this.cleanString(user.avatarUrl ?? undefined),
      roles: [this.cleanString(user.role ?? undefined) || 'user'],
      primaryDistrict: primary,
      followers: 0,
      activeSubscribers: 0,
      roomsOwned: 0,
      districtMemberships: memberships,
      creatorRoomRentals: [],
      creatorStatus: {
        normalUserFirst: true,
        creatorEligible: false,
        roomsRented: 0,
        needsRoomRental: true,
      },
      onboarding: {
        districtSelected,
        interestsSelected,
        safetyConsentAccepted,
        profileComplete: Boolean(displayName)
          && districtSelected
          && interestsSelected
          && safetyConsentAccepted,
        parentGuardianReviewRequested: state.parentGuardianReviewRequested === true,
      },
      updatedAt,
    };

    this.profiles.set(profile.id, profile);
    return profile;
  }

  private record(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown>
      : {};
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
