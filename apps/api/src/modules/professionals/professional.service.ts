import { Injectable } from "@nestjs/common";
import {
  MedicalSearchDocument,
  VerificationEvidence,
  VerificationReviewInput,
  VerificationReviewNote,
} from "../medical/medical-search.dto";
import { HealthcareMarketplacePersistenceService } from "../healthcare-marketplace/healthcare-marketplace-persistence.service";
import type { HealthcareTrustLineageEvent } from "../pharmacy-verification/pharmacy-verification.service";
import {
  buildMarketplaceProfile,
  cloneMarketplaceProfile,
  healthcareMarketplaceTaxonomy,
  marketplaceSearchFacets,
  ProfessionalMarketplaceProfile,
  ProfessionalMarketplaceProfileInput,
  ProviderDeliveryType,
  ProviderUrgencyType,
} from "./healthcare-marketplace.types";

export type ProfessionalVerificationState =
  | "submitted"
  | "in_review"
  | "approved"
  | "rejected"
  | "suspended";

export type ProfessionalConsultationMode =
  | "video"
  | "audio"
  | "chat"
  | "in_person";

export interface ProfessionalAvailabilityWindow {
  readonly id: string;
  readonly dayOfWeek: number;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly slotMinutes: number;
  readonly timezone: string;
  readonly modes: ReadonlyArray<ProfessionalConsultationMode>;
  readonly deliveryTypes: ReadonlyArray<ProviderDeliveryType>;
  readonly urgencyTypes: ReadonlyArray<ProviderUrgencyType>;
  readonly sameDay: boolean;
  readonly emergency: boolean;
  readonly homeVisit: boolean;
  readonly remoteConsultation: boolean;
  readonly location?: string;
  readonly notes?: string;
  readonly effectiveFrom?: string;
  readonly effectiveUntil?: string;
}

export interface ProfessionalAvailabilityInput {
  readonly dayOfWeek?: number;
  readonly startsAt?: string;
  readonly endsAt?: string;
  readonly slotMinutes?: number;
  readonly timezone?: string;
  readonly mode?: ProfessionalConsultationMode;
  readonly modes?: ReadonlyArray<ProfessionalConsultationMode>;
  readonly deliveryType?: ProviderDeliveryType;
  readonly deliveryTypes?: ReadonlyArray<ProviderDeliveryType>;
  readonly urgency?: ProviderUrgencyType;
  readonly urgencyTypes?: ReadonlyArray<ProviderUrgencyType>;
  readonly sameDay?: boolean;
  readonly emergency?: boolean;
  readonly homeVisit?: boolean;
  readonly remoteConsultation?: boolean;
  readonly location?: string;
  readonly notes?: string;
  readonly effectiveFrom?: string;
  readonly effectiveUntil?: string;
}

export interface ProfessionalAvailabilityQuery {
  readonly from?: string;
  readonly to?: string;
  readonly durationMinutes?: number;
  readonly mode?: ProfessionalConsultationMode;
  readonly deliveryType?: ProviderDeliveryType;
  readonly urgency?: ProviderUrgencyType;
  readonly sameDay?: boolean;
  readonly emergency?: boolean;
  readonly homeVisit?: boolean;
  readonly remoteConsultation?: boolean;
}

export interface ProfessionalAvailabilitySlot {
  readonly professionalId: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly mode: ProfessionalConsultationMode;
  readonly deliveryTypes: ReadonlyArray<ProviderDeliveryType>;
  readonly urgencyTypes: ReadonlyArray<ProviderUrgencyType>;
  readonly sameDay: boolean;
  readonly emergency: boolean;
  readonly homeVisit: boolean;
  readonly remoteConsultation: boolean;
  readonly timezone: string;
  readonly windowId: string;
}

export interface ProfessionalAvailabilityDecision {
  readonly professionalId: string;
  readonly available: boolean;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly reason?: string;
  readonly windowId?: string;
}

