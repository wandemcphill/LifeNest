import { Injectable, Optional } from "@nestjs/common";
import { AuditService } from "../audit/audit.service";
import { HealthcareMarketplacePersistenceService } from "../healthcare-marketplace/healthcare-marketplace-persistence.service";
import { StorageService } from "../storage/storage.service";
import { logRuntimeEvent } from "../../common/observability/runtime-logger";
import { ProfessionalRoleElevationService } from "./role-elevation.service";

export type VerificationState =
  | "draft"
  | "pending"
  | "submitted"
  | "in_review"
  | "approved"
  | "rejected"
  | "suspended"
  | "revoked"
  | "expired";

export type VerificationSubjectType =
  | "professional"
  | "pharmacy"
  | "hospital"
  | "lab"
  | "laboratory"
  | "creator"
  | "storefront";

export type CredentialType =
  | "professional_license"
  | "facility_registration"
  | "pharmacy_premises_license"
  | "superintendent_pharmacist_license"
  | "lab_accreditation"
  | "nafdac_registration"
  | "identity_document"
  | "affiliation_letter"
  | "qualification_certificate"
  | "care_training_certificate";

export type CredentialDocumentScanStatus =
  | "required"
  | "not_required"
  | "pending"
  | "passed"
  | "failed";
export type CredentialDocumentModerationStatus =
  | "pending"
  | "not_required"
  | "approved"
  | "rejected";

export interface VerificationSubmissionInput {
  readonly subjectId?: string;
  readonly subjectType: VerificationSubjectType;
  readonly submittedBy?: string;
  readonly credentialType?: CredentialType;
  readonly documentIds?: ReadonlyArray<string>;
  readonly expiresAt?: string;
  readonly evidence?: Record<string, unknown>;
}

export interface CredentialUploadIntentInput {
  readonly ownerId?: string;
  readonly subjectId?: string;
  readonly subjectType?: VerificationSubjectType;
  readonly credentialType?: CredentialType;
  readonly sha256?: string;
  readonly mimeType?: string;
  readonly sizeBytes?: number;
  readonly filename?: string;
}

export interface CredentialDocumentReviewInput {
  readonly scanStatus?: CredentialDocumentScanStatus;
  readonly moderationStatus?: CredentialDocumentModerationStatus;
}

export interface CredentialDocumentRecord {
  readonly id: string;
  readonly ownerId: string;
  readonly subjectId?: string;
  readonly subjectType?: VerificationSubjectType;
  readonly credentialType: CredentialType;
  readonly objectKey: string;
  readonly sha256: string;
  readonly mimeType: string;
  readonly sizeBytes?: number;
  readonly filename?: string;
  readonly scanStatus: CredentialDocumentScanStatus;
  readonly moderationStatus: CredentialDocumentModerationStatus;
  readonly private: true;
  readonly createdAt: string;
}

export interface CredentialTrustBadge {
  readonly type: string;
  readonly label: string;
  readonly status: VerificationState;
  readonly verifiedUntil?: string;
  readonly sourceVerificationId: string;
}

export interface VerificationRecord {
  readonly id: string;
  readonly subjectId: string;
  readonly subjectType: VerificationSubjectType;
  readonly submittedBy?: string;
  readonly credentialType?: CredentialType;
  readonly status: VerificationState;
  readonly documentIds: ReadonlyArray<string>;
  readonly expiresAt?: string;
  readonly trustBadge?: CredentialTrustBadge;
  readonly evidence?: Readonly<Record<string, unknown>>;
  readonly notes: ReadonlyArray<string>;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface VerificationAuditContext {
  readonly actorId?: string;
  readonly actorRole?: string;
}

const ALLOWED_TRANSITIONS: Record<VerificationState, VerificationState[]> = {
  draft: ["pending", "submitted"],
  pending: ["submitted", "in_review", "rejected"],
  submitted: ["in_review", "rejected", "suspended"],
  in_review: ["approved", "rejected", "suspended", "revoked"],
  approved: ["suspended", "revoked", "expired"],
  rejected: ["submitted"],
  suspended: ["in_review", "rejected", "revoked"],
  revoked: [],
  expired: ["submitted"],
};

@Injectable()
export class VerificationService {
  private readonly records = new Map<string, VerificationRecord>();
  private readonly documents = new Map<string, CredentialDocumentRecord>();
  private readonly storage = new StorageService();

