
import { BadRequestException, Injectable, Optional } from "@nestjs/common";
import type { OnModuleInit } from "@nestjs/common";
import { HealthcareMarketplacePersistenceService } from "../healthcare-marketplace/healthcare-marketplace-persistence.service";

export type PharmacyVerificationState =
  | "submitted"
  | "in_review"
  | "approved"
  | "rejected"
  | "suspended"
  | "revoked"
  | "expired";

export type PharmacyFulfillmentStatus =
  | "not_verified"
  | "review_verified"
  | "restricted"
  | "suspended";

export type PharmacyAppealState =
  | "none"
  | "open"
  | "under_review"
  | "accepted"
  | "rejected";

export interface PharmacyVerificationInput {
  readonly pharmacyId?: string;
  readonly submittedBy?: string;
  readonly premisesLicense?: string;
  readonly superintendentPharmacistLicense?: string;
  readonly nafdacRegistrationNumbers?: ReadonlyArray<string>;
  readonly jurisdiction?: string;
  readonly expiresAt?: string;
  readonly regulatorEvidence?: Readonly<Record<string, unknown>>;
  readonly evidence?: Readonly<Record<string, unknown>>;
  readonly fulfillmentStatus?: PharmacyFulfillmentStatus;
  readonly appealState?: PharmacyAppealState;
}

export interface PharmacyReviewInput {
  readonly reviewerId?: string;
  readonly note?: string;
  readonly reason?: string;
  readonly reasonCode?: string;
  readonly jurisdiction?: string;
  readonly expiresAt?: string;
  readonly regulatorEvidence?: Readonly<Record<string, unknown>>;
  readonly evidence?: Readonly<Record<string, unknown>>;
  readonly fulfillmentStatus?: PharmacyFulfillmentStatus;
  readonly appealState?: PharmacyAppealState;
  readonly escalation?: string | Readonly<Record<string, unknown>>;
}

export interface PharmacyReviewHistoryEntry {
  readonly id: string;
  readonly status: PharmacyVerificationState | "submitted";
  readonly reviewerId?: string;
  readonly note?: string;
  readonly reason?: string;
  readonly reasonCode?: string;
  readonly evidence?: Readonly<Record<string, unknown>>;
  readonly regulatorEvidence?: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface PharmacyEscalationRecord {
  readonly id: string;
  readonly actorId?: string;
  readonly reason?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt: string;
}

export interface HealthcareTrustLineageEvent {
  readonly id: string;
  readonly subjectType: "pharmacy" | "professional";
  readonly subjectId: string;
  readonly previousStatus?: PharmacyVerificationState | string;
  readonly nextStatus: PharmacyVerificationState | string;
  readonly actorId?: string;
  readonly reasonCode?: string;
  readonly noteMetadata?: Readonly<Record<string, unknown>>;
  readonly source: string;
  readonly createdAt: string;
}

export interface PharmacyVerificationRecord {
  readonly id: string;
  readonly pharmacyId: string;
  readonly submittedBy?: string;
  readonly status: PharmacyVerificationState;
  readonly verificationStatus: PharmacyVerificationState;
  readonly nafdacRequired: true;
  readonly premisesLicense?: string;
  readonly superintendentPharmacistLicense?: string;
  readonly nafdacRegistrationNumbers: ReadonlyArray<string>;
  readonly jurisdiction?: string;
  readonly regulatorEvidence?: Readonly<Record<string, unknown>>;
  readonly verificationEvidence?: Readonly<Record<string, unknown>>;
  readonly fulfillmentStatus: PharmacyFulfillmentStatus;
  readonly verifiedBy?: string;
  readonly approvedAt?: string;
  readonly expiresAt?: string;
  readonly suspendedAt?: string;
  readonly suspendedBy?: string;
  readonly suspensionReason?: string;
  readonly revokedAt?: string;
  readonly revokedBy?: string;
  readonly revocationReason?: string;
  readonly invalidatedAt?: string;
  readonly appealState: PharmacyAppealState;
  readonly reviewHistory: ReadonlyArray<PharmacyReviewHistoryEntry>;
  readonly escalationHistory: ReadonlyArray<PharmacyEscalationRecord>;
  readonly notes: ReadonlyArray<string>;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly discoveryEligible: boolean;
}

const PHARMACY_ALLOWED_TRANSITIONS: Record<
  PharmacyVerificationState,
  PharmacyVerificationState[]
> = {
  submitted: ["in_review", "rejected", "suspended", "revoked"],
  in_review: ["approved", "rejected", "suspended", "revoked"],
  approved: ["suspended", "revoked", "expired"],
  rejected: ["submitted"],
  suspended: ["in_review", "rejected", "revoked"],
  revoked: ["in_review"],
  expired: ["submitted", "in_review"],
};

const DEFAULT_PHARMACY_TRUST_TTL_DAYS = 365;

@Injectable()
export class PharmacyVerificationService implements OnModuleInit {
  private readonly records = new Map<string, PharmacyVerificationRecord>();