export interface ProfessionalRecord {
  readonly id: string;
  readonly userId: string;
  readonly role: string;
  readonly displayName?: string;
  readonly licenseNumber?: string;
  readonly specialties: ReadonlyArray<string>;
  readonly languages: ReadonlyArray<string>;
  readonly tags: ReadonlyArray<string>;
  readonly district?: string;
  readonly rating?: number;
  readonly marketplaceProfile: ProfessionalMarketplaceProfile;
  readonly evidence?: VerificationEvidence;
  readonly reviewNotes: ReadonlyArray<VerificationReviewNote>;
  readonly verifiedBy?: string;
  readonly approvedAt?: string;
  readonly jurisdiction?: string;
  readonly expiresAt?: string;
  readonly rejectionReason?: string;
  readonly suspensionReason?: string;
  readonly suspendedAt?: string;
  readonly suspendedBy?: string;
  readonly trustLineage: ReadonlyArray<HealthcareTrustLineageEvent>;
  readonly availabilitySchedule: ReadonlyArray<ProfessionalAvailabilityWindow>;
  readonly verificationRequired: true;
  readonly verificationStatus: ProfessionalVerificationState;
  readonly status: ProfessionalVerificationState;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface OnboardProfessionalInput extends ProfessionalMarketplaceProfileInput {
  readonly userId?: string;
  readonly displayName?: string;
  readonly licenseNumber?: string;
  readonly specialty?: string;
  readonly specialties?: ReadonlyArray<string>;
  readonly languages?: ReadonlyArray<string>;
  readonly tags?: ReadonlyArray<string>;
  readonly district?: string;
  readonly rating?: number;
  readonly evidence?: Record<string, unknown>;
  readonly jurisdiction?: string;
  readonly expiresAt?: string;
}

const PROFESSIONAL_ALLOWED_TRANSITIONS: Record<
  ProfessionalVerificationState,
  ProfessionalVerificationState[]
> = {
  submitted: ["in_review", "rejected", "suspended"],
  in_review: ["approved", "rejected", "suspended"],
  approved: ["suspended"],
  rejected: ["submitted"],
  suspended: ["in_review", "rejected"],
};

const DEFAULT_AVAILABILITY_MODE: ProfessionalConsultationMode = "video";
const DEFAULT_SLOT_MINUTES = 30;

@Injectable()
export class ProfessionalService {
  private readonly professionals = new Map<string, ProfessionalRecord>();

  constructor(
    private readonly marketplacePersistence?: HealthcareMarketplacePersistenceService,
  ) {}

  async onboardProfessional(
    role: string,
    input: OnboardProfessionalInput = {},
  ): Promise<ProfessionalRecord> {
    const now = new Date().toISOString();
    const specialties = this.uniqueStrings([
      ...(input.specialties || []),
      ...(input.specialty ? [input.specialty] : []),
    ]);
    const professional = Object.freeze({
      id: this.createId("professional"),
      userId: input.userId || "user:demo",
      role,
      displayName: input.displayName,
      licenseNumber: input.licenseNumber,
      specialties: Object.freeze(specialties),
      languages: Object.freeze(this.uniqueStrings(input.languages || [])),
      tags: Object.freeze(this.uniqueStrings(input.tags || [])),
      district: input.district,
      rating: input.rating,
      marketplaceProfile: buildMarketplaceProfile({
        ...input,
        providerCategory: input.providerCategory || role,
      }),
      evidence: input.evidence
        ? Object.freeze({ ...input.evidence })
        : undefined,
      reviewNotes: Object.freeze([]),
      jurisdiction: input.jurisdiction,
      expiresAt: this.optionalIso(input.expiresAt),
      trustLineage: Object.freeze([]),
      availabilitySchedule: Object.freeze([]),
      verificationRequired: true as const,
      verificationStatus: "submitted" as const,
      status: "submitted" as const,
      createdAt: now,
      updatedAt: now,
    });

    this.professionals.set(professional.id, professional);
    this.persistProfessional(professional);

    return this.cloneProfessional(professional);
  }

  beginVerificationReview(
    professionalId: string,
    review?: VerificationReviewInput | string,
  ): ProfessionalRecord {
    return this.transitionVerification(professionalId, "in_review", review);
  }

  approveProfessional(
    professionalId: string,
    review?: VerificationReviewInput | string,
  ): ProfessionalRecord {
    return this.transitionVerification(professionalId, "approved", review);
  }

  rejectProfessional(
    professionalId: string,
    review?: VerificationReviewInput | string,
  ): ProfessionalRecord {
    return this.transitionVerification(professionalId, "rejected", review);
  }

  suspendProfessional(
    professionalId: string,
    review?: VerificationReviewInput | string,
  ): ProfessionalRecord {
    return this.transitionVerification(professionalId, "suspended", review);
  }