  constructor(
    @Optional() private readonly audit?: AuditService,
    private readonly marketplacePersistence?: HealthcareMarketplacePersistenceService,
    @Optional() private readonly roleElevation?: ProfessionalRoleElevationService,
  ) {}

  createCredentialUploadIntent(input: CredentialUploadIntentInput = {}) {
    const ownerId = input.ownerId || "user:demo";
    const sha256 = this.requiredText(input.sha256, "sha256");
    const mimeType = this.requiredText(input.mimeType, "mimeType");
    const credentialType = this.normalizeCredentialType(input.credentialType);
    const upload = this.storage.createUploadIntent({
      ownerId,
      sha256,
      mimeType,
      visibility: "private",
    });
    const now = new Date().toISOString();
    const document = Object.freeze({
      id: this.createId("credential_document"),
      ownerId,
      subjectId: input.subjectId,
      subjectType: input.subjectType,
      credentialType,
      objectKey: upload.objectKey,
      sha256,
      mimeType,
      sizeBytes: input.sizeBytes,
      filename: input.filename,
      scanStatus: upload.scanStatus as CredentialDocumentScanStatus,
      moderationStatus:
        upload.moderationStatus as CredentialDocumentModerationStatus,
      private: true as const,
      createdAt: now,
    });

    this.documents.set(document.id, document);
    this.persistCredentialDocument(document);
    this.auditVerification('verification.credential_upload_intent.created', {
      actorId: ownerId,
      entityId: document.id,
      metadata: {
        subjectType: document.subjectType,
        subjectId: document.subjectId,
        credentialType: document.credentialType,
        scanStatus: document.scanStatus,
        moderationStatus: document.moderationStatus,
        private: true,
      },
    });

    return Object.freeze({
      document: this.cloneDocument(document),
      upload,
      policy: this.storage.signedUrlPolicy(),
    });
  }

  submitVerification(input: VerificationSubmissionInput): VerificationRecord {
    const now = new Date().toISOString();
    const documentIds = this.uniqueStrings(input.documentIds || []);
    this.assertCredentialDocumentsMatchSubmission(input, documentIds);
    const record = Object.freeze({
      id: this.createId("verification"),
      subjectId: input.subjectId || `${input.subjectType}:demo`,
      subjectType: input.subjectType,
      submittedBy: input.submittedBy,
      credentialType: input.credentialType,
      status: "submitted" as const,
      documentIds: Object.freeze(documentIds),
      expiresAt: this.optionalIso(input.expiresAt),
      trustBadge: undefined,
      evidence: input.evidence
        ? Object.freeze({ ...input.evidence })
        : undefined,
      notes: Object.freeze([]),
      createdAt: now,
      updatedAt: now,
    });

    this.records.set(record.id, record);
    this.persistVerification(record);
    this.auditVerification('verification.request.submitted', {
      actorId: record.submittedBy,
      entityId: record.id,
      metadata: this.verificationAuditMetadata(record),
    });

    return this.cloneRecord(record);
  }

  beginReview(verificationId: string, note?: string, audit?: VerificationAuditContext): VerificationRecord {
    return this.transitionVerification(verificationId, "in_review", note, audit);
  }

  /**
   * Approve a verification AND elevate the subject user's role in the SAME
   * request lifecycle. The role write is performed and awaited BEFORE the
   * approval transition is committed: if it fails, this method throws and the
   * record is never moved to `approved` (fail closed — no phantom approval, no
   * background elevation).
   */
  async approve(
    verificationId: string,
    note?: string,
    audit?: VerificationAuditContext,
  ): Promise<VerificationRecord> {
    const record = this.requireRecord(verificationId);
    const allowed = ALLOWED_TRANSITIONS[record.status];
    if (allowed.indexOf("approved") < 0) {
      throw new Error(
        `Cannot move verification from ${record.status} to approved`,
      );
    }
    this.assertCredentialDocumentsReadyForApproval(record);

    // Elevate first, awaited and fail-closed. A persistence failure here aborts
    // the approval entirely.
    await this.elevateForApproval(record);

    // Commit the approval only after the role is durably written.
    return this.transitionVerification(verificationId, "approved", note, audit);
  }