  constructor(
    @Optional()
    private readonly marketplacePersistence?: HealthcareMarketplacePersistenceService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.restoreFromDurableStore();
  }

  async restoreFromDurableStore(): Promise<ReadonlyArray<PharmacyVerificationRecord>> {
    const records =
      (await this.marketplacePersistence
        ?.listPharmacyLegitimacyRecords()
        .catch(() => [])) || [];

    if (records.length === 0) {
      return Object.freeze([]);
    }

    this.records.clear();
    for (const record of records) {
      const normalized = this.freezeRecord({
        ...record,
        discoveryEligible: this.computeDiscoveryEligibility(record),
      });
      this.records.set(normalized.id, normalized);
    }

    return Object.freeze(Array.from(this.records.values()).map((record) => this.cloneRecord(record)));
  }

  verifyPharmacy(input: PharmacyVerificationInput = {}) {
    return this.submitPharmacy(input);
  }

  submitPharmacy(input: PharmacyVerificationInput = {}): PharmacyVerificationRecord {
    const now = new Date().toISOString();
    const pharmacyId = this.requiredPharmacyId(input.pharmacyId);
    const record = this.freezeRecord({
      id: this.createId("pharmacy_verification"),
      pharmacyId,
      submittedBy: input.submittedBy,
      status: "submitted" as const,
      verificationStatus: "submitted" as const,
      nafdacRequired: true as const,
      premisesLicense: input.premisesLicense,
      superintendentPharmacistLicense: input.superintendentPharmacistLicense,
      nafdacRegistrationNumbers: Object.freeze([...(input.nafdacRegistrationNumbers || [])]),
      jurisdiction: this.optionalText(input.jurisdiction) || "NG",
      regulatorEvidence: this.cloneOptionalObject(input.regulatorEvidence),
      verificationEvidence: this.cloneOptionalObject(input.evidence),
      // Clients cannot self-attest verification completeness on submit.
      fulfillmentStatus: "not_verified" as const,
      expiresAt: this.optionalIso(input.expiresAt),
      appealState: input.appealState || "none",
      reviewHistory: Object.freeze([
        {
          id: this.createId("pharmacy_review"),
          status: "submitted" as const,
          note: "Submitted for manual pharmacy legitimacy review",
          evidence: this.cloneOptionalObject(input.evidence),
          regulatorEvidence: this.cloneOptionalObject(input.regulatorEvidence),
          createdAt: now,
        },
      ]),
      escalationHistory: Object.freeze([]),
      notes: Object.freeze([]),
      createdAt: now,
      updatedAt: now,
      discoveryEligible: false,
    });

    this.records.set(record.id, record);
    this.persistPharmacy(record);
    this.persistTrustLineage({
      id: this.createId("trust_lineage"),
      subjectType: "pharmacy",
      subjectId: record.id,
      nextStatus: "submitted",
      actorId: record.submittedBy,
      source: "pharmacy_verification",
      createdAt: now,
    });

    return this.cloneRecord(record);
  }