  resubmitProfessional(
    professionalId: string,
    input: OnboardProfessionalInput = {},
  ): ProfessionalRecord {
    const professional = this.requireProfessional(professionalId);

    if (professional.verificationStatus !== "rejected") {
      throw new Error("Only rejected professionals can be resubmitted");
    }

    const reviewNote = this.createReviewNote(
      "submitted",
      {
        note: "Resubmitted",
        evidence: input.evidence,
      },
      new Date().toISOString(),
    );
    const specialties = this.uniqueStrings([
      ...professional.specialties,
      ...(input.specialties || []),
      ...(input.specialty ? [input.specialty] : []),
    ]);
    const updated = Object.freeze({
      ...professional,
      displayName: input.displayName || professional.displayName,
      licenseNumber: input.licenseNumber || professional.licenseNumber,
      specialties: Object.freeze(specialties),
      languages: Object.freeze(
        this.uniqueStrings([
          ...professional.languages,
          ...(input.languages || []),
        ]),
      ),
      tags: Object.freeze(
        this.uniqueStrings([...professional.tags, ...(input.tags || [])]),
      ),
      district: input.district || professional.district,
      rating: input.rating === undefined ? professional.rating : input.rating,
      marketplaceProfile: buildMarketplaceProfile(
        input,
        professional.marketplaceProfile,
      ),
      evidence: this.mergeEvidence(professional.evidence, input.evidence),
      reviewNotes: Object.freeze([...professional.reviewNotes, reviewNote]),
      jurisdiction: input.jurisdiction || professional.jurisdiction,
      expiresAt: this.optionalIso(input.expiresAt) || professional.expiresAt,
      rejectionReason: undefined,
      verificationStatus: "submitted" as const,
      status: "submitted" as const,
      updatedAt: new Date().toISOString(),
    });

    this.professionals.set(professionalId, updated);
    this.persistProfessional(updated);

    return this.cloneProfessional(updated);
  }

  publishAvailability(
    professionalId: string,
    input: ProfessionalAvailabilityInput = {},
  ): ProfessionalRecord {
    const professional = this.requireProfessional(professionalId);
    const window = this.createAvailabilityWindow(input);
    const updated = Object.freeze({
      ...professional,
      availabilitySchedule: Object.freeze([
        ...professional.availabilitySchedule,
        window,
      ]),
      updatedAt: new Date().toISOString(),
    });

    this.professionals.set(professionalId, updated);
    this.persistProfessional(updated);
    this.persistAvailabilityRule(updated, window);

    return this.cloneProfessional(updated);
  }

  replaceAvailabilitySchedule(
    professionalId: string,
    inputs: ReadonlyArray<ProfessionalAvailabilityInput> = [],
  ): ProfessionalRecord {
    const professional = this.requireProfessional(professionalId);
    const availabilitySchedule = inputs.map((input) =>
      this.createAvailabilityWindow(input),
    );
    const updated = Object.freeze({
      ...professional,
      availabilitySchedule: Object.freeze(availabilitySchedule),
      updatedAt: new Date().toISOString(),
    });

    this.professionals.set(professionalId, updated);
    this.persistProfessional(updated);
    this.replaceAvailabilityRules(updated);

    return this.cloneProfessional(updated);
  }

  removeAvailabilityWindow(
    professionalId: string,
    windowId: string,
  ): ProfessionalRecord {
    const professional = this.requireProfessional(professionalId);
    const availabilitySchedule = professional.availabilitySchedule.filter(
      (window) => window.id !== windowId,
    );

    if (
      availabilitySchedule.length === professional.availabilitySchedule.length
    ) {
      throw new Error("Professional availability window not found");
    }

    const updated = Object.freeze({
      ...professional,
      availabilitySchedule: Object.freeze(availabilitySchedule),
      updatedAt: new Date().toISOString(),
    });

    this.professionals.set(professionalId, updated);
    this.deleteAvailabilityRule(windowId);
    this.persistProfessional(updated);

    return this.cloneProfessional(updated);
  }

  listAvailabilitySchedule(
    professionalId: string,
  ): ReadonlyArray<ProfessionalAvailabilityWindow> {
    const professional = this.requireProfessional(professionalId);
    return Object.freeze(
      professional.availabilitySchedule.map((window) =>
        this.cloneAvailabilityWindow(window),
      ),
    );
  }