  reject(verificationId: string, note?: string, audit?: VerificationAuditContext): VerificationRecord {
    return this.transitionVerification(verificationId, "rejected", note, audit);
  }

  suspend(verificationId: string, note?: string, audit?: VerificationAuditContext): VerificationRecord {
    return this.transitionVerification(verificationId, "suspended", note, audit);
  }

  revoke(verificationId: string, note?: string, audit?: VerificationAuditContext): VerificationRecord {
    return this.transitionVerification(verificationId, "revoked", note, audit);
  }

  expire(verificationId: string, note?: string, audit?: VerificationAuditContext): VerificationRecord {
    return this.transitionVerification(verificationId, "expired", note, audit);
  }

  resubmit(
    verificationId: string,
    evidence?: Record<string, unknown>,
    audit?: VerificationAuditContext,
  ): VerificationRecord {
    const record = this.requireRecord(verificationId);

    if (record.status !== "rejected" && record.status !== "expired") {
      throw new Error(
        "Only rejected or expired verifications can be resubmitted",
      );
    }

    const updated = Object.freeze({
      ...record,
      status: "submitted" as const,
      evidence: evidence ? Object.freeze({ ...evidence }) : record.evidence,
      trustBadge: undefined,
      notes: Object.freeze([...record.notes, "Resubmitted"]),
      updatedAt: new Date().toISOString(),
    });

    this.records.set(verificationId, updated);
    this.persistVerification(updated);
    this.auditVerification('verification.request.resubmitted', {
      actorId: audit?.actorId ?? updated.submittedBy,
      entityId: updated.id,
      metadata: {
        ...this.verificationAuditMetadata(updated),
        actorRole: audit?.actorRole,
        evidenceUpdated: Boolean(evidence),
      },
    });

    return this.cloneRecord(updated);
  }

  transitionVerification(
    verificationId: string,
    nextStatus: VerificationState,
    note?: string,
    audit?: VerificationAuditContext,
  ): VerificationRecord {
    const record = this.requireRecord(verificationId);
    const allowed = ALLOWED_TRANSITIONS[record.status];

    if (allowed.indexOf(nextStatus) < 0) {
      throw new Error(
        `Cannot move verification from ${record.status} to ${nextStatus}`,
      );
    }

    if (nextStatus === "approved") {
      this.assertCredentialDocumentsReadyForApproval(record);
    }

    const notes = note ? [...record.notes, note] : [...record.notes];
    const updated = Object.freeze({
      ...record,
      status: nextStatus,
      trustBadge:
        nextStatus === "approved"
          ? this.trustBadgeFor(record)
          : ["suspended", "revoked", "expired"].includes(nextStatus)
            ? undefined
            : record.trustBadge,
      notes: Object.freeze(notes),
      updatedAt: new Date().toISOString(),
    });

    this.records.set(verificationId, updated);
    this.persistVerification(updated);
    this.auditVerification(`verification.request.${nextStatus}`, {
      actorId: audit?.actorId,
      entityId: updated.id,
      metadata: {
        ...this.verificationAuditMetadata(updated),
        fromStatus: record.status,
        toStatus: nextStatus,
        actorRole: audit?.actorRole,
        notePresent: Boolean(note),
      },
    });

    return this.cloneRecord(updated);
  }

  getVerification(verificationId: string): VerificationRecord | undefined {
    const record = this.records.get(verificationId);
    return record ? this.cloneRecord(record) : undefined;
  }

  listVerifications(
    status?: VerificationState,
  ): ReadonlyArray<VerificationRecord> {
    const records = status
      ? Array.from(this.records.values()).filter(
          (record) => record.status === status,
        )
      : Array.from(this.records.values());

    return Object.freeze(records.map((record) => this.cloneRecord(record)));
  }