  beginReview(
    recordId: string,
    review?: PharmacyReviewInput | string,
  ): PharmacyVerificationRecord {
    return this.transition(recordId, "in_review", review);
  }

  approve(
    recordId: string,
    review?: PharmacyReviewInput | string,
  ): PharmacyVerificationRecord {
    return this.transition(recordId, "approved", review);
  }

  reject(
    recordId: string,
    review?: PharmacyReviewInput | string,
  ): PharmacyVerificationRecord {
    return this.transition(recordId, "rejected", review);
  }

  suspend(
    recordId: string,
    review?: PharmacyReviewInput | string,
  ): PharmacyVerificationRecord {
    return this.transition(recordId, "suspended", review);
  }

  revoke(
    recordId: string,
    review?: PharmacyReviewInput | string,
  ): PharmacyVerificationRecord {
    return this.transition(recordId, "revoked", review);
  }

  expire(
    recordId: string,
    review?: PharmacyReviewInput | string,
  ): PharmacyVerificationRecord {
    return this.transition(recordId, "expired", review);
  }

  resubmit(recordId: string, input: PharmacyVerificationInput = {}): PharmacyVerificationRecord {
    const record = this.requireRecord(recordId);

    if (record.status !== "rejected" && record.status !== "expired") {
      throw new Error("Only rejected or expired pharmacy verifications can be resubmitted");
    }

    const now = new Date().toISOString();
    const reviewEntry = this.reviewHistoryEntry("submitted", {
      note: "Resubmitted",
      regulatorEvidence: input.regulatorEvidence,
      evidence: input.evidence,
    }, now);
    const updated = this.freezeRecord({
      ...record,
      status: "submitted" as const,
      verificationStatus: "submitted" as const,
      premisesLicense: input.premisesLicense || record.premisesLicense,
      superintendentPharmacistLicense:
        input.superintendentPharmacistLicense || record.superintendentPharmacistLicense,
      nafdacRegistrationNumbers: Object.freeze([
        ...(input.nafdacRegistrationNumbers || record.nafdacRegistrationNumbers),
      ]),
      jurisdiction: this.optionalText(input.jurisdiction) || record.jurisdiction,
      regulatorEvidence: this.mergeObject(record.regulatorEvidence, input.regulatorEvidence),
      verificationEvidence: this.mergeObject(record.verificationEvidence, input.evidence),
      // Resubmit always returns to unverified until admin review completes.
      fulfillmentStatus: "not_verified" as const,
      expiresAt: this.optionalIso(input.expiresAt),
      suspendedAt: undefined,
      suspendedBy: undefined,
      suspensionReason: undefined,
      revokedAt: undefined,
      revokedBy: undefined,
      revocationReason: undefined,
      invalidatedAt: undefined,
      appealState: input.appealState || "none",
      reviewHistory: Object.freeze([...record.reviewHistory, reviewEntry]),
      notes: Object.freeze([...record.notes, "Resubmitted"]),
      updatedAt: now,
      discoveryEligible: false,
    });

    this.records.set(recordId, updated);
    this.persistPharmacy(updated);
    this.persistTrustLineage(this.lineageEvent(record, updated, reviewEntry, "pharmacy_verification"));

    return this.cloneRecord(updated);
  }

  async persistDurably(record: PharmacyVerificationRecord): Promise<void> {
    if (!this.marketplacePersistence) return;
    const result = await this.marketplacePersistence.persistPharmacyLegitimacy(record);
    if (!result.persisted) {
      throw new Error(result.skippedReason || 'Pharmacy verification persistence was unavailable');
    }
  }

  getPharmacyVerification(recordId: string): PharmacyVerificationRecord | undefined {
    const record = this.records.get(recordId);
    return record ? this.cloneRecord(record) : undefined;
  }

  listPharmacyVerifications(
    status?: PharmacyVerificationState,
  ): ReadonlyArray<PharmacyVerificationRecord> {
    const records = status
      ? Array.from(this.records.values()).filter((record) => record.status === status)
      : Array.from(this.records.values());

    return Object.freeze(records.map((record) => this.cloneRecord(record)));
  }