  listAvailabilitySlots(
    professionalId: string,
    query: ProfessionalAvailabilityQuery = {},
  ): ReadonlyArray<ProfessionalAvailabilitySlot> {
    const professional = this.professionals.get(professionalId);

    if (
      !professional ||
      this.isUnavailableVerificationStatus(professional.verificationStatus)
    ) {
      return Object.freeze([]);
    }

    const durationMinutes = this.normalizeDuration(query.durationMinutes);
    const from = this.parseOptionalDate(query.from) || new Date();
    const requestedTo = this.parseOptionalDate(query.to);
    const to = requestedTo || this.addDays(from, 7);
    const cappedTo = this.addDays(from, 31);
    const rangeEnd = to.getTime() > cappedTo.getTime() ? cappedTo : to;
    const slots: ProfessionalAvailabilitySlot[] = [];

    if (rangeEnd.getTime() <= from.getTime()) {
      return Object.freeze([]);
    }

    for (const day of this.daysInRange(from, rangeEnd)) {
      const dayOfWeek = day.getUTCDay();
      for (const window of professional.availabilitySchedule) {
        if (
          !this.windowAppliesToDay(window, day, dayOfWeek) ||
          !this.windowMatchesQuery(window, query)
        ) {
          continue;
        }

        const modes = query.mode
          ? window.modes.filter((mode) => mode === query.mode)
          : window.modes;

        for (const mode of modes) {
          const startMinute = this.clockToMinutes(window.startsAt);
          const endMinute = this.clockToMinutes(window.endsAt);
          const slotStep = this.normalizeDuration(window.slotMinutes);

          for (
            let cursor = startMinute;
            cursor + durationMinutes <= endMinute;
            cursor += slotStep
          ) {
            const startsAt = this.combineUtcDayAndMinute(day, cursor);
            const endsAt = this.addMinutes(startsAt, durationMinutes);

            if (
              endsAt.getTime() <= from.getTime() ||
              startsAt.getTime() >= rangeEnd.getTime()
            ) {
              continue;
            }

            slots.push(
              Object.freeze({
                professionalId,
                startsAt: startsAt.toISOString(),
                endsAt: endsAt.toISOString(),
                mode,
                deliveryTypes: Object.freeze([...window.deliveryTypes]),
                urgencyTypes: Object.freeze([...window.urgencyTypes]),
                sameDay: window.sameDay,
                emergency: window.emergency,
                homeVisit: window.homeVisit,
                remoteConsultation: window.remoteConsultation,
                timezone: window.timezone,
                windowId: window.id,
              }),
            );
          }
        }
      }
    }

    return Object.freeze(slots);
  }

  isProfessionalAvailable(
    professionalId: string,
    startsAt: string,
    durationMinutes = DEFAULT_SLOT_MINUTES,
    mode: ProfessionalConsultationMode = DEFAULT_AVAILABILITY_MODE,
    deliveryType?: ProviderDeliveryType,
    urgency?: ProviderUrgencyType,
  ): ProfessionalAvailabilityDecision {
    const start = this.parseOptionalDate(startsAt);
    const professional = this.professionals.get(professionalId);
    const normalizedDuration = this.normalizeDuration(durationMinutes);

    if (!start) {
      return Object.freeze({
        professionalId,
        available: false,
        startsAt,
        endsAt: startsAt,
        reason: "invalid_start_time",
      });
    }

    const end = this.addMinutes(start, normalizedDuration);

    if (!professional) {
      return Object.freeze({
        professionalId,
        available: true,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        reason: "professional_schedule_unpublished",
      });
    }

    if (this.isUnavailableVerificationStatus(professional.verificationStatus)) {
      return Object.freeze({
        professionalId,
        available: false,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        reason: `professional_${professional.verificationStatus}`,
      });
    }

    if (professional.availabilitySchedule.length === 0) {
      return Object.freeze({
        professionalId,
        available: professional.marketplaceProfile.allowUnscheduledBookings,
        startsAt: start.toISOString(),
        endsAt: end.toISOString(),
        reason: professional.marketplaceProfile.allowUnscheduledBookings
          ? "professional_accepts_unscheduled_bookings"
          : "professional_schedule_unpublished",
      });
    }

    const startMinute = start.getUTCHours() * 60 + start.getUTCMinutes();
    const endMinute = startMinute + normalizedDuration;
    const dayOfWeek = start.getUTCDay();
    const matchingWindow = professional.availabilitySchedule.find((window) => {
      if (!this.windowAppliesToDay(window, start, dayOfWeek)) {
        return false;
      }

      return (
        window.modes.indexOf(mode) >= 0 &&
        (!deliveryType || window.deliveryTypes.indexOf(deliveryType) >= 0) &&
        (!urgency || window.urgencyTypes.indexOf(urgency) >= 0) &&
        startMinute >= this.clockToMinutes(window.startsAt) &&
        endMinute <= this.clockToMinutes(window.endsAt)
      );
    });

    const dayWindow = professional.availabilitySchedule.find((window) =>
      this.windowAppliesToDay(window, start, dayOfWeek),
    );
    const reason = matchingWindow
      ? undefined
      : dayWindow && dayWindow.modes.indexOf(mode) < 0
        ? "mode_not_supported_by_availability"
        : dayWindow && deliveryType && dayWindow.deliveryTypes.indexOf(deliveryType) < 0
          ? "delivery_type_not_supported_by_availability"
          : dayWindow && urgency && dayWindow.urgencyTypes.indexOf(urgency) < 0
            ? "urgency_not_supported_by_availability"
            : "outside_professional_availability";

    return Object.freeze({
      professionalId,
      available: Boolean(matchingWindow),
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
      reason,
      windowId: matchingWindow?.id,
    });
  }