  listMine(submittedBy?: string): ReadonlyArray<VerificationRecord> {
    return Object.freeze(
      Array.from(this.records.values())
        .filter((record) => !submittedBy || record.submittedBy === submittedBy)
        .map((record) => this.cloneRecord(record)),
    );
  }

  listExpiring(withinDays = 60): ReadonlyArray<VerificationRecord> {
    const now = Date.now();
    const horizon =
      now +
      Math.max(1, Math.min(Math.round(withinDays), 365)) * 24 * 60 * 60 * 1000;
    return Object.freeze(
      Array.from(this.records.values())
        .filter((record) => record.status === "approved")
        .filter((record) => {
          const expiresAt = record.expiresAt
            ? new Date(record.expiresAt).getTime()
            : undefined;
          return (
            expiresAt !== undefined && expiresAt >= now && expiresAt <= horizon
          );
        })
        .map((record) => this.cloneRecord(record)),
    );
  }

  subjectTrust(subjectType: VerificationSubjectType, subjectId: string) {
    const approved = Array.from(this.records.values()).filter(
      (record) =>
        record.subjectType === subjectType &&
        record.subjectId === subjectId &&
        this.isCurrentlyApproved(record),
    );

    return Object.freeze({
      subjectType,
      subjectId,
      verificationState: approved.length > 0 ? "approved" : "submitted",
      directoryEligible: approved.length > 0,
      consultationEligible: approved.length > 0,
      trustBadges: Object.freeze(
        approved.map((record) => record.trustBadge).filter(Boolean),
      ),
      lastVerifiedAt: approved
        .map((record) => record.updatedAt)
        .sort()
        .at(-1),
      verifiedUntil: approved
        .map((record) => record.expiresAt)
        .filter((value): value is string => Boolean(value))
        .sort()[0],
    });
  }

  getCredentialDocument(
    documentId: string,
  ): CredentialDocumentRecord | undefined {
    const document = this.documents.get(documentId);
    return document ? this.cloneDocument(document) : undefined;
  }

  updateCredentialDocumentStatus(
    documentId: string,
    input: CredentialDocumentReviewInput = {},
    audit?: VerificationAuditContext,
  ): CredentialDocumentRecord {
    const document = this.documents.get(documentId);

    if (!document) {
      throw new Error("Credential document not found");
    }

    const updated = Object.freeze({
      ...document,
      scanStatus: input.scanStatus || document.scanStatus,
      moderationStatus: input.moderationStatus || document.moderationStatus,
    });

    this.documents.set(documentId, updated);
    this.persistCredentialDocument(updated);
    this.auditVerification('verification.credential_document.status_updated', {
      actorId: audit?.actorId,
      entityId: documentId,
      metadata: {
        subjectType: updated.subjectType,
        subjectId: updated.subjectId,
        credentialType: updated.credentialType,
        fromScanStatus: document.scanStatus,
        toScanStatus: updated.scanStatus,
        fromModerationStatus: document.moderationStatus,
        toModerationStatus: updated.moderationStatus,
        actorRole: audit?.actorRole,
      },
    });

    return this.cloneDocument(updated);
  }

  async verifyProfessionalLicense(
    input: { professionalId?: string; licenseNumber?: string; userId?: string } = {},
  ) {
    const submitted = this.submitVerification({
      subjectType: "professional",
      subjectId: input.professionalId || "professional:demo",
      submittedBy: input.userId,
      credentialType: "professional_license",
      evidence: {
        licenseNumber: input.licenseNumber || "unprovided",
      },
    });
    const inReview = this.beginReview(
      submitted.id,
      "Professional license review started",
    );
    const approved = await this.approve(inReview.id, "Professional license approved");

    return Object.freeze({
      verified: true,
      ...approved,
    });
  }