  listDiscoveryEligiblePharmacyVerifications(): ReadonlyArray<PharmacyVerificationRecord> {
    return Object.freeze(
      Array.from(this.records.values())
        .filter((record) => this.isDiscoveryEligible(record))
        .map((record) => this.cloneRecord(record)),
    );
  }

  isDiscoveryEligible(record: PharmacyVerificationRecord, now: Date = new Date()): boolean {
    return this.computeDiscoveryEligibility(record, now);
  }

  private transition(
    recordId: string,
    nextStatus: PharmacyVerificationState,
    review?: PharmacyReviewInput | string,
  ): PharmacyVerificationRecord {
    const record = this.requireRecord(recordId);
    const allowed = PHARMACY_ALLOWED_TRANSITIONS[record.status];

    if (allowed.indexOf(nextStatus) < 0) {
      throw new Error(`Cannot move pharmacy verification from ${record.status} to ${nextStatus}`);
    }

    const reviewInput = this.normalizeReview(review);
    const now = new Date().toISOString();
    const reason = reviewInput.reason || reviewInput.note;
    const reviewEntry = this.reviewHistoryEntry(nextStatus, reviewInput, now);
    const approvedAt =
      nextStatus === "approved" ? now : nextStatus === "submitted" ? undefined : record.approvedAt;
    const expiresAt =
      nextStatus === "approved"
        ? this.optionalIso(reviewInput.expiresAt) || record.expiresAt || this.defaultExpiry(now)
        : record.expiresAt;
    const updated = this.freezeRecord({
      ...record,
      status: nextStatus,
      verificationStatus: nextStatus,
      jurisdiction: this.optionalText(reviewInput.jurisdiction) || record.jurisdiction,
      regulatorEvidence: this.mergeObject(record.regulatorEvidence, reviewInput.regulatorEvidence),
      verificationEvidence: this.mergeObject(record.verificationEvidence, reviewInput.evidence),
      fulfillmentStatus: this.fulfillmentStatusForTransition(
        nextStatus,
        reviewInput.fulfillmentStatus || record.fulfillmentStatus,
      ),
      verifiedBy: nextStatus === "approved" ? reviewInput.reviewerId : record.verifiedBy,
      approvedAt,
      expiresAt,
      suspendedAt: nextStatus === "suspended" ? now : record.suspendedAt,
      suspendedBy: nextStatus === "suspended" ? reviewInput.reviewerId : record.suspendedBy,
      suspensionReason: nextStatus === "suspended" ? reason : record.suspensionReason,
      revokedAt: nextStatus === "revoked" ? now : record.revokedAt,
      revokedBy: nextStatus === "revoked" ? reviewInput.reviewerId : record.revokedBy,
      revocationReason: nextStatus === "revoked" ? reason : record.revocationReason,
      invalidatedAt:
        nextStatus === "suspended" || nextStatus === "revoked" || nextStatus === "expired"
          ? now
          : record.invalidatedAt,
      appealState: reviewInput.appealState || this.appealStateForTransition(nextStatus, record.appealState),
      reviewHistory: Object.freeze([...record.reviewHistory, reviewEntry]),
      escalationHistory: this.appendEscalation(record.escalationHistory, reviewInput, now),
      notes: Object.freeze(reviewInput.note ? [...record.notes, reviewInput.note] : [...record.notes]),
      updatedAt: now,
      discoveryEligible: false,
    });
    const eligible = this.freezeRecord({
      ...updated,
      discoveryEligible: this.computeDiscoveryEligibility(updated),
    });

    this.records.set(recordId, eligible);
    this.persistPharmacy(eligible);
    this.persistTrustLineage(this.lineageEvent(record, eligible, reviewEntry, "pharmacy_verification"));

    return this.cloneRecord(eligible);
  }