  transitionVerification(
    professionalId: string,
    nextStatus: ProfessionalVerificationState,
    review?: VerificationReviewInput | string,
  ): ProfessionalRecord {
    const professional = this.requireProfessional(professionalId);
    const allowed =
      PROFESSIONAL_ALLOWED_TRANSITIONS[professional.verificationStatus];

    if (allowed.indexOf(nextStatus) < 0) {
      throw new Error(
        `Cannot move professional verification from ${professional.verificationStatus} to ${nextStatus}`,
      );
    }

    const reviewInput = this.normalizeReview(review);
    const reviewNotes = this.appendReviewNote(
      professional.reviewNotes,
      nextStatus,
      reviewInput,
    );
    const reason = reviewInput.reason || reviewInput.note;
    const now = new Date().toISOString();
    const lineageEvent = this.professionalTrustLineageEvent(
      professional,
      nextStatus,
      reviewInput,
      now,
    );
    const updated = Object.freeze({
      ...professional,
      evidence: this.mergeEvidence(professional.evidence, reviewInput.evidence),
      reviewNotes,
      verifiedBy: nextStatus === "approved" ? reviewInput.reviewerId : professional.verifiedBy,
      approvedAt: nextStatus === "approved" ? now : professional.approvedAt,
      jurisdiction: reviewInput.jurisdiction || professional.jurisdiction,
      expiresAt:
        nextStatus === "approved"
          ? this.optionalIso(reviewInput.expiresAt) || professional.expiresAt
          : professional.expiresAt,
      rejectionReason:
        nextStatus === "rejected"
          ? reason
          : this.clearOnApproval(nextStatus, professional.rejectionReason),
      suspensionReason:
        nextStatus === "suspended"
          ? reason
          : this.clearOnApproval(nextStatus, professional.suspensionReason),
      suspendedAt: nextStatus === "suspended" ? now : professional.suspendedAt,
      suspendedBy: nextStatus === "suspended" ? reviewInput.reviewerId : professional.suspendedBy,
      trustLineage: Object.freeze([...professional.trustLineage, lineageEvent]),
      verificationStatus: nextStatus,
      status: nextStatus,
      updatedAt: now,
    });

    this.professionals.set(professionalId, updated);
    this.persistProfessional(updated);
    this.persistTrustLineage(lineageEvent);

    return this.cloneProfessional(updated);
  }

  getProfessional(professionalId: string): ProfessionalRecord | undefined {
    const professional = this.professionals.get(professionalId);
    return professional ? this.cloneProfessional(professional) : undefined;
  }

  listProfessionals(
    status?: ProfessionalVerificationState,
  ): ReadonlyArray<ProfessionalRecord> {
    const professionals = status
      ? Array.from(this.professionals.values()).filter(
          (professional) => professional.verificationStatus === status,
        )
      : Array.from(this.professionals.values());

    return Object.freeze(
      professionals.map((professional) => this.cloneProfessional(professional)),
    );
  }

  listDiscoveryEligibleProfessionals(): ReadonlyArray<ProfessionalRecord> {
    return Object.freeze(
      Array.from(this.professionals.values())
        .filter((professional) => this.isDiscoveryEligibleProfessional(professional))
        .map((professional) => this.cloneProfessional(professional)),
    );
  }

  isDiscoveryEligibleProfessional(
    professional: ProfessionalRecord,
    now: Date = new Date(),
  ): boolean {
    if (
      professional.verificationStatus !== "approved" ||
      professional.status !== "approved" ||
      !professional.marketplaceProfile.safetyReview.moderationSafe
    ) {
      return false;
    }

    if (professional.suspendedAt) {
      return false;
    }

    if (professional.expiresAt) {
      const expiresAt = new Date(professional.expiresAt).getTime();
      if (!Number.isFinite(expiresAt) || expiresAt <= now.getTime()) {
        return false;
      }
    }

    return true;
  }

  healthcareMarketplaceTaxonomy() {
    return healthcareMarketplaceTaxonomy();
  }

  updateProfessionalProfile(
    professionalId: string,
    input: ProfessionalMarketplaceProfileInput &
      Partial<OnboardProfessionalInput> = {},
  ): ProfessionalRecord {
    const professional = this.requireProfessional(professionalId);
    const updated = Object.freeze({
      ...professional,
      displayName: input.displayName || professional.displayName,
      specialties: Object.freeze(
        this.uniqueStrings([
          ...professional.specialties,
          ...(input.specialties || []),
          ...(input.specialty ? [input.specialty] : []),
        ]),
      ),
      languages: Object.freeze(
        this.uniqueStrings([
          ...professional.languages,
          ...((input as any).languages || []),
        ]),
      ),
      tags: Object.freeze(
        this.uniqueStrings([
          ...professional.tags,
          ...((input as any).tags || []),
        ]),
      ),
      district: input.district || professional.district,
      rating: input.rating === undefined ? professional.rating : input.rating,
      marketplaceProfile: buildMarketplaceProfile(
        input,
        professional.marketplaceProfile,
      ),
      updatedAt: new Date().toISOString(),
    });

    this.professionals.set(professionalId, updated);
    this.persistProfessional(updated);

    return this.cloneProfessional(updated);
  }