  async verifyHospital(
    input: { hospitalId?: string; registrationNumber?: string; userId?: string } = {},
  ) {
    const submitted = this.submitVerification({
      subjectType: "hospital",
      subjectId: input.hospitalId || "hospital:demo",
      submittedBy: input.userId,
      credentialType: "facility_registration",
      evidence: {
        registrationNumber: input.registrationNumber || "unprovided",
      },
    });
    const inReview = this.beginReview(
      submitted.id,
      "Hospital verification review started",
    );
    const approved = await this.approve(inReview.id, "Hospital approved");

    return Object.freeze({
      verified: true,
      ...approved,
    });
  }

  getAllowedTransitions(
    status: VerificationState,
  ): ReadonlyArray<VerificationState> {
    return Object.freeze([...ALLOWED_TRANSITIONS[status]]);
  }

  private requireRecord(verificationId: string): VerificationRecord {
    const record = this.records.get(verificationId);

    if (!record) {
      throw new Error("Verification record not found");
    }

    return record;
  }

  private persistCredentialDocument(document: CredentialDocumentRecord): void {
    void this.marketplacePersistence
      ?.persistCredentialDocument(document)
      .catch((error) =>
        logRuntimeEvent({
          level: 'error',
          service: 'verification',
          event: 'verification.credential_document.persist_failed',
          error,
          metadata: { documentId: document.id },
        }),
      );
  }

  private persistVerification(record: VerificationRecord): void {
    void this.marketplacePersistence
      ?.persistVerificationRequest(record)
      .catch((error) =>
        logRuntimeEvent({
          level: 'error',
          service: 'verification',
          event: 'verification.request.persist_failed',
          error,
          metadata: { verificationId: record.id },
        }),
      );
  }

  /**
   * On approval, elevate the submitting user's platform role to match the
   * verified subject (doctor / pharmacist / laboratory / hospital / creator).
   * Best-effort and downgrade-safe: the elevation service guards against
   * accidental downgrade and missing/unavailable persistence. The resulting
   * role takes effect on the next authenticated request because the JWT
   * strategy resolves `User.role` from the database per request — no re-login
   * is required.
   */
  /**
   * Perform role elevation inline as part of approval. Identity + target role
   * are derived from durable data (submittedBy is only a hint). A non-elevated
   * RESULT (storefront subject, already-elevated, downgrade-protected) is NOT a
   * failure and lets approval proceed; a thrown persistence error propagates so
   * `approve()` fails closed.
   */
  private async elevateForApproval(record: VerificationRecord): Promise<void> {
    if (!this.roleElevation) {
      return;
    }
    let result: Awaited<
      ReturnType<ProfessionalRoleElevationService["elevateOnApproval"]>
    >;
    try {
      result = await this.roleElevation.elevateOnApproval({
        userId: record.submittedBy,
        subjectType: record.subjectType,
        subjectId: record.subjectId,
      });
    } catch (error) {
      logRuntimeEvent({
        level: "error",
        service: "verification",
        event: "verification.role.elevation_failed",
        message: "Professional role elevation failed; approval aborted",
        error,
        metadata: {
          verificationId: record.id,
          subjectType: record.subjectType,
          subjectId: record.subjectId,
        },
      });
      throw error;
    }
    if (result.elevated) {
      this.auditVerification("verification.role.elevated", {
        actorId: result.userId ?? record.submittedBy,
        entityId: record.id,
        metadata: {
          subjectType: record.subjectType,
          subjectId: record.subjectId,
          previousRole: result.previousRole,
          nextRole: result.nextRole,
        },
      });
    }
  }

  private auditVerification(
    action: string,
    input: {
      actorId?: string;
      entityId: string;
      metadata?: Record<string, unknown>;
    },
  ): void {
    this.audit?.log({
      actorId: input.actorId,
      action,
      entityType: "verification",
      entityId: input.entityId,
      metadata: input.metadata,
    });
  }

  private verificationAuditMetadata(record: VerificationRecord): Record<string, unknown> {
    return {
      verificationId: record.id,
      subjectId: record.subjectId,
      subjectType: record.subjectType,
      credentialType: record.credentialType,
      status: record.status,
      submittedBy: record.submittedBy,
      documentCount: record.documentIds.length,
      expiresAt: record.expiresAt,
      trustBadgeType: record.trustBadge?.type,
      evidencePresent: Boolean(record.evidence),
      noteCount: record.notes.length,
    };
  }