  private requireRecord(recordId: string): PharmacyVerificationRecord {
    const record = this.records.get(recordId);

    if (!record) {
      throw new Error('Pharmacy verification record not found');
    }

    return record;
  }

  private cloneRecord(record: PharmacyVerificationRecord): PharmacyVerificationRecord {
    return this.freezeRecord({
      ...record,
      nafdacRegistrationNumbers: Object.freeze([...record.nafdacRegistrationNumbers]),
      regulatorEvidence: this.cloneOptionalObject(record.regulatorEvidence),
      verificationEvidence: this.cloneOptionalObject(record.verificationEvidence),
      reviewHistory: Object.freeze(
        record.reviewHistory.map((entry) => this.cloneReviewHistoryEntry(entry)),
      ),
      escalationHistory: Object.freeze(
        record.escalationHistory.map((entry) => this.cloneEscalationEntry(entry)),
      ),
      notes: Object.freeze([...record.notes]),
    });
  }

  private freezeRecord(record: PharmacyVerificationRecord): PharmacyVerificationRecord {
    return Object.freeze({
      ...record,
      nafdacRegistrationNumbers: Object.freeze([...(record.nafdacRegistrationNumbers || [])]),
      regulatorEvidence: this.cloneOptionalObject(record.regulatorEvidence),
      verificationEvidence: this.cloneOptionalObject(record.verificationEvidence),
      reviewHistory: Object.freeze(
        (record.reviewHistory || []).map((entry) => this.cloneReviewHistoryEntry(entry)),
      ),
      escalationHistory: Object.freeze(
        (record.escalationHistory || []).map((entry) => this.cloneEscalationEntry(entry)),
      ),
      notes: Object.freeze([...(record.notes || [])]),
    });
  }

  private normalizeReview(review?: PharmacyReviewInput | string): PharmacyReviewInput {
    if (!review) {
      return Object.freeze({});
    }

    if (typeof review === "string") {
      return Object.freeze({ note: review });
    }

    return Object.freeze({ ...review });
  }

  private reviewHistoryEntry(
    status: PharmacyVerificationState | "submitted",
    review: PharmacyReviewInput,
    createdAt: string,
  ): PharmacyReviewHistoryEntry {
    return Object.freeze({
      id: this.createId("pharmacy_review"),
      status,
      reviewerId: review.reviewerId,
      note: review.note,
      reason: review.reason,
      reasonCode: review.reasonCode,
      evidence: this.cloneOptionalObject(review.evidence),
      regulatorEvidence: this.cloneOptionalObject(review.regulatorEvidence),
      createdAt,
    });
  }

  private cloneReviewHistoryEntry(
    entry: PharmacyReviewHistoryEntry,
  ): PharmacyReviewHistoryEntry {
    return Object.freeze({
      ...entry,
      evidence: this.cloneOptionalObject(entry.evidence),
      regulatorEvidence: this.cloneOptionalObject(entry.regulatorEvidence),
    });
  }

  private cloneEscalationEntry(entry: PharmacyEscalationRecord): PharmacyEscalationRecord {
    return Object.freeze({
      ...entry,
      metadata: this.cloneOptionalObject(entry.metadata),
    });
  }

  private appendEscalation(
    existing: ReadonlyArray<PharmacyEscalationRecord>,
    review: PharmacyReviewInput,
    createdAt: string,
  ): ReadonlyArray<PharmacyEscalationRecord> {
    if (!review.escalation) {
      return Object.freeze([...existing]);
    }

    const metadata =
      typeof review.escalation === "string"
        ? undefined
        : this.cloneOptionalObject(review.escalation);
    const reason = typeof review.escalation === "string" ? review.escalation : review.reason;

    return Object.freeze([
      ...existing,
      Object.freeze({
        id: this.createId("pharmacy_escalation"),
        actorId: review.reviewerId,
        reason,
        metadata,
        createdAt,
      }),
    ]);
  }