  professionalSearchFacets(professional: ProfessionalRecord) {
    return marketplaceSearchFacets(professional.marketplaceProfile);
  }

  listProfessionalSearchDocuments(
    verifiedOnly = false,
  ): ReadonlyArray<MedicalSearchDocument> {
    const documents = Array.from(this.professionals.values())
      .filter(
        (professional) =>
          !verifiedOnly || professional.verificationStatus === "approved",
      )
      .map((professional) => this.toSearchDocument(professional));

    return Object.freeze(documents);
  }

  getProfessionalSearchDocument(
    professionalId: string,
  ): MedicalSearchDocument | undefined {
    const professional = this.professionals.get(professionalId);
    return professional ? this.toSearchDocument(professional) : undefined;
  }

  private toSearchDocument(
    professional: ProfessionalRecord,
  ): MedicalSearchDocument {
    const tags = this.uniqueStrings([
      professional.role,
      ...professional.specialties,
      ...professional.languages,
      ...professional.tags,
      ...professional.marketplaceProfile.providerCategories,
      ...professional.marketplaceProfile.patientGroups,
      ...professional.marketplaceProfile.workPreferences,
      ...professional.marketplaceProfile.equipment.map((entry) => entry.tool),
      ...professional.marketplaceProfile.trustBadges.map((badge) => badge.type),
      professional.verificationStatus,
      "professional",
    ]);

    return Object.freeze({
      id: `medical:professional:${professional.id}`,
      type: "professional" as const,
      title: professional.displayName || professional.role,
      district: professional.district,
      verified: professional.verificationStatus === "approved",
      rating: professional.rating,
      moderationSafe:
        professional.verificationStatus !== "rejected" &&
        professional.marketplaceProfile.safetyReview.moderationSafe &&
        (!professional.expiresAt || new Date(professional.expiresAt).getTime() > Date.now()),
      tags,
      facets: this.professionalSearchFacets(professional),
    });
  }

  private requireProfessional(professionalId: string): ProfessionalRecord {
    const professional = this.professionals.get(professionalId);

    if (!professional) {
      throw new Error("Professional not found");
    }

    return professional;
  }

  private persistProfessional(professional: ProfessionalRecord): void {
    void this.marketplacePersistence
      ?.persistProfessionalProfile(professional)
      .catch(() => undefined);
  }

  private persistTrustLineage(event: HealthcareTrustLineageEvent): void {
    void this.marketplacePersistence
      ?.persistHealthcareTrustLineageEvent(event)
      .catch(() => undefined);
  }

  private persistAvailabilityRule(
    professional: ProfessionalRecord,
    window: ProfessionalAvailabilityWindow,
  ): void {
    void this.marketplacePersistence
      ?.persistAvailabilityRule(professional, window)
      .catch(() => undefined);
  }

  private deleteAvailabilityRule(windowId: string): void {
    void this.marketplacePersistence
      ?.deleteAvailabilityRule(windowId)
      .catch(() => undefined);
  }

  private replaceAvailabilityRules(professional: ProfessionalRecord): void {
    void this.marketplacePersistence
      ?.replaceAvailabilityRules(professional)
      .catch(() => undefined);
  }

  private createAvailabilityWindow(
    input: ProfessionalAvailabilityInput,
  ): ProfessionalAvailabilityWindow {
    const dayOfWeek =
      input.dayOfWeek === undefined ? new Date().getUTCDay() : input.dayOfWeek;
    const startsAt = input.startsAt || "09:00";
    const endsAt = input.endsAt || "17:00";
    const modes =
      input.modes || (input.mode ? [input.mode] : [DEFAULT_AVAILABILITY_MODE]);
    const deliveryTypes = this.uniqueKnownStrings(
      input.deliveryTypes ||
        (input.deliveryType ? [input.deliveryType] : ["remote"]),
      ["remote", "facility", "home_visit"],
    ) as ProviderDeliveryType[];
    const urgencyTypes = this.uniqueKnownStrings(
      input.urgencyTypes || (input.urgency ? [input.urgency] : ["routine"]),
      ["routine", "same_day", "urgent", "emergency"],
    ) as ProviderUrgencyType[];
    const resolvedDeliveryTypes: ProviderDeliveryType[] =
      deliveryTypes.length > 0 ? deliveryTypes : ["remote"];
    const resolvedUrgencyTypes: ProviderUrgencyType[] =
      urgencyTypes.length > 0 ? urgencyTypes : ["routine"];

    if (!Number.isInteger(dayOfWeek) || dayOfWeek < 0 || dayOfWeek > 6) {
      throw new Error("Availability dayOfWeek must be an integer from 0 to 6");
    }

    this.validateClock(startsAt, "startsAt");
    this.validateClock(endsAt, "endsAt");

    if (this.clockToMinutes(endsAt) <= this.clockToMinutes(startsAt)) {
      throw new Error("Availability endsAt must be after startsAt");
    }

    const window = Object.freeze({
      id: this.createId("availability"),
      dayOfWeek,
      startsAt,
      endsAt,
      slotMinutes: this.normalizeDuration(input.slotMinutes),
      timezone: input.timezone || "Africa/Lagos",
      modes: Object.freeze(
        this.uniqueStrings(modes) as ProfessionalConsultationMode[],
      ),
      deliveryTypes: Object.freeze(resolvedDeliveryTypes),
      urgencyTypes: Object.freeze(resolvedUrgencyTypes),
      sameDay: input.sameDay ?? resolvedUrgencyTypes.includes("same_day"),
      emergency: input.emergency ?? resolvedUrgencyTypes.includes("emergency"),
      homeVisit:
        input.homeVisit ?? resolvedDeliveryTypes.includes("home_visit"),
      remoteConsultation:
        input.remoteConsultation ?? resolvedDeliveryTypes.includes("remote"),
      location: input.location,
      notes: input.notes,
      effectiveFrom: input.effectiveFrom,
      effectiveUntil: input.effectiveUntil,
    });

    return window;
  }