  private assertCredentialDocumentsMatchSubmission(
    input: VerificationSubmissionInput,
    documentIds: ReadonlyArray<string>,
  ): void {
    for (const documentId of documentIds) {
      const document = this.documents.get(documentId);

      if (!document) {
        throw new Error("Credential document not found");
      }

      if (input.submittedBy && document.ownerId !== input.submittedBy) {
        throw new Error("Credential document does not belong to submitter");
      }

      if (document.subjectId && document.subjectId !== input.subjectId) {
        throw new Error("Credential document subject does not match request");
      }

      if (document.subjectType && document.subjectType !== input.subjectType) {
        throw new Error("Credential document subject type does not match request");
      }

      if (input.credentialType && document.credentialType !== input.credentialType) {
        throw new Error("Credential document type does not match request");
      }
    }
  }

  private assertCredentialDocumentsReadyForApproval(
    record: VerificationRecord,
  ): void {
    for (const documentId of record.documentIds) {
      const document = this.documents.get(documentId);

      if (!document) {
        throw new Error("Credential document not found");
      }

      if (record.submittedBy && document.ownerId !== record.submittedBy) {
        throw new Error("Credential document does not belong to submitter");
      }

      if (document.subjectId && document.subjectId !== record.subjectId) {
        throw new Error("Credential document subject does not match request");
      }

      if (document.subjectType && document.subjectType !== record.subjectType) {
        throw new Error("Credential document subject type does not match request");
      }

      if (record.credentialType && document.credentialType !== record.credentialType) {
        throw new Error("Credential document type does not match request");
      }

      if (!["passed", "not_required"].includes(document.scanStatus)) {
        throw new Error("Credential document scan must pass before approval");
      }

      if (!["approved", "not_required"].includes(document.moderationStatus)) {
        throw new Error("Credential document moderation must pass before approval");
      }
    }
  }

  private isCurrentlyApproved(record: VerificationRecord): boolean {
    if (record.status !== "approved") {
      return false;
    }

    if (!record.expiresAt) {
      return true;
    }

    return new Date(record.expiresAt).getTime() >= Date.now();
  }

  private cloneRecord(record: VerificationRecord): VerificationRecord {
    return Object.freeze({
      ...record,
      documentIds: Object.freeze([...record.documentIds]),
      trustBadge: record.trustBadge
        ? Object.freeze({ ...record.trustBadge })
        : undefined,
      evidence: record.evidence
        ? Object.freeze({ ...record.evidence })
        : undefined,
      notes: Object.freeze([...record.notes]),
    });
  }

  private cloneDocument(
    document: CredentialDocumentRecord,
  ): CredentialDocumentRecord {
    return Object.freeze({ ...document });
  }

  private trustBadgeFor(
    record: VerificationRecord,
  ): CredentialTrustBadge | undefined {
    if (!record.credentialType) {
      return undefined;
    }

    return Object.freeze({
      type: `${record.credentialType}_verified`,
      label: record.credentialType
        .split("_")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" "),
      status: "approved" as const,
      verifiedUntil: record.expiresAt,
      sourceVerificationId: record.id,
    });
  }

  private normalizeCredentialType(value?: CredentialType): CredentialType {
    const allowed: CredentialType[] = [
      "professional_license",
      "facility_registration",
      "pharmacy_premises_license",
      "superintendent_pharmacist_license",
      "lab_accreditation",
      "nafdac_registration",
      "identity_document",
      "affiliation_letter",
      "qualification_certificate",
      "care_training_certificate",
    ];

    return value && allowed.includes(value) ? value : "professional_license";
  }

  private requiredText(value: unknown, field: string) {
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new Error(`${field} is required`);
    }

    return value.trim();
  }

  private optionalIso(value?: string) {
    if (!value) {
      return undefined;
    }

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
  }

  private uniqueStrings(values: ReadonlyArray<string>) {
    return Array.from(
      new Set(values.map((value) => value.trim()).filter(Boolean)),
    );
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