  private fulfillmentStatusForTransition(
    nextStatus: PharmacyVerificationState,
    requested: PharmacyFulfillmentStatus,
  ): PharmacyFulfillmentStatus {
    if (nextStatus === "approved") {
      return requested === "not_verified" ? "review_verified" : requested;
    }

    if (nextStatus === "suspended" || nextStatus === "revoked" || nextStatus === "expired") {
      return nextStatus === "suspended" ? "suspended" : "restricted";
    }

    return requested;
  }

  private appealStateForTransition(
    nextStatus: PharmacyVerificationState,
    current: PharmacyAppealState,
  ): PharmacyAppealState {
    if (nextStatus === "approved") {
      return "accepted";
    }

    if (nextStatus === "rejected" || nextStatus === "revoked") {
      return current === "open" || current === "under_review" ? "rejected" : current;
    }

    return current;
  }

  private computeDiscoveryEligibility(
    record: PharmacyVerificationRecord,
    now: Date = new Date(),
  ): boolean {
    if (record.status !== "approved" || record.verificationStatus !== "approved") {
      return false;
    }

    if (record.suspendedAt || record.revokedAt || record.invalidatedAt) {
      return false;
    }

    if (record.fulfillmentStatus === "suspended" || record.fulfillmentStatus === "restricted") {
      return false;
    }

    if (!record.premisesLicense || !record.superintendentPharmacistLicense) {
      return false;
    }

    if (record.expiresAt) {
      const expiresAt = new Date(record.expiresAt).getTime();
      if (!Number.isFinite(expiresAt) || expiresAt <= now.getTime()) {
        return false;
      }
    }

    return true;
  }

  private lineageEvent(
    previous: PharmacyVerificationRecord,
    next: PharmacyVerificationRecord,
    review: PharmacyReviewHistoryEntry,
    source: string,
  ): HealthcareTrustLineageEvent {
    return Object.freeze({
      id: this.createId("trust_lineage"),
      subjectType: "pharmacy" as const,
      subjectId: next.id,
      previousStatus: previous.status,
      nextStatus: next.status,
      actorId: review.reviewerId,
      reasonCode: review.reasonCode,
      noteMetadata: Object.freeze({
        notePresent: Boolean(review.note),
        reasonPresent: Boolean(review.reason),
        appealState: next.appealState,
        discoveryEligible: next.discoveryEligible,
      }),
      source,
      createdAt: review.createdAt,
    });
  }

  private persistPharmacy(record: PharmacyVerificationRecord): void {
    void this.marketplacePersistence
      ?.persistPharmacyLegitimacy(record)
      .catch(() => undefined);
  }

  private persistTrustLineage(event: HealthcareTrustLineageEvent): void {
    void this.marketplacePersistence
      ?.persistHealthcareTrustLineageEvent(event)
      .catch(() => undefined);
  }

  private mergeObject(
    existing?: Readonly<Record<string, unknown>>,
    incoming?: Readonly<Record<string, unknown>>,
  ): Readonly<Record<string, unknown>> | undefined {
    if (!incoming) {
      return this.cloneOptionalObject(existing);
    }

    return Object.freeze({
      ...(existing || {}),
      ...incoming,
    });
  }

  private cloneOptionalObject(
    value?: Readonly<Record<string, unknown>>,
  ): Readonly<Record<string, unknown>> | undefined {
    return value ? Object.freeze({ ...value }) : undefined;
  }

  private optionalIso(value?: string): string | undefined {
    if (!value) {
      return undefined;
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }

  private defaultExpiry(isoNow: string): string {
    return new Date(
      new Date(isoNow).getTime() + DEFAULT_PHARMACY_TRUST_TTL_DAYS * 24 * 60 * 60 * 1000,
    ).toISOString();
  }

  private requiredPharmacyId(value: unknown) {
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new BadRequestException("pharmacyId is required");
    }
    const text = value.trim();
    if (text.endsWith(":demo") || text.toLowerCase() === "unprovided") {
      throw new BadRequestException("pharmacyId must be a real identifier.");
    }
    return text;
  }

  private optionalText(value?: string): string | undefined {
    const text = value?.trim();
    return text ? text : undefined;
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