  private cloneProfessional(
    professional: ProfessionalRecord,
  ): ProfessionalRecord {
    return Object.freeze({
      ...professional,
      specialties: Object.freeze([...professional.specialties]),
      languages: Object.freeze([...professional.languages]),
      tags: Object.freeze([...professional.tags]),
      marketplaceProfile: cloneMarketplaceProfile(
        professional.marketplaceProfile,
      ),
      evidence: professional.evidence
        ? Object.freeze({ ...professional.evidence })
        : undefined,
      reviewNotes: Object.freeze(
        professional.reviewNotes.map((note) => this.cloneReviewNote(note)),
      ),
      trustLineage: Object.freeze(
        (professional.trustLineage || []).map((event) =>
          this.cloneTrustLineageEvent(event),
        ),
      ),
      availabilitySchedule: Object.freeze(
        professional.availabilitySchedule.map((window) =>
          this.cloneAvailabilityWindow(window),
        ),
      ),
    });
  }

  private cloneAvailabilityWindow(
    window: ProfessionalAvailabilityWindow,
  ): ProfessionalAvailabilityWindow {
    return Object.freeze({
      ...window,
      modes: Object.freeze([...window.modes]),
      deliveryTypes: Object.freeze([...window.deliveryTypes]),
      urgencyTypes: Object.freeze([...window.urgencyTypes]),
    });
  }

  private normalizeReview(
    review?: VerificationReviewInput | string,
  ): VerificationReviewInput {
    if (!review) {
      return Object.freeze({});
    }

    if (typeof review === "string") {
      return Object.freeze({ note: review });
    }

    return Object.freeze({ ...review });
  }

  private appendReviewNote(
    existing: ReadonlyArray<VerificationReviewNote>,
    status: ProfessionalVerificationState,
    review: VerificationReviewInput,
  ): ReadonlyArray<VerificationReviewNote> {
    const note = this.createReviewNote(
      status,
      review,
      new Date().toISOString(),
    );
    return note
      ? Object.freeze([...existing, note])
      : Object.freeze([...existing]);
  }

  private createReviewNote(
    status: ProfessionalVerificationState | "submitted",
    review: VerificationReviewInput,
    createdAt: string,
  ): VerificationReviewNote | undefined {
    const note = review.note || review.reason;

    if (!note && !review.evidence) {
      return undefined;
    }

    return Object.freeze({
      note: note || "Evidence updated",
      reviewerId: review.reviewerId,
      status,
      evidence: review.evidence
        ? Object.freeze({ ...review.evidence })
        : undefined,
      createdAt,
    });
  }

  private cloneReviewNote(
    note: VerificationReviewNote,
  ): VerificationReviewNote {
    return Object.freeze({
      ...note,
      evidence: note.evidence ? Object.freeze({ ...note.evidence }) : undefined,
    });
  }

  private professionalTrustLineageEvent(
    professional: ProfessionalRecord,
    nextStatus: ProfessionalVerificationState,
    review: VerificationReviewInput,
    createdAt: string,
  ): HealthcareTrustLineageEvent {
    return Object.freeze({
      id: this.createId("trust_lineage"),
      subjectType: "professional",
      subjectId: professional.id,
      previousStatus: professional.verificationStatus,
      nextStatus,
      actorId: review.reviewerId,
      reasonCode: review.reasonCode,
      noteMetadata: Object.freeze({
        notePresent: Boolean(review.note),
        reasonPresent: Boolean(review.reason),
        jurisdiction: review.jurisdiction || professional.jurisdiction,
        expiresAt: this.optionalIso(review.expiresAt) || professional.expiresAt,
      }),
      source: "professional_verification",
      createdAt,
    });
  }

  private cloneTrustLineageEvent(
    event: HealthcareTrustLineageEvent,
  ): HealthcareTrustLineageEvent {
    return Object.freeze({
      ...event,
      noteMetadata: event.noteMetadata ? Object.freeze({ ...event.noteMetadata }) : undefined,
    });
  }

  private mergeEvidence(
    existing?: VerificationEvidence,
    incoming?: Record<string, unknown>,
  ): VerificationEvidence | undefined {
    if (!incoming) {
      return existing ? Object.freeze({ ...existing }) : undefined;
    }

    return Object.freeze({
      ...(existing || {}),
      ...incoming,
    });
  }

  private clearOnApproval(
    nextStatus: ProfessionalVerificationState,
    value?: string,
  ): string | undefined {
    return nextStatus === "approved" || nextStatus === "submitted"
      ? undefined
      : value;
  }

  private isUnavailableVerificationStatus(
    status: ProfessionalVerificationState,
  ): boolean {
    return status === "rejected" || status === "suspended";
  }

  private windowAppliesToDay(
    window: ProfessionalAvailabilityWindow,
    day: Date,
    dayOfWeek: number,
  ): boolean {
    if (window.dayOfWeek !== dayOfWeek) {
      return false;
    }

    if (
      window.effectiveFrom &&
      day.getTime() <
        this.startOfUtcDay(new Date(window.effectiveFrom)).getTime()
    ) {
      return false;
    }

    if (
      window.effectiveUntil &&
      day.getTime() >
        this.startOfUtcDay(new Date(window.effectiveUntil)).getTime()
    ) {
      return false;
    }

    return true;
  }

  private windowMatchesQuery(
    window: ProfessionalAvailabilityWindow,
    query: ProfessionalAvailabilityQuery,
  ): boolean {
    if (
      query.deliveryType &&
      window.deliveryTypes.indexOf(query.deliveryType) < 0
    ) {
      return false;
    }

    if (query.urgency && window.urgencyTypes.indexOf(query.urgency) < 0) {
      return false;
    }

    if (query.sameDay === true && !window.sameDay) {
      return false;
    }

    if (query.emergency === true && !window.emergency) {
      return false;
    }

    if (query.homeVisit === true && !window.homeVisit) {
      return false;
    }

    if (query.remoteConsultation === true && !window.remoteConsultation) {
      return false;
    }

    return true;
  }

  private daysInRange(from: Date, to: Date): Date[] {
    const days: Date[] = [];
    let cursor = this.startOfUtcDay(from);
    const end = this.startOfUtcDay(to);

    while (cursor.getTime() <= end.getTime()) {
      days.push(cursor);
      cursor = this.addDays(cursor, 1);
    }

    return days;
  }

  private startOfUtcDay(date: Date): Date {
    return new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
    );
  }

  private combineUtcDayAndMinute(day: Date, minute: number): Date {
    return new Date(
      Date.UTC(
        day.getUTCFullYear(),
        day.getUTCMonth(),
        day.getUTCDate(),
        Math.floor(minute / 60),
        minute % 60,
      ),
    );
  }

  private addMinutes(date: Date, minutes: number): Date {
    return new Date(date.getTime() + minutes * 60 * 1000);
  }

  private addDays(date: Date, days: number): Date {
    return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
  }

  private parseOptionalDate(value?: string): Date | undefined {
    if (!value) {
      return undefined;
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date;
  }

  private optionalIso(value?: string): string | undefined {
    const date = this.parseOptionalDate(value);
    return date ? date.toISOString() : undefined;
  }

  private validateClock(value: string, fieldName: string): void {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) {
      throw new Error(`Availability ${fieldName} must be in HH:mm format`);
    }
  }

  private clockToMinutes(value: string): number {
    const [hours, minutes] = value.split(":").map((part) => Number(part));
    return hours * 60 + minutes;
  }

  private normalizeDuration(value?: number): number {
    if (!value || !Number.isFinite(value) || value < 5) {
      return DEFAULT_SLOT_MINUTES;
    }

    return Math.round(value);
  }

  private uniqueStrings(values: ReadonlyArray<string>): string[] {
    return Array.from(
      new Set(
        values.map((value) => value.trim()).filter((value) => value.length > 0),
      ),
    );
  }

  private uniqueKnownStrings(
    values: ReadonlyArray<string>,
    allowed: ReadonlyArray<string>,
  ): string[] {
    return this.uniqueStrings(values).filter((value) =>
      allowed.includes(value),
    );
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
