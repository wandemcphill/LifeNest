import { Injectable, Optional, type OnModuleInit } from "@nestjs/common";
import { randomUUID } from "crypto";
import { logRuntimeEvent } from "../../common/observability/runtime-logger";
import type { AuditEvent, AuditService } from "../audit/audit.service";
import { RealtimeEventService } from "../realtime";
import {
  ProfessionalAvailabilityDecision,
  ProfessionalAvailabilitySlot,
  ProfessionalConsultationMode,
  ProfessionalService,
} from "../professionals/professional.service";
import { HealthcareMarketplacePersistenceService } from "../healthcare-marketplace/healthcare-marketplace-persistence.service";
import {
  type CrisisHandoffStatus,
  isCrisisHandoffStatus,
} from "./clinical-lifecycle";
import {
  isLabTestOrderLifecycleStatus,
  isPrescriptionLifecycleStatus,
  type ClinicalReviewLineage,
  type LabTestOrderLifecycleStatus,
  type PrescriptionLifecycleStatus,
} from "./clinical-lifecycle";
import type { LabDirectoryRecord } from "../lab-directory/lab-directory.service";
import { LabDirectoryService } from "../lab-directory/lab-directory.service";

export type ConsultationMode = "video" | "audio" | "chat" | "in_person";
export type ConsultationDeliveryType = "remote" | "facility" | "home_visit";
export type ConsultationUrgency =
  | "routine"
  | "same_day"
  | "urgent"
  | "emergency";

export type ConsultationStatus =
  | "booked"
  | "confirmed"
  | "live"
  | "completed"
  | "cancelled";

export type ConsultationPaymentStatus = "pending" | "paid" | "refunded";
export type ConsultationSlotHoldStatus =
  | "held"
  | "booked"
  | "expired"
  | "released";
export type PrescriptionStatus = PrescriptionLifecycleStatus;
export type LabTestOrderStatus = LabTestOrderLifecycleStatus;
export type ConsultationProtectedCheckoutEntityType =
  | "consultation"
  | "healthcare_booking"
  | "provider_service"
  | "lab_test_order"
  | "platform";
export type ConsultationProtectionMode =
  | "direct"
  | "escrow_optional"
  | "escrow_required";
export type ConsultationProtectionPolicyScope =
  | "platform"
  | "category"
  | "provider"
  | "product"
  | "service";

export interface ConsultationProtectedCheckoutMetadata {
  readonly protectedTransactionId?: string;
  readonly protectedReference?: string;
  readonly paymentReference?: string;
  readonly status?: string;
  readonly protectionMode?: ConsultationProtectionMode;
  readonly protectedCheckoutSelected?: boolean;
  readonly escrowFeeAmount?: number;
  readonly totalPaymentAmount?: number;
  readonly entityType?: ConsultationProtectedCheckoutEntityType;
  readonly entityId?: string;
  readonly policyScope?: ConsultationProtectionPolicyScope;
  readonly policyScopeId?: string;
  readonly context?: Readonly<Record<string, unknown>>;
}

export interface ConsultationBookingInput {
  readonly patientId?: string;
  readonly professionalId?: string;
  readonly scheduledFor?: string;
  readonly startsAt?: string;
  readonly durationMinutes?: number;
  readonly mode?: ConsultationMode;
  readonly deliveryType?: ConsultationDeliveryType;
  readonly urgency?: ConsultationUrgency;
  readonly serviceOfferingId?: string;
  readonly holdId?: string;
  readonly homeVisitAddress?: Record<string, unknown>;
  readonly reason?: string;
  readonly amount?: number;
  readonly currency?: string;
  readonly protectedCheckout?: ConsultationProtectedCheckoutMetadata | null;
  readonly protectedCheckoutMetadata?: ConsultationProtectedCheckoutMetadata | null;
}

export interface ConsultationBooking {
  readonly id: string;
  readonly patientId: string;
  readonly professionalId: string;
  readonly scheduledFor: string;
  readonly endsAt: string;
  readonly durationMinutes: number;
  readonly mode: ConsultationMode;
  readonly deliveryType: ConsultationDeliveryType;
  readonly urgency: ConsultationUrgency;
  readonly serviceOfferingId?: string;
  readonly holdId?: string;
  readonly homeVisitAddress?: Readonly<Record<string, unknown>>;
  readonly reason?: string;
  readonly amount: number;
  readonly currency: string;
  readonly protectedCheckout?: ConsultationProtectedCheckoutMetadata | null;
  readonly status: ConsultationStatus;
  readonly paymentStatus: ConsultationPaymentStatus;
  readonly availabilityWindowId?: string;
  readonly roomType: "consultation_room";
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly cancelledReason?: string;
}

export interface ConsultationAvailabilityQuery {
  readonly professionalId?: string;
  readonly from?: string;
  readonly to?: string;
  readonly durationMinutes?: number;
  readonly mode?: ConsultationMode;
  readonly deliveryType?: ConsultationDeliveryType;
  readonly urgency?: ConsultationUrgency;
  readonly sameDay?: boolean;
  readonly emergency?: boolean;
  readonly homeVisit?: boolean;
  readonly remoteConsultation?: boolean;
}

export interface ConsultationAvailabilitySlot extends ProfessionalAvailabilitySlot {
  readonly status: "available" | "booked";
  readonly reason?: string;
  readonly conflictingConsultationId?: string;
  readonly conflictingHoldId?: string;
}

export interface ConsultationAvailabilityCheckInput {
  readonly professionalId?: string;
  readonly scheduledFor?: string;
  readonly startsAt?: string;
  readonly durationMinutes?: number;
  readonly mode?: ConsultationMode;
  readonly deliveryType?: ConsultationDeliveryType;
  readonly urgency?: ConsultationUrgency;
  readonly excludeConsultationId?: string;
  readonly excludeHoldId?: string;
}

export interface ConsultationSlotHoldInput extends ConsultationAvailabilityCheckInput {
  readonly patientId?: string;
  readonly serviceOfferingId?: string;
  readonly homeVisitAddress?: Record<string, unknown>;
  readonly protectedCheckout?: ConsultationProtectedCheckoutMetadata | null;
  readonly protectedCheckoutMetadata?: ConsultationProtectedCheckoutMetadata | null;
  readonly idempotencyKey?: string;
  readonly expiresInMinutes?: number;
}

export interface ConsultationSlotHold {
  readonly id: string;
  readonly patientId: string;
  readonly professionalId: string;
  readonly serviceOfferingId?: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly durationMinutes: number;
  readonly mode: ConsultationMode;
  readonly deliveryType: ConsultationDeliveryType;
  readonly urgency: ConsultationUrgency;
  readonly status: ConsultationSlotHoldStatus;
  readonly homeVisitAddress?: Readonly<Record<string, unknown>>;
  readonly protectedCheckout?: ConsultationProtectedCheckoutMetadata | null;
  readonly idempotencyKey?: string;
  readonly expiresAt: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ConsultationAvailabilityResponse {
  readonly professionalId: string;
  readonly durationMinutes: number;
  readonly acceptsUnscheduledBookings: boolean;
  readonly slots: ReadonlyArray<ConsultationAvailabilitySlot>;
}

export interface PrescriptionItemInput {
  readonly medicineName?: string;
  readonly dosage?: string;
  readonly frequency?: string;
  readonly duration?: string;
  readonly quantity?: number;
  readonly instructions?: string;
}

export interface PrescriptionItem {
  readonly medicineName: string;
  readonly dosage?: string;
  readonly frequency?: string;
  readonly duration?: string;
  readonly quantity?: number;
  readonly instructions?: string;
}

export interface PrescriptionInput {
  readonly items?: ReadonlyArray<PrescriptionItemInput>;
  readonly diagnosis?: string;
  readonly notes?: string;
  readonly status?: PrescriptionStatus;
  readonly pharmacyId?: string;
  readonly dosage?: string;
  readonly route?: string;
  readonly duration?: string;
  readonly precautions?: Readonly<Record<string, unknown>>;
  readonly refillPolicy?: Readonly<Record<string, unknown>>;
  readonly pharmacyFulfillment?: Readonly<Record<string, unknown>>;
  readonly prescribingProviderId?: string;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly idempotencyKey?: string;
  readonly revisionOfPrescriptionId?: string;
  readonly parentPrescriptionId?: string;
  readonly reviewNotes?: string;
  readonly reviewReason?: string;
  readonly reviewerId?: string;
  readonly reviewerRole?: string;
  readonly accessReason?: string;
}

export interface ConsultationPrescription {
  readonly id: string;
  readonly consultationId: string;
  readonly patientId: string;
  readonly professionalId: string;
  readonly prescribingProviderId: string;
  readonly diagnosis?: string;
  readonly notes?: string;
  readonly pharmacyId?: string;
  readonly status: PrescriptionStatus;
  readonly items: ReadonlyArray<PrescriptionItem>;
  readonly dosage?: string;
  readonly route?: string;
  readonly duration?: string;
  readonly precautions?: Readonly<Record<string, unknown>>;
  readonly refillPolicy?: Readonly<Record<string, unknown>>;
  readonly pharmacyFulfillment?: Readonly<Record<string, unknown>>;
  readonly reviewLineage?: ClinicalReviewLineage;
  readonly pharmacyValidationLineage?: Readonly<Record<string, unknown>>;
  readonly parentPrescriptionId?: string;
  readonly revision: number;
  readonly idempotencyKey?: string;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly approvedById?: string;
  readonly approvedAt?: string;
  readonly rejectedById?: string;
  readonly rejectedAt?: string;
  readonly rejectionReason?: string;
  readonly revisionRequestedById?: string;
  readonly revisionRequestedAt?: string;
  readonly revisionRequestedReason?: string;
  readonly issuedAt: string;
  readonly sentToPharmacyAt?: string;
  readonly dispensedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly cancelledReason?: string;
  readonly cancelledAt?: string;
}

export interface PrescriptionLifecycleInput {
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly reviewerId?: string;
  readonly reviewerRole?: string;
  readonly reviewNotes?: string;
  readonly reason?: string;
  readonly accessReason?: string;
  readonly idempotencyKey?: string;
  readonly pharmacyId?: string;
  readonly pharmacyFulfillment?: Readonly<Record<string, unknown>>;
  readonly dispensedAt?: string;
}

export interface LabTestOrderInput {
  readonly tests?: ReadonlyArray<string>;
  readonly labId?: string;
  readonly diagnosis?: string;
  readonly notes?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly assignmentReason?: string;
}

export interface LabTestOrderStatusHistoryEntry {
  readonly status: LabTestOrderStatus;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly reason?: string;
  readonly createdAt: string;
}

export interface LabTestOrderLifecycleUpdateInput {
  readonly status: LabTestOrderStatus;
  readonly reason?: string;
  readonly labId?: string;
  readonly resultMetadata?: Readonly<Record<string, unknown>>;
  readonly resultSummary?: string;
  readonly reviewedById?: string;
  readonly reviewedByRole?: string;
  readonly reviewStatus?: "pending" | "approved" | "rejected" | "revision_requested";
  readonly reviewNotes?: string;
  readonly abnormalResult?: boolean;
  readonly escalationReason?: string;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

export interface ConsultationLabTestOrder {
  readonly id: string;
  readonly consultationId: string;
  readonly patientId: string;
  readonly professionalId: string;
  readonly labId?: string;
  readonly diagnosis?: string;
  readonly notes?: string;
  readonly status: LabTestOrderStatus;
  readonly tests: ReadonlyArray<string>;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly resultMetadata?: Readonly<Record<string, unknown>>;
  readonly resultSummary?: string;
  readonly reviewLineage?: ClinicalReviewLineage;
  readonly statusHistory?: ReadonlyArray<LabTestOrderStatusHistoryEntry>;
  readonly assignedAt?: string;
  readonly sampleCollectedAt?: string;
  readonly processingAt?: string;
  readonly resultIngestedAt?: string;
  readonly clinicianReviewAt?: string;
  readonly releasedToPatientAt?: string;
  readonly abnormalEscalatedAt?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly cancelledReason?: string;
  readonly cancelledAt?: string;
}

export interface ConsultationClinicalIntakeInput {
  readonly id?: string;
  readonly patientId?: string;
  readonly professionalId?: string;
  readonly symptomSummary?: string;
  readonly painLocation?: Readonly<Record<string, unknown>>;
  readonly bodyMap?: Readonly<Record<string, unknown>>;
  readonly answers?: unknown;
  readonly triageMetadata?: Readonly<Record<string, unknown>>;
  readonly escalationRecommendation?: Readonly<Record<string, unknown>>;
  readonly routingLogic?: Readonly<Record<string, unknown>>;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly idempotencyKey?: string;
}

export interface ConsultationClinicalIntakeRecord {
  readonly id: string;
  readonly consultationId: string;
  readonly patientId: string;
  readonly professionalId?: string;
  readonly symptomSummary?: string;
  readonly painLocation?: Readonly<Record<string, unknown>>;
  readonly answers?: unknown;
  readonly triageMetadata?: Readonly<Record<string, unknown>>;
  readonly escalationRecommendation?: Readonly<Record<string, unknown>>;
  readonly routingLogic?: Readonly<Record<string, unknown>>;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ConsultationClinicalNoteInput {
  readonly id?: string;
  readonly patientId?: string;
  readonly professionalId?: string;
  readonly noteType?: string;
  readonly content?: string;
  readonly structuredData?: Readonly<Record<string, unknown>>;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly idempotencyKey?: string;
}

export interface ConsultationClinicalNoteRecord {
  readonly id: string;
  readonly consultationId: string;
  readonly patientId: string;
  readonly professionalId?: string;
  readonly noteType: string;
  readonly content: string;
  readonly structuredData?: Readonly<Record<string, unknown>>;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ConsultationClinicalAttachmentInput {
  readonly id?: string;
  readonly patientId?: string;
  readonly professionalId?: string;
  readonly uploadedById?: string;
  readonly uploadedByRole?: string;
  readonly attachmentKind?: string;
  readonly objectKey?: string;
  readonly objectVersion?: string;
  readonly sha256?: string;
  readonly checksum?: string;
  readonly contentHash?: string;
  readonly mimeType?: string;
  readonly filename?: string;
  readonly sizeBytes?: number;
  readonly notes?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly uploaderIdentity?: Readonly<Record<string, unknown>>;
  readonly uploadSource?: string;
  readonly moderationStatus?: string;
  readonly escalationState?: string;
  readonly malwareReviewStatus?: string;
  readonly visibilityStatus?: string;
  readonly quarantineState?: string;
  readonly quarantineReason?: string;
  readonly suspensionReason?: string;
  readonly suspendedAt?: string;
  readonly orphanCleanupAfter?: string;
  readonly retentionExpiresAt?: string;
  readonly legalHold?: boolean;
  readonly legalHoldReason?: string;
  readonly legalHoldUntil?: string;
  readonly checksumVerifiedAt?: string;
  readonly encryptionMetadata?: Readonly<Record<string, unknown>>;
  readonly accessScope?: string;
  readonly continuityLinkage?: Readonly<Record<string, unknown>>;
  readonly replayLineage?: Readonly<Record<string, unknown>>;
  readonly signedUrlIssuedAt?: string;
  readonly signedUrlExpiresAt?: string;
  readonly signedUrlPolicy?: Readonly<Record<string, unknown>>;
  readonly softDeletedAt?: string;
  readonly deletedById?: string;
  readonly deletionReason?: string;
  readonly immutableEvidence?: boolean;
  readonly evidencePreservedAt?: string;
  readonly moderationEscalationLineage?: Readonly<Record<string, unknown>>;
  readonly lifecycleState?: string;
  readonly idempotencyKey?: string;
}

export interface ConsultationClinicalAttachmentRecord {
  readonly id: string;
  readonly consultationId: string;
  readonly patientId: string;
  readonly professionalId?: string;
  readonly uploadedById?: string;
  readonly uploadedByRole?: string;
  readonly attachmentKind: string;
  readonly objectKey: string;
  readonly objectVersion?: string;
  readonly sha256?: string;
  readonly checksum?: string;
  readonly contentHash?: string;
  readonly mimeType?: string;
  readonly filename?: string;
  readonly sizeBytes?: number;
  readonly notes?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly uploaderIdentity?: Readonly<Record<string, unknown>>;
  readonly uploadSource?: string;
  readonly moderationStatus?: string;
  readonly escalationState?: string;
  readonly malwareReviewStatus?: string;
  readonly visibilityStatus: string;
  readonly quarantineState: string;
  readonly quarantineReason?: string;
  readonly suspensionReason?: string;
  readonly suspendedAt?: string;
  readonly orphanCleanupAfter?: string;
  readonly retentionExpiresAt?: string;
  readonly legalHold: boolean;
  readonly legalHoldReason?: string;
  readonly legalHoldUntil?: string;
  readonly checksumVerifiedAt?: string;
  readonly encryptionMetadata?: Readonly<Record<string, unknown>>;
  readonly accessScope: string;
  readonly continuityLinkage?: Readonly<Record<string, unknown>>;
  readonly replayLineage?: Readonly<Record<string, unknown>>;
  readonly signedUrlIssuedAt?: string;
  readonly signedUrlExpiresAt?: string;
  readonly signedUrlPolicy?: Readonly<Record<string, unknown>>;
  readonly softDeletedAt?: string;
  readonly deletedById?: string;
  readonly deletionReason?: string;
  readonly immutableEvidence: boolean;
  readonly evidencePreservedAt?: string;
  readonly moderationEscalationLineage?: Readonly<Record<string, unknown>>;
  readonly lifecycleState: string;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ConsultationClinicalAttachmentGovernanceInput {
  readonly moderationStatus?: string;
  readonly escalationState?: string;
  readonly malwareReviewStatus?: string;
  readonly visibilityStatus?: string;
  readonly quarantineState?: string;
  readonly quarantineReason?: string;
  readonly suspensionReason?: string;
  readonly suspendedAt?: string;
  readonly orphanCleanupAfter?: string;
  readonly retentionExpiresAt?: string;
  readonly legalHold?: boolean;
  readonly legalHoldReason?: string;
  readonly legalHoldUntil?: string;
  readonly checksumVerifiedAt?: string;
  readonly encryptionMetadata?: Readonly<Record<string, unknown>>;
  readonly accessScope?: string;
  readonly continuityLinkage?: Readonly<Record<string, unknown>>;
  readonly replayLineage?: Readonly<Record<string, unknown>>;
  readonly signedUrlIssuedAt?: string;
  readonly signedUrlExpiresAt?: string;
  readonly signedUrlPolicy?: Readonly<Record<string, unknown>>;
  readonly softDeletedAt?: string;
  readonly deletedById?: string;
  readonly deletionReason?: string;
  readonly immutableEvidence?: boolean;
  readonly evidencePreservedAt?: string;
  readonly moderationEscalationLineage?: Readonly<Record<string, unknown>>;
  readonly lifecycleState?: string;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly accessReason?: string;
  readonly idempotencyKey?: string;
}

export interface ConsultationClinicalAccessLineageInput {
  readonly actorId: string;
  readonly actorRole?: string;
  readonly action: string;
  readonly source: string;
  readonly outcome?: string;
  readonly consultationId?: string;
  readonly patientId?: string;
  readonly professionalId?: string;
  readonly attachmentId?: string;
  readonly accessReason?: string;
  readonly emergencyOverride?: boolean;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
}

export interface ConsultationClinicalAccessLineageEvent
  extends ConsultationClinicalAccessLineageInput {
  readonly id: string;
  readonly outcome: string;
  readonly emergencyOverride: boolean;
  readonly reviewRequired: boolean;
  readonly createdAt: string;
}

export interface ConsultationClinicalEmergencyAccessGrantInput {
  readonly actorId: string;
  readonly actorRole?: string;
  readonly patientId?: string;
  readonly consultationId?: string;
  readonly professionalId?: string;
  readonly reason?: string;
  readonly grantedById?: string;
  readonly grantedByRole?: string;
  readonly expiresAt?: string;
  readonly idempotencyKey?: string;
}

export interface ConsultationClinicalEmergencyAccessGrant {
  readonly id: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly patientId?: string;
  readonly consultationId?: string;
  readonly professionalId?: string;
  readonly reason: string;
  readonly grantedById?: string;
  readonly grantedByRole?: string;
  readonly startsAt: string;
  readonly expiresAt: string;
  readonly status: string;
  readonly reviewRequired: boolean;
  readonly reviewedAt?: string;
  readonly reviewNotes?: string;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ConsultationClinicalDataGovernanceRequestInput {
  readonly requestType: "export" | "delete";
  readonly patientId: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly reason?: string;
  readonly legalRetentionOverride?: boolean;
  readonly softDeleteEligible?: boolean;
  readonly retentionPolicy?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
}

export interface ConsultationClinicalDataGovernanceRequest {
  readonly id: string;
  readonly requestType: "export" | "delete";
  readonly patientId: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly reason: string;
  readonly status: string;
  readonly legalRetentionOverride: boolean;
  readonly softDeleteEligible: boolean;
  readonly retentionPolicy?: Readonly<Record<string, unknown>>;
  readonly reviewRequired: boolean;
  readonly reviewedById?: string;
  readonly reviewedAt?: string;
  readonly reviewNotes?: string;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ConsultationClinicalAttachmentAccessGrantInput {
  readonly actorId: string;
  readonly actorRole?: string;
  readonly source?: string;
  readonly accessReason?: string;
  readonly emergencyOverride?: boolean;
  readonly expiresAt?: string;
  readonly expiresInSeconds?: number;
  readonly idempotencyKey?: string;
}

export interface ConsultationClinicalAttachmentAccessGrant {
  readonly id: string;
  readonly attachmentId: string;
  readonly consultationId: string;
  readonly patientId: string;
  readonly professionalId?: string;
  readonly actorId: string;
  readonly actorRole?: string;
  readonly source?: string;
  readonly accessReason: string;
  readonly emergencyOverride: boolean;
  readonly objectKey: string;
  readonly sha256?: string;
  readonly signedUrlExpiresAt: string;
  readonly status: string;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
}

export interface ConsultationClinicalTimelineEvent {
  readonly id: string;
  readonly consultationId: string;
  readonly patientId: string;
  readonly professionalId?: string;
  readonly eventType: string;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly entityType?: string;
  readonly entityId?: string;
  readonly payload?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
  readonly createdAt: string;
}

export interface ConsultationCrisisDetectedSignal {
  readonly type: string;
  readonly source: string;
  readonly matched?: string;
}

export interface ConsultationCrisisHandoffInput {
  readonly id?: string;
  readonly consultationId?: string;
  readonly patientId?: string;
  readonly professionalId?: string;
  readonly sourceType?: string;
  readonly sourceId?: string;
  readonly status?: CrisisHandoffStatus;
  readonly severity?: string;
  readonly detectedSignals?: ReadonlyArray<ConsultationCrisisDetectedSignal>;
  readonly handoffMetadata?: Readonly<Record<string, unknown>>;
  readonly assignedToId?: string;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly resolutionNotes?: string;
  readonly idempotencyKey?: string;
}

export interface ConsultationCrisisHandoffStatusInput {
  readonly status: CrisisHandoffStatus;
  readonly assignedToId?: string;
  readonly actorId?: string;
  readonly actorRole?: string;
  readonly resolutionNotes?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly idempotencyKey?: string;
}

export interface ConsultationCrisisHandoffRecord {
  readonly id: string;
  readonly consultationId?: string;
  readonly patientId: string;
  readonly professionalId?: string;
  readonly sourceType: string;
  readonly sourceId?: string;
  readonly status: CrisisHandoffStatus;
  readonly severity: string;
  readonly detectedSignals: ReadonlyArray<ConsultationCrisisDetectedSignal>;
  readonly handoffMetadata?: Readonly<Record<string, unknown>>;
  readonly assignedToId?: string;
  readonly assignedAt?: string;
  readonly acknowledgedAt?: string;
  readonly escalatedAt?: string;
  readonly resolvedAt?: string;
  readonly dismissedAt?: string;
  readonly createdById?: string;
  readonly createdByRole?: string;
  readonly resolutionNotes?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ConsultationContinuitySnapshot {
  readonly consultations: ReadonlyArray<ConsultationBooking>;
  readonly slotHolds: ReadonlyArray<ConsultationSlotHold>;
  readonly prescriptions: ReadonlyArray<ConsultationPrescription>;
  readonly labTestOrders: ReadonlyArray<ConsultationLabTestOrder>;
  readonly clinicalIntakes: ReadonlyArray<ConsultationClinicalIntakeRecord>;
  readonly clinicalNotes: ReadonlyArray<ConsultationClinicalNoteRecord>;
  readonly clinicalAttachments: ReadonlyArray<ConsultationClinicalAttachmentRecord>;
  readonly clinicalAccessEvents: ReadonlyArray<ConsultationClinicalAccessLineageEvent>;
  readonly emergencyAccessGrants: ReadonlyArray<ConsultationClinicalEmergencyAccessGrant>;
  readonly dataGovernanceRequests: ReadonlyArray<ConsultationClinicalDataGovernanceRequest>;
  readonly attachmentAccessGrants: ReadonlyArray<ConsultationClinicalAttachmentAccessGrant>;
  readonly crisisHandoffs?: ReadonlyArray<ConsultationCrisisHandoffRecord>;
  readonly timelineEvents: ReadonlyArray<ConsultationClinicalTimelineEvent>;
}

export interface ConsultationClinicalPersistenceBundle {
  readonly prescriptions?: ReadonlyArray<ConsultationPrescription>;
  readonly labTestOrders?: ReadonlyArray<ConsultationLabTestOrder>;
  readonly clinicalIntakes?: ReadonlyArray<ConsultationClinicalIntakeRecord>;
  readonly clinicalNotes?: ReadonlyArray<ConsultationClinicalNoteRecord>;
  readonly clinicalAttachments?: ReadonlyArray<ConsultationClinicalAttachmentRecord>;
  readonly crisisHandoffs?: ReadonlyArray<ConsultationCrisisHandoffRecord>;
  readonly timelineEvents?: ReadonlyArray<ConsultationClinicalTimelineEvent>;
  readonly auditEvents?: ReadonlyArray<AuditEvent>;
}

export interface ConsultationDurableHydrationReport {
  readonly hydrated: boolean;
  readonly consultationCount: number;
  readonly slotHoldCount: number;
  readonly prescriptionCount: number;
  readonly labTestOrderCount: number;
  readonly clinicalIntakeCount: number;
  readonly clinicalNoteCount: number;
  readonly clinicalAttachmentCount: number;
  readonly timelineEventCount: number;
  readonly warningCount: number;
  readonly warnings: ReadonlyArray<string>;
}

export interface ConsultationClinicalContinuitySummary {
  readonly patientId: string;
  readonly professionalId?: string;
  readonly consultations: ReadonlyArray<ConsultationBooking>;
  readonly prescriptions: ReadonlyArray<ConsultationPrescription>;
  readonly labTestOrders: ReadonlyArray<ConsultationLabTestOrder>;
  readonly clinicalIntakes: ReadonlyArray<ConsultationClinicalIntakeRecord>;
  readonly clinicalNotes: ReadonlyArray<ConsultationClinicalNoteRecord>;
  readonly clinicalAttachments: ReadonlyArray<ConsultationClinicalAttachmentRecord>;
  readonly crisisHandoffs: ReadonlyArray<ConsultationCrisisHandoffRecord>;
  readonly timeline: ReadonlyArray<ConsultationClinicalTimelineEvent>;
}

export type ProfessionalReviewTriageSource = "report_interpretation";

export interface ProfessionalReviewTriageInput {
  readonly symptom?: string;
  readonly source?: string;
  readonly reportId?: string;
}

export interface ProfessionalReviewTriageEscalation {
  readonly mode: "professional_review";
  readonly source: ProfessionalReviewTriageSource;
  readonly reportId: string;
  readonly nonDiagnosticCopy: string;
}

export interface ProfessionalReviewTriageResult {
  readonly symptom: string;
  readonly suggestedSpecialist: string;
  readonly escalation?: ProfessionalReviewTriageEscalation;
}

const DEFAULT_DURATION_MINUTES = 30;
const PRESCRIPTION_PHARMACY_VALIDATION_GATE =
  "Prescription pharmacy fulfillment requires approved pharmacy legitimacy validation or reviewer override lineage";
const PROFESSIONAL_REVIEW_NON_DIAGNOSTIC_COPY =
  "This specialist suggestion supports professional review only. It does not diagnose, prescribe, or decide urgency.";

@Injectable()
export class ConsultationService implements OnModuleInit {
  private readonly consultations = new Map<string, ConsultationBooking>();
  private readonly slotHolds = new Map<string, ConsultationSlotHold>();
  private readonly prescriptions = new Map<string, ConsultationPrescription>();
  private readonly labTestOrders = new Map<string, ConsultationLabTestOrder>();
  private readonly clinicalIntakes = new Map<string, ConsultationClinicalIntakeRecord>();
  private readonly clinicalNotes = new Map<string, ConsultationClinicalNoteRecord>();
  private readonly clinicalAttachments = new Map<string, ConsultationClinicalAttachmentRecord>();
  private readonly clinicalAccessEvents = new Map<string, ConsultationClinicalAccessLineageEvent>();
  private readonly emergencyAccessGrants = new Map<string, ConsultationClinicalEmergencyAccessGrant>();
  private readonly dataGovernanceRequests = new Map<string, ConsultationClinicalDataGovernanceRequest>();
  private readonly attachmentAccessGrants = new Map<string, ConsultationClinicalAttachmentAccessGrant>();
  private readonly crisisHandoffs = new Map<string, ConsultationCrisisHandoffRecord>();
  private readonly timelineEvents = new Map<string, ConsultationClinicalTimelineEvent>();
  private readonly pendingPersistence = new Set<Promise<unknown>>();
  private readonly persistenceWarnings: string[] = [];
  private activeClinicalPersistenceBundle?: {
    prescriptions: ConsultationPrescription[];
    labTestOrders: ConsultationLabTestOrder[];
    clinicalIntakes: ConsultationClinicalIntakeRecord[];
    clinicalNotes: ConsultationClinicalNoteRecord[];
    clinicalAttachments: ConsultationClinicalAttachmentRecord[];
    crisisHandoffs: ConsultationCrisisHandoffRecord[];
    timelineEvents: ConsultationClinicalTimelineEvent[];
    auditEvents: AuditEvent[];
  };

  constructor(
    @Optional()
    private readonly professionals?: ProfessionalService,
    @Optional()
    private readonly marketplacePersistence?: HealthcareMarketplacePersistenceService,
    @Optional()
    private readonly audit?: AuditService,
    @Optional()
    private readonly realtime?: RealtimeEventService,
    @Optional()
    private readonly labDirectory?: LabDirectoryService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.hydrateDurableState().catch(() => undefined);
  }

  async hydrateDurableState(): Promise<ConsultationDurableHydrationReport> {
    const snapshot =
      await this.marketplacePersistence?.loadConsultationContinuityState?.();

    if (!snapshot) {
      return Object.freeze({
        hydrated: false,
        consultationCount: this.consultations.size,
        slotHoldCount: this.slotHolds.size,
        prescriptionCount: this.prescriptions.size,
        labTestOrderCount: this.labTestOrders.size,
        clinicalIntakeCount: this.clinicalIntakes.size,
        clinicalNoteCount: this.clinicalNotes.size,
        clinicalAttachmentCount: this.clinicalAttachments.size,
        crisisHandoffCount: this.crisisHandoffs.size,
        timelineEventCount: this.timelineEvents.size,
        warningCount: this.persistenceWarnings.length,
        warnings: Object.freeze([...this.persistenceWarnings]),
      });
    }

    for (const hold of snapshot.slotHolds) {
      this.slotHolds.set(hold.id, this.cloneHold(hold));
    }
    for (const booking of snapshot.consultations) {
      this.consultations.set(booking.id, this.cloneBooking(booking));
    }
    for (const prescription of snapshot.prescriptions) {
      this.prescriptions.set(prescription.id, this.clonePrescription(prescription));
    }
    for (const order of snapshot.labTestOrders) {
      this.labTestOrders.set(order.id, this.cloneLabTestOrder(order));
    }
    for (const intake of snapshot.clinicalIntakes) {
      this.clinicalIntakes.set(intake.id, this.cloneClinicalIntake(intake));
    }
    for (const note of snapshot.clinicalNotes || []) {
      this.clinicalNotes.set(note.id, this.cloneClinicalNote(note));
    }
    for (const attachment of snapshot.clinicalAttachments || []) {
      this.clinicalAttachments.set(
        attachment.id,
        this.cloneClinicalAttachment(attachment),
      );
    }
    for (const event of snapshot.clinicalAccessEvents || []) {
      this.clinicalAccessEvents.set(
        event.id,
        this.cloneClinicalAccessEvent(event),
      );
    }
    for (const grant of snapshot.emergencyAccessGrants || []) {
      this.emergencyAccessGrants.set(
        grant.id,
        this.cloneEmergencyAccessGrant(grant),
      );
    }
    for (const request of snapshot.dataGovernanceRequests || []) {
      this.dataGovernanceRequests.set(
        request.id,
        this.cloneDataGovernanceRequest(request),
      );
    }
    for (const grant of snapshot.attachmentAccessGrants || []) {
      this.attachmentAccessGrants.set(
        grant.id,
        this.cloneAttachmentAccessGrant(grant),
      );
    }
    for (const handoff of snapshot.crisisHandoffs || []) {
      this.crisisHandoffs.set(handoff.id, this.cloneCrisisHandoff(handoff));
    }
    for (const event of snapshot.timelineEvents) {
      this.timelineEvents.set(event.id, this.cloneTimelineEvent(event));
    }

    return Object.freeze({
      hydrated: true,
      consultationCount: this.consultations.size,
      slotHoldCount: this.slotHolds.size,
      prescriptionCount: this.prescriptions.size,
      labTestOrderCount: this.labTestOrders.size,
      clinicalIntakeCount: this.clinicalIntakes.size,
      clinicalNoteCount: this.clinicalNotes.size,
      clinicalAttachmentCount: this.clinicalAttachments.size,
      crisisHandoffCount: this.crisisHandoffs.size,
      timelineEventCount: this.timelineEvents.size,
      warningCount: this.persistenceWarnings.length,
      warnings: Object.freeze([...this.persistenceWarnings]),
    });
  }

  async flushClinicalPersistence(): Promise<{
    readonly pendingBeforeFlush: number;
    readonly warningCount: number;
    readonly warnings: ReadonlyArray<string>;
  }> {
    const pending = Array.from(this.pendingPersistence);
    await Promise.allSettled(pending);
    return Object.freeze({
      pendingBeforeFlush: pending.length,
      warningCount: this.persistenceWarnings.length,
      warnings: Object.freeze([...this.persistenceWarnings]),
    });
  }

  async recordClinicalIntakeDurable(
    consultationId: string,
    input: ConsultationClinicalIntakeInput = {},
  ): Promise<ConsultationClinicalIntakeRecord> {
    return this.persistBundledClinicalAction(
      () => this.recordClinicalIntake(consultationId, input),
      "Clinical intake persistence failed",
    );
  }

  async recordClinicalNoteDurable(
    consultationId: string,
    input: ConsultationClinicalNoteInput = {},
  ): Promise<ConsultationClinicalNoteRecord> {
    return this.persistBundledClinicalAction(
      () => this.recordClinicalNote(consultationId, input),
      "Clinical note persistence failed",
    );
  }

  async attachClinicalAttachmentDurable(
    consultationId: string,
    input: ConsultationClinicalAttachmentInput = {},
  ): Promise<ConsultationClinicalAttachmentRecord> {
    return this.persistBundledClinicalAction(
      () => this.attachClinicalAttachment(consultationId, input),
      "Clinical attachment persistence failed",
    );
  }

  async issuePrescriptionDurable(
    consultationId: string,
    input: PrescriptionInput = {},
  ): Promise<ConsultationPrescription> {
    const pharmacyAssignment =
      await this.validatedPrescriptionPharmacyAssignment(input);
    return this.persistBundledClinicalAction(
      () =>
        this.issuePrescription(consultationId, {
          ...input,
          pharmacyId: pharmacyAssignment?.pharmacyId || input.pharmacyId,
          pharmacyFulfillment:
            pharmacyAssignment?.pharmacyFulfillment || input.pharmacyFulfillment,
          pharmacyValidationLineage:
            pharmacyAssignment?.pharmacyValidationLineage,
        } as PrescriptionInput),
      "Prescription persistence failed",
    );
  }

  async cancelPrescriptionDurable(
    prescriptionId: string,
    reason?: string,
  ): Promise<ConsultationPrescription> {
    return this.persistBundledClinicalAction(
      () => this.cancelPrescription(prescriptionId, reason),
      "Prescription cancellation persistence failed",
    );
  }

  async requestPrescriptionReviewDurable(
    prescriptionId: string,
    input: PrescriptionLifecycleInput = {},
  ): Promise<ConsultationPrescription> {
    return this.persistBundledClinicalAction(
      () =>
        this.transitionPrescriptionLifecycle(
          prescriptionId,
          "review_requested",
          ["draft", "revision_requested"],
          input,
          "prescription_review_requested",
        ),
      "Prescription review request persistence failed",
    );
  }

  async beginPrescriptionClinicianReviewDurable(
    prescriptionId: string,
    input: PrescriptionLifecycleInput = {},
  ): Promise<ConsultationPrescription> {
    return this.persistBundledClinicalAction(
      () =>
        this.transitionPrescriptionLifecycle(
          prescriptionId,
          "clinician_review",
          ["draft", "review_requested", "revision_requested"],
          input,
          "prescription_clinician_review_started",
        ),
      "Prescription clinician review persistence failed",
    );
  }

  async approvePrescriptionDurable(
    prescriptionId: string,
    input: PrescriptionLifecycleInput = {},
  ): Promise<ConsultationPrescription> {
    return this.persistBundledClinicalAction(
      () =>
        this.transitionPrescriptionLifecycle(
          prescriptionId,
          "approved",
          ["review_requested", "clinician_review", "revision_requested"],
          input,
          "prescription_approved",
        ),
      "Prescription approval persistence failed",
    );
  }

  async rejectPrescriptionDurable(
    prescriptionId: string,
    input: PrescriptionLifecycleInput = {},
  ): Promise<ConsultationPrescription> {
    return this.persistBundledClinicalAction(
      () =>
        this.transitionPrescriptionLifecycle(
          prescriptionId,
          "rejected",
          ["review_requested", "clinician_review", "revision_requested"],
          input,
          "prescription_rejected",
        ),
      "Prescription rejection persistence failed",
    );
  }

  async requestPrescriptionRevisionDurable(
    prescriptionId: string,
    input: PrescriptionLifecycleInput = {},
  ): Promise<ConsultationPrescription> {
    return this.persistBundledClinicalAction(
      () =>
        this.transitionPrescriptionLifecycle(
          prescriptionId,
          "revision_requested",
          ["review_requested", "clinician_review"],
          input,
          "prescription_revision_requested",
        ),
      "Prescription revision request persistence failed",
    );
  }

  async issueApprovedPrescriptionDurable(
    prescriptionId: string,
    input: PrescriptionLifecycleInput = {},
  ): Promise<ConsultationPrescription> {
    return this.persistBundledClinicalAction(
      () =>
        this.transitionPrescriptionLifecycle(
          prescriptionId,
          "issued",
          ["approved"],
          input,
          "prescription_issued_after_approval",
        ),
      "Prescription issue persistence failed",
    );
  }

  async sendPrescriptionToPharmacyDurable(
    prescriptionId: string,
    input: PrescriptionLifecycleInput = {},
  ): Promise<ConsultationPrescription> {
    const existing = this.requirePrescription(prescriptionId);
    const pharmacyAssignment =
      await this.validatedPrescriptionPharmacyAssignment({
        pharmacyId: input.pharmacyId || existing.pharmacyId,
        pharmacyFulfillment:
          input.pharmacyFulfillment || existing.pharmacyFulfillment,
        actorId: input.actorId,
        actorRole: input.actorRole,
        reviewerId: input.reviewerId,
        reviewerRole: input.reviewerRole,
        reviewReason: input.reason,
        accessReason: input.accessReason,
      });
    return this.persistBundledClinicalAction(
      () =>
        this.transitionPrescriptionLifecycle(
          prescriptionId,
          "sent_to_pharmacy",
          ["approved", "issued"],
          {
            ...input,
            pharmacyId: pharmacyAssignment?.pharmacyId,
            pharmacyFulfillment: pharmacyAssignment?.pharmacyFulfillment,
          },
          "prescription_sent_to_pharmacy",
          pharmacyAssignment,
        ),
      "Prescription pharmacy send persistence failed",
    );
  }

  async markPrescriptionDispensedDurable(
    prescriptionId: string,
    input: PrescriptionLifecycleInput = {},
  ): Promise<ConsultationPrescription> {
    return this.persistBundledClinicalAction(
      () =>
        this.transitionPrescriptionLifecycle(
          prescriptionId,
          "dispensed",
          ["sent_to_pharmacy", "issued"],
          input,
          "prescription_dispensed",
        ),
      "Prescription dispense persistence failed",
    );
  }

  async orderLabTestsDurable(
    consultationId: string,
    input: LabTestOrderInput = {},
  ): Promise<ConsultationLabTestOrder> {
    return this.persistBundledClinicalAction(
      () => this.orderLabTests(consultationId, input),
      "Lab test order persistence failed",
    );
  }

  async updateLabTestOrderStatusDurable(
    orderId: string,
    status: LabTestOrderStatus | LabTestOrderLifecycleUpdateInput,
    reason?: string,
  ): Promise<ConsultationLabTestOrder> {
    return this.persistBundledClinicalAction(
      () => this.updateLabTestOrderStatus(orderId, status, reason),
      "Lab test order status persistence failed",
    );
  }

  async updateClinicalAttachmentGovernanceDurable(
    attachmentId: string,
    input: ConsultationClinicalAttachmentGovernanceInput = {},
  ): Promise<ConsultationClinicalAttachmentRecord> {
    return this.persistBundledClinicalAction(
      () => this.updateClinicalAttachmentGovernance(attachmentId, input),
      "Clinical attachment governance persistence failed",
    );
  }

  async createCrisisHandoffDurable(
    input: ConsultationCrisisHandoffInput,
  ): Promise<ConsultationCrisisHandoffRecord> {
    return this.persistBundledClinicalAction(
      () => this.createCrisisHandoff(input),
      "Crisis handoff persistence failed",
    );
  }

  async updateCrisisHandoffStatusDurable(
    handoffId: string,
    input: ConsultationCrisisHandoffStatusInput,
  ): Promise<ConsultationCrisisHandoffRecord> {
    return this.persistBundledClinicalAction(
      () => this.updateCrisisHandoffStatus(handoffId, input),
      "Crisis handoff status persistence failed",
    );
  }

  async recordClinicalAccessLineageDurable(
    input: ConsultationClinicalAccessLineageInput,
  ): Promise<ConsultationClinicalAccessLineageEvent> {
    const warningCount = this.persistenceWarnings.length;
    const event = this.recordClinicalAccessLineage(input);
    await this.assertNoNewClinicalPersistenceWarnings(
      warningCount,
      "Clinical access lineage persistence failed",
    );
    return event;
  }

  async grantEmergencyClinicalAccessDurable(
    input: ConsultationClinicalEmergencyAccessGrantInput,
  ): Promise<ConsultationClinicalEmergencyAccessGrant> {
    const warningCount = this.persistenceWarnings.length;
    const grant = this.grantEmergencyClinicalAccess(input);
    await this.assertNoNewClinicalPersistenceWarnings(
      warningCount,
      "Clinical emergency access persistence failed",
    );
    return grant;
  }

  async requestClinicalDataGovernanceDurable(
    input: ConsultationClinicalDataGovernanceRequestInput,
  ): Promise<ConsultationClinicalDataGovernanceRequest> {
    const warningCount = this.persistenceWarnings.length;
    const request = this.requestClinicalDataGovernance(input);
    await this.assertNoNewClinicalPersistenceWarnings(
      warningCount,
      "Clinical data governance request persistence failed",
    );
    return request;
  }

  async issueClinicalAttachmentAccessGrantDurable(
    attachmentId: string,
    input: ConsultationClinicalAttachmentAccessGrantInput,
  ): Promise<ConsultationClinicalAttachmentAccessGrant> {
    const warningCount = this.persistenceWarnings.length;
    const grant = this.issueClinicalAttachmentAccessGrant(attachmentId, input);
    await this.assertNoNewClinicalPersistenceWarnings(
      warningCount,
      "Clinical attachment access grant persistence failed",
    );
    return grant;
  }

  bookConsultation(input: ConsultationBookingInput = {}): ConsultationBooking {
    const now = new Date().toISOString();
    const hold = input.holdId
      ? this.requireActiveHold(input.holdId)
      : undefined;
    const professionalId =
      hold?.professionalId || input.professionalId || "professional:demo";
    const scheduledFor = hold?.startsAt || input.scheduledFor || input.startsAt || now;
    const durationMinutes =
      hold?.durationMinutes || this.normalizeDuration(input.durationMinutes);
    const mode = hold?.mode || input.mode || "video";
    const deliveryType =
      hold?.deliveryType ||
      input.deliveryType ||
      this.defaultDeliveryTypeForMode(mode);
    const urgency = hold?.urgency || input.urgency || "routine";
    const availability = this.checkAvailability({
      professionalId,
      scheduledFor,
      durationMinutes,
      mode,
      deliveryType,
      urgency,
      excludeHoldId: hold?.id,
    });

    if (!availability.available) {
      throw new Error(
        `Consultation slot is unavailable: ${availability.reason}`,
      );
    }

    if (hold && input.patientId && input.patientId !== hold.patientId) {
      throw new Error("Consultation hold belongs to a different patient");
    }

    const bookingId = this.createId("consultation");
    const booking = Object.freeze({
      id: bookingId,
      patientId: hold?.patientId || input.patientId || "patient:demo",
      professionalId,
      scheduledFor: availability.startsAt,
      endsAt: availability.endsAt,
      durationMinutes,
      mode,
      deliveryType,
      urgency,
      serviceOfferingId: hold?.serviceOfferingId || input.serviceOfferingId,
      holdId: hold?.id || input.holdId,
      homeVisitAddress: hold?.homeVisitAddress
        ? Object.freeze({ ...hold.homeVisitAddress })
        : input.homeVisitAddress
          ? Object.freeze({ ...input.homeVisitAddress })
          : undefined,
      reason: input.reason,
      amount: input.amount === undefined ? 0 : input.amount,
      currency: input.currency || "NGN",
      protectedCheckout: this.cloneProtectedCheckoutMetadata(
        hold?.protectedCheckout || this.inputProtectedCheckoutMetadata(input),
        "consultation",
        bookingId,
      ),
      status: "booked" as const,
      paymentStatus: "pending" as const,
      availabilityWindowId: availability.windowId,
      roomType: "consultation_room" as const,
      createdAt: now,
      updatedAt: now,
    });

    this.consultations.set(booking.id, booking);
    if (hold) {
      const bookedHold = this.cloneHold({
        ...hold,
        status: "booked",
        updatedAt: now,
      });
      this.slotHolds.set(hold.id, bookedHold);
      this.persistSlotHold(bookedHold);
    }
    this.persistBooking(booking);
    this.recordClinicalTimelineEvent({
      consultationId: booking.id,
      patientId: booking.patientId,
      professionalId: booking.professionalId,
      eventType: "consultation_booked",
      actorId: booking.patientId,
      actorRole: "patient",
      entityType: "consultation",
      entityId: booking.id,
      idempotencyKey: `consultation_booked:${booking.id}`,
      payload: {
        status: booking.status,
        scheduledFor: booking.scheduledFor,
        urgency: booking.urgency,
        mode: booking.mode,
        deliveryType: booking.deliveryType,
      },
    });

    return this.cloneBooking(booking);
  }

  createSlotHold(input: ConsultationSlotHoldInput = {}): ConsultationSlotHold {
    const now = new Date();
    const professionalId = input.professionalId || "professional:demo";
    const scheduledFor = input.scheduledFor || input.startsAt || now.toISOString();
    const durationMinutes = this.normalizeDuration(input.durationMinutes);
    const mode = input.mode || "video";
    const deliveryType =
      input.deliveryType || this.defaultDeliveryTypeForMode(mode);
    const urgency = input.urgency || "routine";
    const patientId = input.patientId || "patient:demo";
    const existing = input.idempotencyKey
      ? Array.from(this.slotHolds.values()).find(
          (hold) =>
            hold.idempotencyKey === input.idempotencyKey &&
            hold.status === "held" &&
            hold.patientId === patientId &&
            hold.professionalId === professionalId &&
            hold.durationMinutes === durationMinutes &&
            hold.mode === mode &&
            hold.deliveryType === deliveryType &&
            hold.urgency === urgency &&
            this.sameInstant(hold.startsAt, scheduledFor),
        )
      : undefined;

    if (existing && new Date(existing.expiresAt).getTime() > now.getTime()) {
      return this.cloneHold(existing);
    }

    const availability = this.checkAvailability({
      professionalId,
      scheduledFor,
      durationMinutes,
      mode,
      deliveryType,
      urgency,
    });

    if (!availability.available) {
      throw new Error(
        `Consultation slot is unavailable: ${availability.reason}`,
      );
    }

    const expiresAt = this.addMinutes(
      now,
      this.normalizeHoldExpiry(input.expiresInMinutes),
    ).toISOString();
    const holdId = this.createId("slot_hold");
    const hold = Object.freeze({
      id: holdId,
      patientId,
      professionalId,
      serviceOfferingId: input.serviceOfferingId,
      startsAt: availability.startsAt,
      endsAt: availability.endsAt,
      durationMinutes,
      mode,
      deliveryType,
      urgency,
      status: "held" as const,
      homeVisitAddress: input.homeVisitAddress
        ? Object.freeze({ ...input.homeVisitAddress })
        : undefined,
      protectedCheckout: this.cloneProtectedCheckoutMetadata(
        this.inputProtectedCheckoutMetadata(input),
        "healthcare_booking",
        holdId,
      ),
      idempotencyKey: input.idempotencyKey,
      expiresAt,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });

    this.slotHolds.set(hold.id, hold);
    this.persistSlotHold(hold);

    return this.cloneHold(hold);
  }

  getSlotHold(holdId: string): ConsultationSlotHold {
    return this.cloneHold(this.requireHold(holdId));
  }

  releaseSlotHold(holdId: string, reason?: string): ConsultationSlotHold {
    const hold = this.requireHold(holdId);
    if (hold.status !== "held") {
      return this.cloneHold(hold);
    }

    const released = this.cloneHold({
      ...hold,
      status: "released",
      updatedAt: new Date().toISOString(),
      homeVisitAddress: hold.homeVisitAddress,
    });
    void reason;
    this.slotHolds.set(holdId, released);
    this.persistSlotHold(released);
    return released;
  }

  listSlotHolds(patientId?: string): ReadonlyArray<ConsultationSlotHold> {
    this.expireStaleHolds();
    return Object.freeze(
      Array.from(this.slotHolds.values())
        .filter((hold) => !patientId || hold.patientId === patientId)
        .map((hold) => this.cloneHold(hold)),
    );
  }

  confirmConsultation(consultationId: string): ConsultationBooking {
    return this.transition(consultationId, "confirmed", ["booked"]);
  }

  markConsultationPaid(consultationId: string): ConsultationBooking {
    const booking = this.requireBooking(consultationId);

    const updated = this.saveBooking({
      ...booking,
      paymentStatus: "paid",
      updatedAt: new Date().toISOString(),
    });
    this.recordClinicalTimelineEvent({
      consultationId: updated.id,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      eventType: "consultation_payment_marked_paid",
      actorId: updated.patientId,
      actorRole: "patient",
      entityType: "consultation",
      entityId: updated.id,
      idempotencyKey: `consultation_payment_marked_paid:${updated.id}`,
      payload: { paymentStatus: updated.paymentStatus },
    });
    return updated;
  }

  markConsultationRefunded(consultationId: string): ConsultationBooking {
    const booking = this.requireBooking(consultationId);

    const updated = this.saveBooking({
      ...booking,
      paymentStatus: "refunded",
      updatedAt: new Date().toISOString(),
    });
    this.recordClinicalTimelineEvent({
      consultationId: updated.id,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      eventType: "consultation_payment_marked_refunded",
      actorId: updated.patientId,
      actorRole: "patient",
      entityType: "consultation",
      entityId: updated.id,
      idempotencyKey: `consultation_payment_marked_refunded:${updated.id}`,
      payload: { paymentStatus: updated.paymentStatus },
    });
    return updated;
  }

  attachProtectedCheckoutMetadata(
    consultationId: string,
    metadata: ConsultationProtectedCheckoutMetadata | null,
  ): ConsultationBooking {
    const booking = this.requireBooking(consultationId);

    const updated = this.saveBooking({
      ...booking,
      protectedCheckout: this.cloneProtectedCheckoutMetadata(
        metadata,
        "consultation",
        booking.id,
      ),
      updatedAt: new Date().toISOString(),
    });
    this.recordClinicalTimelineEvent({
      consultationId: updated.id,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      eventType: "consultation_protected_checkout_attached",
      actorId: updated.patientId,
      actorRole: "patient",
      entityType: "consultation",
      entityId: updated.id,
      idempotencyKey: `consultation_protected_checkout_attached:${updated.id}:${updated.protectedCheckout?.protectedTransactionId || updated.protectedCheckout?.paymentReference || "none"}`,
      payload: {
        protectedTransactionId: updated.protectedCheckout?.protectedTransactionId,
        paymentReference: updated.protectedCheckout?.paymentReference,
        status: updated.protectedCheckout?.status,
      },
    });
    return updated;
  }

  startConsultation(consultationId?: string) {
    if (!consultationId) {
      return Object.freeze({
        roomType: "consultation_room",
        mode: "video",
        status: "live",
      });
    }

    return this.transition(consultationId, "live", ["booked", "confirmed"]);
  }

  completeConsultation(consultationId: string): ConsultationBooking {
    return this.transition(consultationId, "completed", ["live"]);
  }

  cancelConsultation(
    consultationId: string,
    reason?: string,
  ): ConsultationBooking {
    const booking = this.requireBooking(consultationId);

    if (booking.status === "completed" || booking.status === "cancelled") {
      throw new Error("Only active consultation bookings can be cancelled");
    }

    const updated = this.saveBooking({
      ...booking,
      status: "cancelled",
      cancelledReason: reason,
      updatedAt: new Date().toISOString(),
    });
    this.recordClinicalTimelineEvent({
      consultationId: updated.id,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      eventType: "consultation_cancelled",
      actorId: updated.patientId,
      actorRole: "patient",
      entityType: "consultation",
      entityId: updated.id,
      idempotencyKey: `consultation_cancelled:${updated.id}`,
      payload: { reason },
    });
    return updated;
  }

  rescheduleConsultation(
    consultationId: string,
    scheduledFor: string,
  ): ConsultationBooking {
    const booking = this.requireBooking(consultationId);

    if (booking.status === "completed" || booking.status === "cancelled") {
      throw new Error("Only active consultation bookings can be rescheduled");
    }

    const availability = this.checkAvailability({
      professionalId: booking.professionalId,
      scheduledFor,
      durationMinutes: booking.durationMinutes,
      mode: booking.mode,
      excludeConsultationId: consultationId,
    });

    if (!availability.available) {
      throw new Error(
        `Consultation slot is unavailable: ${availability.reason}`,
      );
    }

    const updated = this.saveBooking({
      ...booking,
      scheduledFor: availability.startsAt,
      endsAt: availability.endsAt,
      availabilityWindowId: availability.windowId,
      status: "booked",
      updatedAt: new Date().toISOString(),
    });
    this.recordClinicalTimelineEvent({
      consultationId: updated.id,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      eventType: "consultation_rescheduled",
      actorId: updated.patientId,
      actorRole: "patient",
      entityType: "consultation",
      entityId: updated.id,
      payload: {
        previousScheduledFor: booking.scheduledFor,
        scheduledFor: updated.scheduledFor,
        endsAt: updated.endsAt,
      },
    });
    return updated;
  }

  listAvailability(
    query: ConsultationAvailabilityQuery = {},
  ): ConsultationAvailabilityResponse {
    this.expireStaleHolds();
    const professionalId = query.professionalId || "professional:demo";
    const durationMinutes = this.normalizeDuration(query.durationMinutes);
    const slots = this.professionals
      ? this.professionals.listAvailabilitySlots(professionalId, {
          from: query.from,
          to: query.to,
          durationMinutes,
          mode: query.mode,
          deliveryType: query.deliveryType,
          urgency: query.urgency,
          sameDay: query.sameDay,
          emergency: query.emergency,
          homeVisit: query.homeVisit,
          remoteConsultation: query.remoteConsultation,
        })
      : Object.freeze([]);

    const consultationSlots = slots.map((slot) => {
      const conflict = this.findConflictingBooking(
        professionalId,
        slot.startsAt,
        durationMinutes,
        undefined,
      );
      const conflictingHold = this.findConflictingHold(
        professionalId,
        slot.startsAt,
        durationMinutes,
      );

      return Object.freeze({
        ...slot,
        status:
          conflict || conflictingHold
            ? ("booked" as const)
            : ("available" as const),
        reason: conflict
          ? "consultation_already_booked"
          : conflictingHold
            ? "consultation_slot_held"
            : undefined,
        conflictingConsultationId: conflict?.id,
        conflictingHoldId: conflictingHold?.id,
      });
    });

    return Object.freeze({
      professionalId,
      durationMinutes,
      acceptsUnscheduledBookings: slots.length === 0,
      slots: Object.freeze(consultationSlots),
    });
  }

  checkAvailability(
    input: ConsultationAvailabilityCheckInput = {},
  ): ProfessionalAvailabilityDecision {
    this.expireStaleHolds();
    const professionalId = input.professionalId || "professional:demo";
    const scheduledFor = input.scheduledFor || input.startsAt || new Date().toISOString();
    const durationMinutes = this.normalizeDuration(input.durationMinutes);
    const mode = input.mode || "video";
    const professionalDecision = this.professionals
      ? this.professionals.isProfessionalAvailable(
          professionalId,
          scheduledFor,
          durationMinutes,
          mode as ProfessionalConsultationMode,
          input.deliveryType,
          input.urgency,
        )
      : this.defaultAvailabilityDecision(
          professionalId,
          scheduledFor,
          durationMinutes,
        );

    if (!professionalDecision.available) {
      return professionalDecision;
    }

    const conflict = this.findConflictingBooking(
      professionalId,
      professionalDecision.startsAt,
      durationMinutes,
      input.excludeConsultationId,
    );

    if (conflict) {
      return Object.freeze({
        ...professionalDecision,
        available: false,
        reason: "consultation_already_booked",
      });
    }

    const conflictingHold = this.findConflictingHold(
      professionalId,
      professionalDecision.startsAt,
      durationMinutes,
      input.excludeHoldId,
    );

    if (conflictingHold) {
      return Object.freeze({
        ...professionalDecision,
        available: false,
        reason: "consultation_slot_held",
      });
    }

    return professionalDecision;
  }

  /** @deprecated Compatibility path. Request handlers should use issuePrescriptionDurable. */
  issuePrescription(
    consultationId: string,
    input: PrescriptionInput = {},
  ): ConsultationPrescription {
    const booking = this.requireBooking(consultationId);

    if (booking.status === "cancelled") {
      throw new Error("Cancelled consultations cannot issue prescriptions");
    }

    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const existing = idempotencyKey
      ? Array.from(this.prescriptions.values()).find(
          (prescription) =>
            prescription.consultationId === consultationId &&
            prescription.idempotencyKey === idempotencyKey,
        )
      : undefined;

    if (existing) {
      return this.clonePrescription(existing);
    }

    const pharmacyValidationLineage = this.cloneRecord(
      (input as PrescriptionInput & {
        readonly pharmacyValidationLineage?: Readonly<Record<string, unknown>>;
      }).pharmacyValidationLineage,
    );
    const requestedPharmacyId = this.inputPrescriptionPharmacyId(input);
    if (requestedPharmacyId && !pharmacyValidationLineage) {
      throw new Error(PRESCRIPTION_PHARMACY_VALIDATION_GATE);
    }

    const parentPrescriptionId = this.optionalText(
      input.revisionOfPrescriptionId || input.parentPrescriptionId,
      180,
    );
    const parentPrescription = parentPrescriptionId
      ? this.requirePrescription(parentPrescriptionId)
      : undefined;

    if (
      parentPrescription &&
      parentPrescription.consultationId !== consultationId
    ) {
      throw new Error("Prescription revisions must stay within one consultation");
    }

    const items = this.normalizePrescriptionItems(input.items);
    const now = new Date().toISOString();
    const prescribingProviderId =
      this.optionalText(input.prescribingProviderId, 180) ||
      booking.professionalId;
    const pharmacyFulfillment = this.cloneRecord(
      input.pharmacyFulfillment ||
        (input.pharmacyId ? { pharmacyId: input.pharmacyId } : undefined),
    );
    const status = this.normalizePrescriptionStatus(input.status) || "issued";
    const prescription = Object.freeze({
      id: this.createId("prescription"),
      consultationId,
      patientId: booking.patientId,
      professionalId: booking.professionalId,
      prescribingProviderId,
      diagnosis: input.diagnosis,
      notes: input.notes,
      pharmacyId: requestedPharmacyId || input.pharmacyId,
      status,
      items: Object.freeze(items),
      dosage: input.dosage,
      route: input.route,
      duration: input.duration,
      precautions: this.cloneRecord(input.precautions),
      refillPolicy: this.cloneRecord(input.refillPolicy),
      pharmacyFulfillment:
        pharmacyFulfillment && pharmacyValidationLineage
          ? Object.freeze({
              ...pharmacyFulfillment,
              pharmacyId: requestedPharmacyId,
              validationLineage: pharmacyValidationLineage,
            })
          : pharmacyFulfillment,
      reviewLineage: this.initialPrescriptionReviewLineage(input, status, now),
      pharmacyValidationLineage,
      parentPrescriptionId,
      revision: parentPrescription ? parentPrescription.revision + 1 : 1,
      idempotencyKey,
      actorId: this.optionalText(input.actorId, 180) || prescribingProviderId,
      actorRole: this.optionalText(input.actorRole, 64) || "provider",
      approvedById:
        status === "approved"
          ? this.optionalText(input.reviewerId || input.actorId, 180) ||
            prescribingProviderId
          : undefined,
      approvedAt: status === "approved" ? now : undefined,
      rejectedById:
        status === "rejected"
          ? this.optionalText(input.reviewerId || input.actorId, 180) ||
            prescribingProviderId
          : undefined,
      rejectedAt: status === "rejected" ? now : undefined,
      rejectionReason:
        status === "rejected"
          ? this.optionalText(input.reviewReason || input.reviewNotes, 1000)
          : undefined,
      revisionRequestedById:
        status === "revision_requested"
          ? this.optionalText(input.reviewerId || input.actorId, 180) ||
            prescribingProviderId
          : undefined,
      revisionRequestedAt:
        status === "revision_requested" ? now : undefined,
      revisionRequestedReason:
        status === "revision_requested"
          ? this.optionalText(input.reviewReason || input.reviewNotes, 1000)
          : undefined,
      issuedAt: now,
      sentToPharmacyAt: status === "sent_to_pharmacy" ? now : undefined,
      dispensedAt: status === "dispensed" ? now : undefined,
      createdAt: now,
      updatedAt: now,
    });

    this.prescriptions.set(prescription.id, prescription);
    this.persistPrescription(prescription);
    this.recordClinicalTimelineEvent({
      consultationId,
      patientId: booking.patientId,
      professionalId: booking.professionalId,
      eventType: parentPrescription
        ? "prescription_revised"
        : "prescription_issued",
      actorId: prescription.actorId,
      actorRole: prescription.actorRole,
      entityType: "prescription",
      entityId: prescription.id,
      idempotencyKey: idempotencyKey
        ? `prescription_issued:${consultationId}:${idempotencyKey}`
        : undefined,
      payload: {
        prescriptionId: prescription.id,
        parentPrescriptionId: prescription.parentPrescriptionId,
        revision: prescription.revision,
        status: prescription.status,
        itemCount: prescription.items.length,
        pharmacyId: prescription.pharmacyId,
        pharmacyValidationMode: prescription.pharmacyValidationLineage?.mode,
      },
    });

    return this.clonePrescription(prescription);
  }

  /** @deprecated Compatibility path. Request handlers should use cancelPrescriptionDurable. */
  cancelPrescription(
    prescriptionId: string,
    reason?: string,
  ): ConsultationPrescription {
    const prescription = this.requirePrescription(prescriptionId);

    if (prescription.status === "cancelled") {
      return this.clonePrescription(prescription);
    }

    const updated = Object.freeze({
      ...prescription,
      status: "cancelled" as const,
      cancelledReason: reason,
      cancelledAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    this.prescriptions.set(prescriptionId, updated);
    this.persistPrescription(updated);
    this.recordClinicalTimelineEvent({
      consultationId: updated.consultationId,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      eventType: "prescription_cancelled",
      actorId: updated.actorId || updated.prescribingProviderId,
      actorRole: updated.actorRole || "provider",
      entityType: "prescription",
      entityId: updated.id,
      idempotencyKey: `prescription_cancelled:${updated.id}`,
      payload: { reason },
    });

    return this.clonePrescription(updated);
  }

  private transitionPrescriptionLifecycle(
    prescriptionId: string,
    nextStatus: PrescriptionStatus,
    allowedFrom: ReadonlyArray<PrescriptionStatus>,
    input: PrescriptionLifecycleInput = {},
    eventType: string,
    pharmacyAssignment?: {
      readonly pharmacyId: string;
      readonly pharmacyFulfillment: Readonly<Record<string, unknown>>;
      readonly pharmacyValidationLineage: Readonly<Record<string, unknown>>;
    },
  ): ConsultationPrescription {
    const prescription = this.requirePrescription(prescriptionId);
    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const timelineKey = idempotencyKey
      ? `${eventType}:${prescriptionId}:${idempotencyKey}`
      : undefined;

    if (
      timelineKey &&
      Array.from(this.timelineEvents.values()).some(
        (event) =>
          event.entityType === "prescription" &&
          event.entityId === prescriptionId &&
          event.idempotencyKey === timelineKey,
      )
    ) {
      return this.clonePrescription(prescription);
    }

    if (prescription.status === nextStatus) {
      return this.clonePrescription(prescription);
    }

    if (allowedFrom.indexOf(prescription.status) < 0) {
      throw new Error(
        `Cannot move prescription from ${prescription.status} to ${nextStatus}`,
      );
    }

    const now = new Date().toISOString();
    const actorId =
      this.optionalText(input.actorId, 180) ||
      this.optionalText(input.reviewerId, 180) ||
      prescription.prescribingProviderId;
    const actorRole =
      this.optionalText(input.actorRole, 64) ||
      this.optionalText(input.reviewerRole, 64) ||
      "provider";
    const reason = this.optionalText(input.reason || input.accessReason, 1000);
    const reviewNotes = this.optionalText(input.reviewNotes, 2000) || reason;
    const pharmacyFulfillment = pharmacyAssignment?.pharmacyFulfillment
      ? Object.freeze({
          ...(this.cloneRecord(prescription.pharmacyFulfillment) || {}),
          ...pharmacyAssignment.pharmacyFulfillment,
          pharmacyId: pharmacyAssignment.pharmacyId,
          validationLineage: pharmacyAssignment.pharmacyValidationLineage,
        })
      : prescription.pharmacyFulfillment;
    const reviewLineage = this.nextPrescriptionReviewLineage(
      prescription,
      nextStatus,
      {
        actorId,
        actorRole,
        reason,
        reviewNotes,
        now,
      },
    );
    const updated = Object.freeze({
      ...prescription,
      status: nextStatus,
      pharmacyId: pharmacyAssignment?.pharmacyId || prescription.pharmacyId,
      pharmacyFulfillment,
      pharmacyValidationLineage:
        pharmacyAssignment?.pharmacyValidationLineage ||
        prescription.pharmacyValidationLineage,
      reviewLineage,
      approvedById:
        nextStatus === "approved" ? actorId : prescription.approvedById,
      approvedAt: nextStatus === "approved" ? now : prescription.approvedAt,
      rejectedById:
        nextStatus === "rejected" ? actorId : prescription.rejectedById,
      rejectedAt: nextStatus === "rejected" ? now : prescription.rejectedAt,
      rejectionReason:
        nextStatus === "rejected" ? reason || reviewNotes : prescription.rejectionReason,
      revisionRequestedById:
        nextStatus === "revision_requested"
          ? actorId
          : prescription.revisionRequestedById,
      revisionRequestedAt:
        nextStatus === "revision_requested"
          ? now
          : prescription.revisionRequestedAt,
      revisionRequestedReason:
        nextStatus === "revision_requested"
          ? reason || reviewNotes
          : prescription.revisionRequestedReason,
      issuedAt: nextStatus === "issued" ? now : prescription.issuedAt,
      sentToPharmacyAt:
        nextStatus === "sent_to_pharmacy" ? now : prescription.sentToPharmacyAt,
      dispensedAt:
        nextStatus === "dispensed"
          ? this.optionalIsoText(input.dispensedAt) || now
          : prescription.dispensedAt,
      actorId,
      actorRole,
      updatedAt: now,
    });

    this.prescriptions.set(prescriptionId, updated);
    this.persistPrescription(updated);
    this.recordClinicalTimelineEvent({
      consultationId: updated.consultationId,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      eventType,
      actorId,
      actorRole,
      entityType: "prescription",
      entityId: updated.id,
      idempotencyKey: timelineKey,
      payload: {
        prescriptionId: updated.id,
        previousStatus: prescription.status,
        status: nextStatus,
        reason,
        reviewStatus: updated.reviewLineage?.reviewStatus,
        pharmacyId: updated.pharmacyId,
        pharmacyValidationMode: updated.pharmacyValidationLineage?.mode,
      },
    });

    return this.clonePrescription(updated);
  }

  listPrescriptions(
    consultationId?: string,
    patientId?: string,
    pharmacyId?: string,
  ): ReadonlyArray<ConsultationPrescription> {
    const prescriptions = Array.from(this.prescriptions.values())
      .filter(
        (prescription) =>
          !consultationId || prescription.consultationId === consultationId,
      )
      .filter(
        (prescription) => !patientId || prescription.patientId === patientId,
      )
      .filter(
        (prescription) => !pharmacyId || prescription.pharmacyId === pharmacyId,
      );

    return Object.freeze(
      prescriptions.map((prescription) => this.clonePrescription(prescription)),
    );
  }

  /** @deprecated Compatibility path. Request handlers should use orderLabTestsDurable. */
  orderLabTests(
    consultationId: string,
    input: LabTestOrderInput = {},
  ): ConsultationLabTestOrder {
    const booking = this.requireBooking(consultationId);

    if (booking.status === "cancelled") {
      throw new Error("Cancelled consultations cannot order lab tests");
    }

    const tests = this.normalizeTestNames(input.tests);
    const assignedLab = input.labId
      ? this.requireApprovedLabForTests(input.labId, tests)
      : undefined;
    const now = new Date().toISOString();
    const actorId = this.optionalText(input.actorId, 180) || booking.professionalId;
    const actorRole = this.optionalText(input.actorRole, 64) || "provider";
    const order = Object.freeze({
      id: this.createId("lab_test_order"),
      consultationId,
      patientId: booking.patientId,
      professionalId: booking.professionalId,
      labId: input.labId,
      diagnosis: input.diagnosis,
      notes: input.notes,
      status: assignedLab ? "assigned" as const : "ordered" as const,
      tests: Object.freeze(tests),
      metadata: this.cloneRecord({
        ...(input.metadata || {}),
        ...(assignedLab
          ? {
              labAssignment: {
                labId: assignedLab.id,
                verificationStatus: assignedLab.verificationStatus,
                policy: "approved_lab_directory",
                assignedById: actorId,
                assignedByRole: actorRole,
                reason: this.optionalText(input.assignmentReason, 500),
                assignedAt: now,
              },
            }
          : {}),
      }),
      statusHistory: Object.freeze([
        Object.freeze({
          status: assignedLab ? "assigned" as const : "ordered" as const,
          actorId,
          actorRole,
          reason: assignedLab ? "approved_lab_assigned" : "lab_ordered",
          createdAt: now,
        }),
      ]),
      assignedAt: assignedLab ? now : undefined,
      createdAt: now,
      updatedAt: now,
    });

    this.labTestOrders.set(order.id, order);
    this.persistLabTestOrder(order);
    this.recordClinicalTimelineEvent({
      consultationId,
      patientId: booking.patientId,
      professionalId: booking.professionalId,
      eventType: "lab_test_ordered",
      actorId: booking.professionalId,
      actorRole: "provider",
      entityType: "lab_test_order",
      entityId: order.id,
      payload: {
        orderId: order.id,
        labId: order.labId,
        testCount: order.tests.length,
        status: order.status,
        labAssignmentPolicy: assignedLab ? "approved_lab_directory" : "unassigned_order",
      },
    });

    return this.cloneLabTestOrder(order);
  }

  /** @deprecated Compatibility path. Request handlers should use updateLabTestOrderStatusDurable. */
  updateLabTestOrderStatus(
    orderId: string,
    status: LabTestOrderStatus | LabTestOrderLifecycleUpdateInput,
    reason?: string,
  ): ConsultationLabTestOrder {
    const order = this.requireLabTestOrder(orderId);
    const input = this.normalizeLabLifecycleUpdate(status, reason);
    const nextStatus = input.status;
    this.assertLabLifecycleTransition(order, input);
    const now = new Date().toISOString();
    const actorId = this.optionalText(input.actorId, 180) || order.professionalId;
    const actorRole = this.optionalText(input.actorRole, 64) || "provider";
    const assignedLab = input.labId
      ? this.requireApprovedLabForTests(input.labId, order.tests)
      : undefined;
    const resultMetadata =
      input.resultMetadata || input.resultSummary
        ? this.cloneRecord({
            ...(order.resultMetadata || {}),
            ...(input.resultMetadata || {}),
            ...(input.resultSummary ? { summary: input.resultSummary } : {}),
            ingestedAt:
              nextStatus === "result_ingested"
                ? now
                : order.resultIngestedAt,
            ingestedById:
              nextStatus === "result_ingested"
                ? actorId
                : (order.resultMetadata as Record<string, unknown> | undefined)?.ingestedById,
          })
        : order.resultMetadata;
    const reviewLineage = this.nextLabReviewLineage(order, input, now, actorId);
    const metadata = this.cloneRecord({
      ...(order.metadata || {}),
      ...(input.metadata || {}),
      ...(assignedLab
        ? {
            labAssignment: {
              labId: assignedLab.id,
              verificationStatus: assignedLab.verificationStatus,
              policy: "approved_lab_directory",
              assignedById: actorId,
              assignedByRole: actorRole,
              reason: input.reason,
              assignedAt: now,
            },
          }
        : {}),
      ...(nextStatus === "abnormal_escalated"
        ? {
            abnormalEscalation: {
              escalatedAt: now,
              escalatedById: actorId,
              escalatedByRole: actorRole,
              reason: input.escalationReason || input.reason,
            },
          }
        : {}),
    });
    const statusHistory = Object.freeze([
      ...(order.statusHistory || []),
      Object.freeze({
        status: nextStatus,
        actorId,
        actorRole,
        reason: input.reason,
        createdAt: now,
      }),
    ]);

    const updated = Object.freeze({
      ...order,
      labId: assignedLab ? assignedLab.id : order.labId,
      status: nextStatus,
      metadata,
      resultMetadata,
      resultSummary: input.resultSummary || order.resultSummary,
      reviewLineage,
      statusHistory,
      assignedAt:
        nextStatus === "assigned" && assignedLab ? now : order.assignedAt,
      sampleCollectedAt:
        nextStatus === "sample_collected" ? now : order.sampleCollectedAt,
      processingAt: nextStatus === "processing" ? now : order.processingAt,
      resultIngestedAt:
        nextStatus === "result_ingested" ? now : order.resultIngestedAt,
      clinicianReviewAt:
        nextStatus === "clinician_review" ? now : order.clinicianReviewAt,
      releasedToPatientAt:
        nextStatus === "released_to_patient" ? now : order.releasedToPatientAt,
      abnormalEscalatedAt:
        nextStatus === "abnormal_escalated" ? now : order.abnormalEscalatedAt,
      cancelledReason:
        nextStatus === "cancelled" ? input.reason : order.cancelledReason,
      cancelledAt: nextStatus === "cancelled" ? now : order.cancelledAt,
      updatedAt: now,
    });

    this.labTestOrders.set(orderId, updated);
    this.persistLabTestOrder(updated);
    this.recordClinicalTimelineEvent({
      consultationId: updated.consultationId,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      eventType: "lab_test_order_status_updated",
      actorId: updated.professionalId,
      actorRole,
      entityType: "lab_test_order",
      entityId: updated.id,
      payload: {
        status: nextStatus,
        reason: input.reason,
        labId: updated.labId,
        abnormalResult: Boolean(input.abnormalResult),
        releasedToPatientAt: updated.releasedToPatientAt,
      },
    });
    if (nextStatus === "abnormal_escalated") {
      this.recordClinicalTimelineEvent({
        consultationId: updated.consultationId,
        patientId: updated.patientId,
        professionalId: updated.professionalId,
        eventType: "lab_result_abnormal_escalated",
        actorId,
        actorRole,
        entityType: "lab_test_order",
        entityId: updated.id,
        payload: {
          orderId: updated.id,
          labId: updated.labId,
          reason: input.escalationReason || input.reason,
        },
      });
    }

    return this.cloneLabTestOrder(updated);
  }

  listLabTestOrders(
    consultationId?: string,
    patientId?: string,
  ): ReadonlyArray<ConsultationLabTestOrder> {
    const orders = Array.from(this.labTestOrders.values())
      .filter(
        (order) => !consultationId || order.consultationId === consultationId,
      )
      .filter((order) => !patientId || order.patientId === patientId);

    return Object.freeze(orders.map((order) => this.cloneLabTestOrder(order)));
  }

  /** @deprecated Compatibility path. Request handlers should use recordClinicalIntakeDurable. */
  recordClinicalIntake(
    consultationId: string,
    input: ConsultationClinicalIntakeInput = {},
  ): ConsultationClinicalIntakeRecord {
    const booking = this.requireBooking(consultationId);
    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const existing = idempotencyKey
      ? Array.from(this.clinicalIntakes.values()).find(
          (intake) =>
            intake.consultationId === consultationId &&
            intake.idempotencyKey === idempotencyKey,
        )
      : undefined;

    if (existing) {
      return this.cloneClinicalIntake(existing);
    }

    const now = new Date().toISOString();
    const intake = Object.freeze({
      id: this.optionalText(input.id, 180) || this.createId("clinical_intake"),
      consultationId,
      patientId: input.patientId || booking.patientId,
      professionalId: input.professionalId || booking.professionalId,
      symptomSummary: this.optionalText(input.symptomSummary, 2000),
      painLocation: this.cloneRecord(input.painLocation || input.bodyMap),
      answers: this.cloneJson(input.answers),
      triageMetadata: this.cloneRecord(input.triageMetadata),
      escalationRecommendation: this.cloneRecord(input.escalationRecommendation),
      routingLogic: this.cloneRecord(input.routingLogic),
      actorId: this.optionalText(input.actorId, 180) || booking.patientId,
      actorRole: this.optionalText(input.actorRole, 64) || "patient",
      idempotencyKey,
      createdAt: now,
      updatedAt: now,
    });

    this.clinicalIntakes.set(intake.id, intake);
    this.persistClinicalIntake(intake);
    this.recordClinicalTimelineEvent({
      consultationId,
      patientId: intake.patientId,
      professionalId: intake.professionalId,
      eventType: "clinical_intake_recorded",
      actorId: intake.actorId,
      actorRole: intake.actorRole,
      entityType: "clinical_intake",
      entityId: intake.id,
      idempotencyKey: idempotencyKey
        ? `clinical_intake_recorded:${consultationId}:${idempotencyKey}`
        : undefined,
      payload: {
        intakeId: intake.id,
        hasPainLocation: Boolean(intake.painLocation),
        hasTriageMetadata: Boolean(intake.triageMetadata),
        hasEscalationRecommendation: Boolean(intake.escalationRecommendation),
      },
    });
    this.createCrisisHandoffFromIntake(intake);

    return this.cloneClinicalIntake(intake);
  }

  listClinicalIntakes(
    consultationId?: string,
    patientId?: string,
  ): ReadonlyArray<ConsultationClinicalIntakeRecord> {
    const intakes = Array.from(this.clinicalIntakes.values())
      .filter((intake) => !consultationId || intake.consultationId === consultationId)
      .filter((intake) => !patientId || intake.patientId === patientId)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

    return Object.freeze(intakes.map((intake) => this.cloneClinicalIntake(intake)));
  }

  createCrisisHandoff(
    input: ConsultationCrisisHandoffInput,
  ): ConsultationCrisisHandoffRecord {
    const consultationId = this.optionalText(input.consultationId, 180);
    const booking = consultationId ? this.requireBooking(consultationId) : undefined;
    const patientId =
      this.optionalText(input.patientId, 180) || booking?.patientId;
    if (!patientId) {
      throw new Error("Crisis handoff requires a patient scope");
    }

    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const existing = idempotencyKey
      ? Array.from(this.crisisHandoffs.values()).find(
          (handoff) =>
            (handoff.handoffMetadata as any)?.idempotencyKey ===
            idempotencyKey,
        )
      : undefined;
    if (existing) {
      return this.cloneCrisisHandoff(existing);
    }

    const status = this.normalizeCrisisStatus(
      input.status || "handoff_created",
    );
    const now = new Date().toISOString();
    const statusHistory = this.initialCrisisStatusHistory(status, now);
    const handoff = Object.freeze({
      id: this.optionalText(input.id, 180) || this.createId("crisis_handoff"),
      consultationId,
      patientId,
      professionalId:
        this.optionalText(input.professionalId, 180) || booking?.professionalId,
      sourceType: this.optionalText(input.sourceType, 64) || "manual",
      sourceId: this.optionalText(input.sourceId, 180),
      status,
      severity: this.optionalText(input.severity, 64) || "review_required",
      detectedSignals: Object.freeze(
        this.normalizeCrisisSignals(input.detectedSignals),
      ),
      handoffMetadata: this.cloneRecord({
        ...(input.handoffMetadata || {}),
        idempotencyKey,
        lifecycle: statusHistory,
        policy: "crisis_handoff_non_diagnostic",
        nonDiagnosticCopy:
          "Crisis handoff records route user-supplied safety signals to qualified review. This handoff does not diagnose, prescribe, or generate emergency instructions.",
      }),
      assignedToId: this.optionalText(input.assignedToId, 180),
      assignedAt:
        status === "assigned" && input.assignedToId ? now : undefined,
      acknowledgedAt: status === "acknowledged" ? now : undefined,
      escalatedAt: status === "escalated" ? now : undefined,
      resolvedAt: status === "resolved" ? now : undefined,
      dismissedAt: status === "dismissed" ? now : undefined,
      createdById: this.optionalText(input.actorId, 180),
      createdByRole: this.optionalText(input.actorRole, 64),
      resolutionNotes: this.optionalText(input.resolutionNotes, 1000),
      createdAt: now,
      updatedAt: now,
    });

    this.crisisHandoffs.set(handoff.id, handoff);
    this.persistCrisisHandoff(handoff);
    this.recordCrisisHandoffTimeline(handoff, "created", {
      actorId: handoff.createdById,
      actorRole: handoff.createdByRole,
      idempotencyKey,
    });
    return this.cloneCrisisHandoff(handoff);
  }

  updateCrisisHandoffStatus(
    handoffId: string,
    input: ConsultationCrisisHandoffStatusInput,
  ): ConsultationCrisisHandoffRecord {
    const existing = this.requireCrisisHandoff(handoffId);
    const status = this.normalizeCrisisStatus(input.status);
    this.assertCrisisStatusTransition(existing.status, status);

    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const replayed = idempotencyKey
      ? Array.from(this.timelineEvents.values()).find(
          (event) =>
            event.entityType === "crisis_handoff" &&
            event.entityId === handoffId &&
            event.idempotencyKey ===
              `crisis_handoff_status:${handoffId}:${idempotencyKey}`,
        )
      : undefined;
    if (replayed) {
      return this.cloneCrisisHandoff(existing);
    }

    const now = new Date().toISOString();
    const lifecycle = [
      ...this.crisisStatusHistory(existing),
      {
        status,
        at: now,
        actorId: this.optionalText(input.actorId, 180),
        actorRole: this.optionalText(input.actorRole, 64),
      },
    ];
    const updated = Object.freeze({
      ...existing,
      status,
      handoffMetadata: this.cloneRecord({
        ...(existing.handoffMetadata || {}),
        ...(input.metadata || {}),
        lifecycle,
      }),
      assignedToId:
        this.optionalText(input.assignedToId, 180) || existing.assignedToId,
      assignedAt:
        status === "assigned" && !existing.assignedAt
          ? now
          : existing.assignedAt,
      acknowledgedAt:
        status === "acknowledged" && !existing.acknowledgedAt
          ? now
          : existing.acknowledgedAt,
      escalatedAt:
        status === "escalated" && !existing.escalatedAt
          ? now
          : existing.escalatedAt,
      resolvedAt:
        status === "resolved" && !existing.resolvedAt
          ? now
          : existing.resolvedAt,
      dismissedAt:
        status === "dismissed" && !existing.dismissedAt
          ? now
          : existing.dismissedAt,
      resolutionNotes:
        this.optionalText(input.resolutionNotes, 1000) ||
        existing.resolutionNotes,
      updatedAt: now,
    });

    this.crisisHandoffs.set(updated.id, updated);
    this.persistCrisisHandoff(updated);
    this.recordCrisisHandoffTimeline(updated, status, {
      actorId: this.optionalText(input.actorId, 180),
      actorRole: this.optionalText(input.actorRole, 64),
      idempotencyKey,
    });
    return this.cloneCrisisHandoff(updated);
  }

  getCrisisHandoff(
    handoffId: string,
  ): ConsultationCrisisHandoffRecord | undefined {
    const handoff = this.crisisHandoffs.get(handoffId);
    return handoff ? this.cloneCrisisHandoff(handoff) : undefined;
  }

  listCrisisHandoffs(
    patientId?: string,
    consultationId?: string,
  ): ReadonlyArray<ConsultationCrisisHandoffRecord> {
    const handoffs = Array.from(this.crisisHandoffs.values())
      .filter((handoff) => !patientId || handoff.patientId === patientId)
      .filter(
        (handoff) =>
          !consultationId || handoff.consultationId === consultationId,
      )
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

    return Object.freeze(
      handoffs.map((handoff) => this.cloneCrisisHandoff(handoff)),
    );
  }

  /** @deprecated Compatibility path. Request handlers should use recordClinicalNoteDurable. */
  recordClinicalNote(
    consultationId: string,
    input: ConsultationClinicalNoteInput = {},
  ): ConsultationClinicalNoteRecord {
    const booking = this.requireBooking(consultationId);
    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const existing = idempotencyKey
      ? Array.from(this.clinicalNotes.values()).find(
          (note) =>
            note.consultationId === consultationId &&
            note.idempotencyKey === idempotencyKey,
        )
      : undefined;

    if (existing) {
      return this.cloneClinicalNote(existing);
    }

    const content = this.optionalText(input.content, 8000);
    if (!content) {
      throw new Error("Clinical notes require durable note content");
    }

    const now = new Date().toISOString();
    const note = Object.freeze({
      id: this.optionalText(input.id, 180) || this.createId("clinical_note"),
      consultationId,
      patientId: input.patientId || booking.patientId,
      professionalId: input.professionalId || booking.professionalId,
      noteType: this.optionalText(input.noteType, 64) || "provider_note",
      content,
      structuredData: this.cloneRecord(input.structuredData),
      actorId: this.optionalText(input.actorId, 180) || booking.professionalId,
      actorRole: this.optionalText(input.actorRole, 64) || "provider",
      idempotencyKey,
      createdAt: now,
      updatedAt: now,
    });

    this.clinicalNotes.set(note.id, note);
    this.persistClinicalNote(note);
    this.recordClinicalTimelineEvent({
      consultationId,
      patientId: note.patientId,
      professionalId: note.professionalId,
      eventType: "clinical_note_recorded",
      actorId: note.actorId,
      actorRole: note.actorRole,
      entityType: "clinical_note",
      entityId: note.id,
      idempotencyKey: idempotencyKey
        ? `clinical_note_recorded:${consultationId}:${idempotencyKey}`
        : undefined,
      payload: {
        noteId: note.id,
        noteType: note.noteType,
        hasStructuredData: Boolean(note.structuredData),
      },
    });

    return this.cloneClinicalNote(note);
  }

  listClinicalNotes(
    consultationId?: string,
    patientId?: string,
  ): ReadonlyArray<ConsultationClinicalNoteRecord> {
    const notes = Array.from(this.clinicalNotes.values())
      .filter((note) => !consultationId || note.consultationId === consultationId)
      .filter((note) => !patientId || note.patientId === patientId)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

    return Object.freeze(notes.map((note) => this.cloneClinicalNote(note)));
  }

  /** @deprecated Compatibility path. Request handlers should use attachClinicalAttachmentDurable. */
  attachClinicalAttachment(
    consultationId: string,
    input: ConsultationClinicalAttachmentInput = {},
  ): ConsultationClinicalAttachmentRecord {
    const booking = this.requireBooking(consultationId);
    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const existing = idempotencyKey
      ? Array.from(this.clinicalAttachments.values()).find(
          (attachment) =>
            attachment.consultationId === consultationId &&
            attachment.idempotencyKey === idempotencyKey,
        )
      : undefined;

    if (existing) {
      return this.cloneClinicalAttachment(existing);
    }

    const objectKey = this.optionalText(input.objectKey, 1024);
    if (!objectKey) {
      throw new Error("Clinical attachment metadata requires a durable object key");
    }

    const now = new Date().toISOString();
    const uploadedById =
      this.optionalText(input.uploadedById, 180) || booking.patientId;
    const uploadedByRole =
      this.optionalText(input.uploadedByRole, 64) || "patient";
    const metadata = this.cloneRecord(input.metadata);
    const sha256 = this.optionalText(input.sha256, 128);
    const checksum = this.optionalText(input.checksum, 180) || sha256;
    const contentHash =
      this.optionalText(input.contentHash, 180) || checksum || sha256;
    const moderationStatus =
      this.optionalText(input.moderationStatus, 64) || "pending";
    const malwareReviewStatus =
      this.optionalText(input.malwareReviewStatus, 64) || "pending";
    const quarantineReason = this.optionalText(input.quarantineReason, 1000);
    const suspensionReason = this.optionalText(input.suspensionReason, 1000);
    const quarantineState = this.deriveAttachmentQuarantineState(
      input.quarantineState,
      moderationStatus,
      malwareReviewStatus,
      quarantineReason,
    );
    const softDeletedAt =
      this.optionalIsoText(input.softDeletedAt) ||
      (input.deletedById || input.deletionReason ? now : undefined);
    const retentionExpiresAt = this.optionalIsoText(input.retentionExpiresAt);
    const legalHold = Boolean(input.legalHold);
    this.assertClinicalAttachmentLegalHoldAllowsLifecycleChange({
      legalHold,
      requestedLifecycleState: input.lifecycleState,
      softDeletedAt,
      deletionReason: input.deletionReason,
      deletedById: input.deletedById,
    });
    const lifecycleState = this.deriveAttachmentLifecycleState(
      input.lifecycleState,
      {
        immutableEvidence: Boolean(input.immutableEvidence),
        legalHold,
        quarantineState,
        retentionExpiresAt,
        softDeletedAt,
      },
    );
    const visibilityStatus =
      this.optionalText(input.visibilityStatus, 64) ||
      this.derivedAttachmentVisibility(
        moderationStatus,
        malwareReviewStatus,
        quarantineReason,
        suspensionReason,
        lifecycleState === "active" ? "pending_review" : lifecycleState,
        quarantineState,
        softDeletedAt,
        retentionExpiresAt,
        legalHold,
      );
    const accessScope =
      this.optionalText(input.accessScope, 128) || "clinical_participants";
    const signedUrlIssuedAt = this.optionalIsoText(input.signedUrlIssuedAt);
    const signedUrlExpiresAt = this.optionalIsoText(input.signedUrlExpiresAt);
    const immutableEvidence = Boolean(input.immutableEvidence);
    const evidencePreservedAt =
      this.optionalIsoText(input.evidencePreservedAt) ||
      (immutableEvidence ? now : undefined);
    const attachment = Object.freeze({
      id:
        this.optionalText(input.id, 180) ||
        this.createId("clinical_attachment"),
      consultationId,
      patientId: input.patientId || booking.patientId,
      professionalId: input.professionalId || booking.professionalId,
      uploadedById,
      uploadedByRole,
      attachmentKind:
        this.optionalText(input.attachmentKind, 64) || "document",
      objectKey,
      objectVersion: this.optionalText(input.objectVersion, 180),
      sha256,
      checksum,
      contentHash,
      mimeType: this.optionalText(input.mimeType, 180),
      filename: this.optionalText(input.filename, 512),
      sizeBytes: this.optionalPositiveInteger(input.sizeBytes),
      notes: this.optionalText(input.notes, 2000),
      metadata,
      uploaderIdentity:
        this.cloneRecord(input.uploaderIdentity) ||
        Object.freeze({
          uploaderId: uploadedById,
          uploaderRole: uploadedByRole,
        }),
      uploadSource:
        this.optionalText(input.uploadSource, 180) ||
        this.optionalText(metadata?.source, 180) ||
        uploadedByRole,
      moderationStatus,
      escalationState: this.optionalText(input.escalationState, 64),
      malwareReviewStatus,
      visibilityStatus,
      quarantineState,
      quarantineReason,
      suspensionReason,
      suspendedAt: this.optionalIsoText(input.suspendedAt),
      orphanCleanupAfter: this.optionalIsoText(input.orphanCleanupAfter),
      retentionExpiresAt,
      legalHold,
      legalHoldReason: this.optionalText(input.legalHoldReason, 1000),
      legalHoldUntil: this.optionalIsoText(input.legalHoldUntil),
      checksumVerifiedAt: this.optionalIsoText(input.checksumVerifiedAt),
      encryptionMetadata: this.cloneRecord(input.encryptionMetadata),
      accessScope,
      continuityLinkage:
        this.cloneRecord(input.continuityLinkage) ||
        Object.freeze({
          consultationId,
          patientId: input.patientId || booking.patientId,
          professionalId: input.professionalId || booking.professionalId,
        }),
      replayLineage:
        this.cloneRecord(input.replayLineage) ||
        (idempotencyKey
          ? Object.freeze({ idempotencyKey, source: "clinical_attachment_upload" })
          : undefined),
      signedUrlIssuedAt,
      signedUrlExpiresAt,
      signedUrlPolicy:
        this.cloneRecord(input.signedUrlPolicy) ||
        Object.freeze({
          ttlSeconds: signedUrlIssuedAt && signedUrlExpiresAt
            ? this.secondsBetween(signedUrlIssuedAt, signedUrlExpiresAt)
            : 300,
          accessScope,
        }),
      softDeletedAt,
      deletedById: this.optionalText(input.deletedById, 180),
      deletionReason: this.optionalText(input.deletionReason, 1000),
      immutableEvidence,
      evidencePreservedAt,
      moderationEscalationLineage: this.cloneRecord(
        input.moderationEscalationLineage,
      ),
      lifecycleState,
      idempotencyKey,
      createdAt: now,
      updatedAt: now,
    });

    this.clinicalAttachments.set(attachment.id, attachment);
    this.persistClinicalAttachment(attachment);
    this.recordClinicalTimelineEvent({
      consultationId,
      patientId: attachment.patientId,
      professionalId: attachment.professionalId,
      eventType: "clinical_attachment_attached",
      actorId: attachment.uploadedById,
      actorRole: attachment.uploadedByRole,
      entityType: "clinical_attachment",
      entityId: attachment.id,
      idempotencyKey: idempotencyKey
        ? `clinical_attachment_attached:${consultationId}:${idempotencyKey}`
        : undefined,
      payload: {
        attachmentId: attachment.id,
        attachmentKind: attachment.attachmentKind,
        objectKey: attachment.objectKey,
        moderationStatus: attachment.moderationStatus,
        malwareReviewStatus: attachment.malwareReviewStatus,
        visibilityStatus: attachment.visibilityStatus,
        quarantineState: attachment.quarantineState,
        lifecycleState: attachment.lifecycleState,
        retentionExpiresAt: attachment.retentionExpiresAt,
        legalHold: attachment.legalHold,
      },
    });

    return this.cloneClinicalAttachment(attachment);
  }

  listClinicalAttachments(
    consultationId?: string,
    patientId?: string,
  ): ReadonlyArray<ConsultationClinicalAttachmentRecord> {
    const attachments = Array.from(this.clinicalAttachments.values())
      .filter(
        (attachment) =>
          !consultationId || attachment.consultationId === consultationId,
      )
      .filter((attachment) => !patientId || attachment.patientId === patientId)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

    return Object.freeze(
      attachments.map((attachment) =>
        this.cloneClinicalAttachment(attachment),
      ),
    );
  }

  listVisibleClinicalAttachments(
    consultationId?: string,
    patientId?: string,
  ): ReadonlyArray<ConsultationClinicalAttachmentRecord> {
    return Object.freeze(
      this.listClinicalAttachments(consultationId, patientId).filter(
        (attachment) => !this.isClinicalAttachmentRestricted(attachment),
      ),
    );
  }

  getClinicalAttachment(
    attachmentId: string,
  ): ConsultationClinicalAttachmentRecord | undefined {
    const attachment = this.clinicalAttachments.get(attachmentId);
    return attachment ? this.cloneClinicalAttachment(attachment) : undefined;
  }

  updateClinicalAttachmentGovernance(
    attachmentId: string,
    input: ConsultationClinicalAttachmentGovernanceInput = {},
  ): ConsultationClinicalAttachmentRecord {
    const existing = this.requireClinicalAttachment(attachmentId);
    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const replayed = idempotencyKey
      ? Array.from(this.timelineEvents.values()).find(
          (event) =>
            event.entityType === "clinical_attachment" &&
            event.entityId === attachmentId &&
            event.idempotencyKey ===
              `clinical_attachment_governance:${attachmentId}:${idempotencyKey}`,
        )
      : undefined;

    if (replayed) {
      return this.cloneClinicalAttachment(existing);
    }

    const now = new Date().toISOString();
    const moderationStatus =
      this.optionalText(input.moderationStatus, 64) ||
      existing.moderationStatus;
    const escalationState =
      this.optionalText(input.escalationState, 64) ||
      existing.escalationState;
    const malwareReviewStatus =
      this.optionalText(input.malwareReviewStatus, 64) ||
      existing.malwareReviewStatus;
    const quarantineReason =
      this.optionalText(input.quarantineReason, 1000) ||
      existing.quarantineReason;
    const suspensionReason =
      this.optionalText(input.suspensionReason, 1000) ||
      existing.suspensionReason;
    const legalHold =
      typeof input.legalHold === "boolean"
        ? input.legalHold
        : existing.legalHold;
    const requestedSoftDeletedAt =
      this.optionalIsoText(input.softDeletedAt) ||
      (input.deletedById || input.deletionReason ? now : undefined);
    const softDeletedAt = requestedSoftDeletedAt || existing.softDeletedAt;
    const retentionExpiresAt =
      this.optionalIsoText(input.retentionExpiresAt) ||
      existing.retentionExpiresAt;
    this.assertClinicalAttachmentLegalHoldAllowsLifecycleChange({
      legalHold,
      requestedLifecycleState: input.lifecycleState,
      softDeletedAt: requestedSoftDeletedAt,
      deletionReason: input.deletionReason,
      deletedById: input.deletedById,
    });
    const quarantineState = this.deriveAttachmentQuarantineState(
      input.quarantineState || existing.quarantineState,
      moderationStatus,
      malwareReviewStatus,
      quarantineReason,
    );
    const immutableEvidence =
      typeof input.immutableEvidence === "boolean"
        ? input.immutableEvidence
        : existing.immutableEvidence;
    const lifecycleState = this.deriveAttachmentLifecycleState(
      input.lifecycleState,
      {
        immutableEvidence,
        legalHold,
        quarantineState,
        retentionExpiresAt,
        softDeletedAt,
      },
      existing.lifecycleState,
    );
    const visibilityStatus =
      this.optionalText(input.visibilityStatus, 64) ||
      this.derivedAttachmentVisibility(
        moderationStatus,
        malwareReviewStatus,
        quarantineReason,
        suspensionReason,
        existing.visibilityStatus,
        quarantineState,
        softDeletedAt,
        retentionExpiresAt,
        legalHold,
      );
    const signedUrlIssuedAt =
      this.optionalIsoText(input.signedUrlIssuedAt) ||
      existing.signedUrlIssuedAt;
    const signedUrlExpiresAt =
      this.optionalIsoText(input.signedUrlExpiresAt) ||
      existing.signedUrlExpiresAt;
    const explicitLineage = this.cloneRecord(input.moderationEscalationLineage);

    const updated = Object.freeze({
      ...existing,
      moderationStatus,
      escalationState,
      malwareReviewStatus,
      visibilityStatus,
      quarantineState,
      quarantineReason,
      suspensionReason,
      suspendedAt:
        visibilityStatus === "suspended" && !existing.suspendedAt
          ? now
        : this.optionalIsoText(input.suspendedAt) || existing.suspendedAt,
      orphanCleanupAfter:
        this.optionalIsoText(input.orphanCleanupAfter) ||
        existing.orphanCleanupAfter,
      retentionExpiresAt,
      legalHold,
      legalHoldReason:
        this.optionalText(input.legalHoldReason, 1000) ||
        existing.legalHoldReason,
      legalHoldUntil:
        this.optionalIsoText(input.legalHoldUntil) || existing.legalHoldUntil,
      checksumVerifiedAt:
        this.optionalIsoText(input.checksumVerifiedAt) ||
        existing.checksumVerifiedAt,
      encryptionMetadata:
        this.cloneRecord(input.encryptionMetadata) ||
        existing.encryptionMetadata,
      accessScope:
        this.optionalText(input.accessScope, 128) || existing.accessScope,
      continuityLinkage:
        this.cloneRecord(input.continuityLinkage) ||
        existing.continuityLinkage,
      replayLineage:
        this.cloneRecord(input.replayLineage) || existing.replayLineage,
      signedUrlIssuedAt,
      signedUrlExpiresAt,
      signedUrlPolicy:
        this.cloneRecord(input.signedUrlPolicy) || existing.signedUrlPolicy,
      softDeletedAt,
      deletedById:
        this.optionalText(input.deletedById, 180) || existing.deletedById,
      deletionReason:
        this.optionalText(input.deletionReason, 1000) ||
        existing.deletionReason,
      immutableEvidence,
      evidencePreservedAt:
        this.optionalIsoText(input.evidencePreservedAt) ||
        existing.evidencePreservedAt ||
        (immutableEvidence ? now : undefined),
      moderationEscalationLineage:
        explicitLineage ||
        this.appendAttachmentModerationLineage(existing, input, {
          moderationStatus,
          escalationState,
          malwareReviewStatus,
          visibilityStatus,
          quarantineState,
          lifecycleState,
          at: now,
        }),
      lifecycleState,
      updatedAt: now,
    });

    this.clinicalAttachments.set(attachmentId, updated);
    this.persistClinicalAttachment(updated);
    this.recordClinicalTimelineEvent({
      consultationId: updated.consultationId,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      eventType: "clinical_attachment_governance_updated",
      actorId: this.optionalText(input.actorId, 180),
      actorRole: this.optionalText(input.actorRole, 64),
      entityType: "clinical_attachment",
      entityId: updated.id,
      idempotencyKey: idempotencyKey
        ? `clinical_attachment_governance:${attachmentId}:${idempotencyKey}`
        : undefined,
      payload: {
        accessReason: this.optionalText(input.accessReason, 1000),
        moderationStatus: updated.moderationStatus,
        escalationState: updated.escalationState,
        malwareReviewStatus: updated.malwareReviewStatus,
        visibilityStatus: updated.visibilityStatus,
        quarantineState: updated.quarantineState,
        lifecycleState: updated.lifecycleState,
        retentionExpiresAt: updated.retentionExpiresAt,
        orphanCleanupAfter: updated.orphanCleanupAfter,
        legalHold: updated.legalHold,
        signedUrlExpiresAt: updated.signedUrlExpiresAt,
        softDeletedAt: updated.softDeletedAt,
      },
    });

    return this.cloneClinicalAttachment(updated);
  }

  recordClinicalAccessLineage(
    input: ConsultationClinicalAccessLineageInput,
  ): ConsultationClinicalAccessLineageEvent {
    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const existing = idempotencyKey
      ? Array.from(this.clinicalAccessEvents.values()).find(
          (event) =>
            event.actorId === input.actorId &&
            event.source === input.source &&
            event.idempotencyKey === idempotencyKey,
        )
      : undefined;

    if (existing) {
      return this.cloneClinicalAccessEvent(existing);
    }

    const emergencyOverride = Boolean(input.emergencyOverride);
    const event = Object.freeze({
      id: this.createId("clinical_access"),
      actorId: input.actorId,
      actorRole: this.optionalText(input.actorRole, 64),
      action: this.optionalText(input.action, 128) || "clinical_access",
      source: this.optionalText(input.source, 180) || "unknown",
      outcome: this.optionalText(input.outcome, 64) || "allowed",
      consultationId: this.optionalText(input.consultationId, 180),
      patientId: this.optionalText(input.patientId, 180),
      professionalId: this.optionalText(input.professionalId, 180),
      attachmentId: this.optionalText(input.attachmentId, 180),
      accessReason:
        this.optionalText(input.accessReason, 1000) ||
        (emergencyOverride ? "emergency_access" : "clinical_continuity"),
      emergencyOverride,
      metadata: this.cloneRecord(input.metadata),
      idempotencyKey,
      reviewRequired:
        emergencyOverride ||
        ["admin", "moderator"].includes(
          this.optionalText(input.actorRole, 64) || "",
        ),
      createdAt: new Date().toISOString(),
    });

    this.clinicalAccessEvents.set(event.id, event);
    this.persistClinicalAccessEvent(event);
    return this.cloneClinicalAccessEvent(event);
  }

  listClinicalAccessLineage(
    patientId?: string,
  ): ReadonlyArray<ConsultationClinicalAccessLineageEvent> {
    const events = Array.from(this.clinicalAccessEvents.values())
      .filter((event) => !patientId || event.patientId === patientId)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

    return Object.freeze(events.map((event) => this.cloneClinicalAccessEvent(event)));
  }

  grantEmergencyClinicalAccess(
    input: ConsultationClinicalEmergencyAccessGrantInput,
  ): ConsultationClinicalEmergencyAccessGrant {
    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const existing = idempotencyKey
      ? Array.from(this.emergencyAccessGrants.values()).find(
          (grant) =>
            grant.actorId === input.actorId &&
            grant.idempotencyKey === idempotencyKey,
        )
      : undefined;

    if (existing) {
      return this.cloneEmergencyAccessGrant(existing);
    }

    const reason = this.optionalText(input.reason, 1000);
    if (!reason) {
      throw new Error("Emergency clinical access requires a reason");
    }

    const now = new Date().toISOString();
    const expiresAt =
      this.optionalIsoText(input.expiresAt) ||
      new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const grant = Object.freeze({
      id: this.createId("clinical_emergency_access"),
      actorId: input.actorId,
      actorRole: this.optionalText(input.actorRole, 64),
      patientId: this.optionalText(input.patientId, 180),
      consultationId: this.optionalText(input.consultationId, 180),
      professionalId: this.optionalText(input.professionalId, 180),
      reason,
      grantedById: this.optionalText(input.grantedById, 180),
      grantedByRole: this.optionalText(input.grantedByRole, 64),
      startsAt: now,
      expiresAt,
      status: "active",
      reviewRequired: true,
      idempotencyKey,
      createdAt: now,
      updatedAt: now,
    });

    this.emergencyAccessGrants.set(grant.id, grant);
    this.persistEmergencyAccessGrant(grant);
    this.recordClinicalAccessLineage({
      actorId: grant.grantedById || grant.actorId,
      actorRole: grant.grantedByRole || grant.actorRole,
      action: "emergency_access_granted",
      source: "consultation_service",
      outcome: "allowed",
      consultationId: grant.consultationId,
      patientId: grant.patientId,
      professionalId: grant.professionalId,
      accessReason: grant.reason,
      emergencyOverride: true,
      metadata: { targetActorId: grant.actorId, grantId: grant.id },
      idempotencyKey: idempotencyKey
        ? `emergency_access_granted:${idempotencyKey}`
        : undefined,
    });

    return this.cloneEmergencyAccessGrant(grant);
  }

  hasActiveEmergencyClinicalAccess(input: {
    readonly actorId: string;
    readonly patientId?: string;
    readonly consultationId?: string;
    readonly professionalId?: string;
  }): boolean {
    const now = Date.now();
    return Array.from(this.emergencyAccessGrants.values()).some((grant) => {
      if (grant.actorId !== input.actorId || grant.status !== "active") {
        return false;
      }
      if (new Date(grant.startsAt).getTime() > now) {
        return false;
      }
      if (new Date(grant.expiresAt).getTime() <= now) {
        return false;
      }
      if (grant.consultationId && input.consultationId !== grant.consultationId) {
        return false;
      }
      if (grant.patientId && input.patientId !== grant.patientId) {
        return false;
      }
      if (grant.professionalId && input.professionalId !== grant.professionalId) {
        return false;
      }
      return Boolean(grant.consultationId || grant.patientId || grant.professionalId);
    });
  }

  listEmergencyClinicalAccessGrants(
    patientId?: string,
  ): ReadonlyArray<ConsultationClinicalEmergencyAccessGrant> {
    const grants = Array.from(this.emergencyAccessGrants.values())
      .filter((grant) => !patientId || grant.patientId === patientId)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

    return Object.freeze(grants.map((grant) => this.cloneEmergencyAccessGrant(grant)));
  }

  requestClinicalDataGovernance(
    input: ConsultationClinicalDataGovernanceRequestInput,
  ): ConsultationClinicalDataGovernanceRequest {
    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const existing = idempotencyKey
      ? Array.from(this.dataGovernanceRequests.values()).find(
          (request) =>
            request.patientId === input.patientId &&
            request.requestType === input.requestType &&
            request.idempotencyKey === idempotencyKey,
        )
      : undefined;

    if (existing) {
      return this.cloneDataGovernanceRequest(existing);
    }

    const reason = this.optionalText(input.reason, 1000);
    if (!reason) {
      throw new Error("Clinical data governance requests require a reason");
    }

    const now = new Date().toISOString();
    const request = Object.freeze({
      id: this.createId(`clinical_${input.requestType}_request`),
      requestType: input.requestType,
      patientId: input.patientId,
      actorId: input.actorId,
      actorRole: this.optionalText(input.actorRole, 64),
      reason,
      status: "pending_review",
      legalRetentionOverride: Boolean(input.legalRetentionOverride),
      softDeleteEligible:
        typeof input.softDeleteEligible === "boolean"
          ? input.softDeleteEligible
          : input.requestType === "export",
      retentionPolicy: this.cloneRecord(input.retentionPolicy),
      reviewRequired: true,
      idempotencyKey,
      createdAt: now,
      updatedAt: now,
    });

    this.dataGovernanceRequests.set(request.id, request);
    this.persistDataGovernanceRequest(request);
    this.recordClinicalAccessLineage({
      actorId: request.actorId,
      actorRole: request.actorRole,
      action: `patient_${request.requestType}_requested`,
      source: "consultation_service",
      outcome: "allowed",
      patientId: request.patientId,
      accessReason: request.reason,
      metadata: {
        requestId: request.id,
        legalRetentionOverride: request.legalRetentionOverride,
      },
      idempotencyKey: idempotencyKey
        ? `data_governance_requested:${request.requestType}:${idempotencyKey}`
        : undefined,
    });

    return this.cloneDataGovernanceRequest(request);
  }

  listClinicalDataGovernanceRequests(
    patientId?: string,
  ): ReadonlyArray<ConsultationClinicalDataGovernanceRequest> {
    const requests = Array.from(this.dataGovernanceRequests.values())
      .filter((request) => !patientId || request.patientId === patientId)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

    return Object.freeze(
      requests.map((request) => this.cloneDataGovernanceRequest(request)),
    );
  }

  issueClinicalAttachmentAccessGrant(
    attachmentId: string,
    input: ConsultationClinicalAttachmentAccessGrantInput,
  ): ConsultationClinicalAttachmentAccessGrant {
    const attachment = this.requireClinicalAttachment(attachmentId);
    const idempotencyKey = this.optionalText(input.idempotencyKey, 180);
    const existing = idempotencyKey
      ? Array.from(this.attachmentAccessGrants.values()).find(
          (grant) =>
            grant.attachmentId === attachmentId &&
            grant.actorId === input.actorId &&
            grant.idempotencyKey === idempotencyKey,
        )
      : undefined;

    if (existing) {
      return this.cloneAttachmentAccessGrant(
        this.withComputedAttachmentAccessGrantStatus(existing),
      );
    }

    if (this.isClinicalAttachmentRestricted(attachment)) {
      throw new Error("Restricted clinical attachments cannot issue object access grants");
    }

    const now = new Date();
    const explicitExpiry = this.optionalIsoText(input.expiresAt);
    const boundedSeconds = this.boundedSignedUrlSeconds(input.expiresInSeconds);
    const expiresAt = explicitExpiry
      ? new Date(explicitExpiry).toISOString()
      : new Date(now.getTime() + boundedSeconds * 1000).toISOString();
    const grant = Object.freeze({
      id: this.createId("clinical_attachment_access"),
      attachmentId,
      consultationId: attachment.consultationId,
      patientId: attachment.patientId,
      professionalId: attachment.professionalId,
      actorId: input.actorId,
      actorRole: this.optionalText(input.actorRole, 64),
      source: this.optionalText(input.source, 180),
      accessReason:
        this.optionalText(input.accessReason, 1000) ||
        "clinical_attachment_access",
      emergencyOverride: Boolean(input.emergencyOverride),
      objectKey: attachment.objectKey,
      sha256: attachment.sha256,
      signedUrlExpiresAt: expiresAt,
      status: "active",
      idempotencyKey,
      createdAt: now.toISOString(),
    });

    const governedAttachment = Object.freeze({
      ...attachment,
      signedUrlIssuedAt: now.toISOString(),
      signedUrlExpiresAt: expiresAt,
      signedUrlPolicy: Object.freeze({
        accessGrantId: grant.id,
        actorId: grant.actorId,
        accessScope: attachment.accessScope,
        ttlSeconds: boundedSeconds,
        source: grant.source || "consultation_service",
      }),
      updatedAt: now.toISOString(),
    });
    this.clinicalAttachments.set(attachmentId, governedAttachment);
    this.persistClinicalAttachment(governedAttachment);
    this.attachmentAccessGrants.set(grant.id, grant);
    this.persistAttachmentAccessGrant(grant);
    this.recordClinicalAccessLineage({
      actorId: grant.actorId,
      actorRole: grant.actorRole,
      action: "clinical_attachment_object_access",
      source: grant.source || "consultation_service",
      outcome: "allowed",
      consultationId: grant.consultationId,
      patientId: grant.patientId,
      professionalId: grant.professionalId,
      attachmentId: grant.attachmentId,
      accessReason: grant.accessReason,
      emergencyOverride: grant.emergencyOverride,
      metadata: {
        attachmentAccessGrantId: grant.id,
        signedUrlExpiresAt: grant.signedUrlExpiresAt,
      },
      idempotencyKey: idempotencyKey
        ? `attachment_access:${attachmentId}:${input.actorId}:${idempotencyKey}`
        : undefined,
    });

    return this.cloneAttachmentAccessGrant(grant);
  }

  verifyClinicalAttachmentAccessGrant(grantId: string): boolean {
    const grant = this.attachmentAccessGrants.get(grantId);
    if (!grant) {
      return false;
    }
    const attachment = this.clinicalAttachments.get(grant.attachmentId);
    if (!attachment || this.isClinicalAttachmentRestricted(attachment)) {
      return false;
    }

    return this.withComputedAttachmentAccessGrantStatus(grant).status === "active";
  }

  listClinicalTimeline(
    consultationId?: string,
    patientId?: string,
  ): ReadonlyArray<ConsultationClinicalTimelineEvent> {
    const events = Array.from(this.timelineEvents.values())
      .filter((event) => !consultationId || event.consultationId === consultationId)
      .filter((event) => !patientId || event.patientId === patientId)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

    return Object.freeze(events.map((event) => this.cloneTimelineEvent(event)));
  }

  getPatientClinicalContinuity(
    patientId: string,
    professionalId?: string,
  ): ConsultationClinicalContinuitySummary {
    const matchesProfessional = (value?: string) =>
      !professionalId || value === professionalId;
    const consultations = Array.from(this.consultations.values())
      .filter((booking) => booking.patientId === patientId)
      .filter((booking) => matchesProfessional(booking.professionalId))
      .sort((left, right) => left.scheduledFor.localeCompare(right.scheduledFor));
    const prescriptions = Array.from(this.prescriptions.values())
      .filter((prescription) => prescription.patientId === patientId)
      .filter((prescription) => matchesProfessional(prescription.professionalId))
      .sort((left, right) => left.issuedAt.localeCompare(right.issuedAt));
    const labTestOrders = Array.from(this.labTestOrders.values())
      .filter((order) => order.patientId === patientId)
      .filter((order) => matchesProfessional(order.professionalId))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    const clinicalIntakes = Array.from(this.clinicalIntakes.values())
      .filter((intake) => intake.patientId === patientId)
      .filter((intake) => matchesProfessional(intake.professionalId))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    const clinicalNotes = Array.from(this.clinicalNotes.values())
      .filter((note) => note.patientId === patientId)
      .filter((note) => matchesProfessional(note.professionalId))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    const clinicalAttachments = Array.from(this.clinicalAttachments.values())
      .filter((attachment) => attachment.patientId === patientId)
      .filter((attachment) => matchesProfessional(attachment.professionalId))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    const crisisHandoffs = Array.from(this.crisisHandoffs.values())
      .filter((handoff) => handoff.patientId === patientId)
      .filter((handoff) => matchesProfessional(handoff.professionalId))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));
    const timeline = Array.from(this.timelineEvents.values())
      .filter((event) => event.patientId === patientId)
      .filter((event) => matchesProfessional(event.professionalId))
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt));

    return Object.freeze({
      patientId,
      professionalId,
      consultations: Object.freeze(consultations.map((booking) => this.cloneBooking(booking))),
      prescriptions: Object.freeze(
        prescriptions.map((prescription) => this.clonePrescription(prescription)),
      ),
      labTestOrders: Object.freeze(
        labTestOrders.map((order) => this.cloneLabTestOrder(order)),
      ),
      clinicalIntakes: Object.freeze(
        clinicalIntakes.map((intake) => this.cloneClinicalIntake(intake)),
      ),
      clinicalNotes: Object.freeze(
        clinicalNotes.map((note) => this.cloneClinicalNote(note)),
      ),
      clinicalAttachments: Object.freeze(
        clinicalAttachments.map((attachment) =>
          this.cloneClinicalAttachment(attachment),
        ),
      ),
      crisisHandoffs: Object.freeze(
        crisisHandoffs.map((handoff) => this.cloneCrisisHandoff(handoff)),
      ),
      timeline: Object.freeze(timeline.map((event) => this.cloneTimelineEvent(event))),
    });
  }

  getConsultation(consultationId: string): ConsultationBooking | undefined {
    const booking = this.consultations.get(consultationId);
    return booking ? this.cloneBooking(booking) : undefined;
  }

  listConsultations(patientId?: string): ReadonlyArray<ConsultationBooking> {
    const bookings = patientId
      ? Array.from(this.consultations.values()).filter(
          (booking) => booking.patientId === patientId,
        )
      : Array.from(this.consultations.values());

    return Object.freeze(bookings.map((booking) => this.cloneBooking(booking)));
  }

  suggestSpecialist(
    input: string | ProfessionalReviewTriageInput,
  ): ProfessionalReviewTriageResult {
    const triageInput =
      typeof input === "string" ? { symptom: input } : input || {};
    const symptom = this.optionalText(triageInput.symptom, 240) || "";
    const normalized = symptom.toLowerCase();
    const escalation = this.professionalReviewEscalation(triageInput);

    if (normalized.indexOf("preg") >= 0 || normalized.indexOf("womb") >= 0) {
      return Object.freeze({
        symptom,
        suggestedSpecialist: "Gynecologist",
        ...(escalation ? { escalation } : {}),
      });
    }

    if (normalized.indexOf("child") >= 0 || normalized.indexOf("baby") >= 0) {
      return Object.freeze({
        symptom,
        suggestedSpecialist: "Pediatrician",
        ...(escalation ? { escalation } : {}),
      });
    }

    return Object.freeze({
      symptom,
      suggestedSpecialist: "General Practitioner",
      ...(escalation ? { escalation } : {}),
    });
  }

  private transition(
    consultationId: string,
    nextStatus: ConsultationStatus,
    allowedFrom: ConsultationStatus[],
  ): ConsultationBooking {
    const booking = this.requireBooking(consultationId);

    if (allowedFrom.indexOf(booking.status) < 0) {
      throw new Error(
        `Cannot move consultation from ${booking.status} to ${nextStatus}`,
      );
    }

    const updated = this.saveBooking({
      ...booking,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
    this.recordClinicalTimelineEvent({
      consultationId: updated.id,
      patientId: updated.patientId,
      professionalId: updated.professionalId,
      eventType: `consultation_${nextStatus}`,
      actorId: updated.professionalId,
      actorRole: "provider",
      entityType: "consultation",
      entityId: updated.id,
      idempotencyKey: `consultation_${nextStatus}:${updated.id}`,
      payload: {
        previousStatus: booking.status,
        status: updated.status,
      },
    });
    return updated;
  }

  private requireBooking(consultationId: string): ConsultationBooking {
    const booking = this.consultations.get(consultationId);

    if (!booking) {
      throw new Error("Consultation booking not found");
    }

    return booking;
  }

  private requirePrescription(
    prescriptionId: string,
  ): ConsultationPrescription {
    const prescription = this.prescriptions.get(prescriptionId);

    if (!prescription) {
      throw new Error("Prescription not found");
    }

    return prescription;
  }

  private requireLabTestOrder(orderId: string): ConsultationLabTestOrder {
    const order = this.labTestOrders.get(orderId);

    if (!order) {
      throw new Error("Lab test order not found");
    }

    return order;
  }

  private requireClinicalAttachment(
    attachmentId: string,
  ): ConsultationClinicalAttachmentRecord {
    const attachment = this.clinicalAttachments.get(attachmentId);

    if (!attachment) {
      throw new Error("Clinical attachment not found");
    }

    return attachment;
  }

  private saveBooking(booking: ConsultationBooking): ConsultationBooking {
    const frozen = Object.freeze({ ...booking });

    this.consultations.set(booking.id, frozen);
    this.persistBooking(frozen);

    return this.cloneBooking(frozen);
  }

  private defaultAvailabilityDecision(
    professionalId: string,
    scheduledFor: string,
    durationMinutes: number,
  ): ProfessionalAvailabilityDecision {
    const start = new Date(scheduledFor);

    if (Number.isNaN(start.getTime())) {
      return Object.freeze({
        professionalId,
        available: false,
        startsAt: scheduledFor,
        endsAt: scheduledFor,
        reason: "invalid_start_time",
      });
    }

    return Object.freeze({
      professionalId,
      available: true,
      startsAt: start.toISOString(),
      endsAt: this.addMinutes(start, durationMinutes).toISOString(),
      reason: "professional_schedule_unpublished",
    });
  }

  private findConflictingBooking(
    professionalId: string,
    startsAt: string,
    durationMinutes: number,
    excludeConsultationId?: string,
  ): ConsultationBooking | undefined {
    const start = new Date(startsAt);
    const end = this.addMinutes(start, durationMinutes);

    return Array.from(this.consultations.values()).find((booking) => {
      if (
        booking.id === excludeConsultationId ||
        booking.professionalId !== professionalId
      ) {
        return false;
      }

      if (booking.status === "cancelled" || booking.status === "completed") {
        return false;
      }

      const bookingStart = new Date(booking.scheduledFor);
      const bookingEnd = new Date(booking.endsAt);

      return (
        start.getTime() < bookingEnd.getTime() &&
        end.getTime() > bookingStart.getTime()
      );
    });
  }

  private findConflictingHold(
    professionalId: string,
    startsAt: string,
    durationMinutes: number,
    excludeHoldId?: string,
  ): ConsultationSlotHold | undefined {
    this.expireStaleHolds();
    const start = new Date(startsAt);
    const end = this.addMinutes(start, durationMinutes);

    return Array.from(this.slotHolds.values()).find((hold) => {
      if (
        hold.id === excludeHoldId ||
        hold.professionalId !== professionalId ||
        hold.status !== "held"
      ) {
        return false;
      }

      const holdStart = new Date(hold.startsAt);
      const holdEnd = new Date(hold.endsAt);

      return (
        start.getTime() < holdEnd.getTime() &&
        end.getTime() > holdStart.getTime()
      );
    });
  }

  private requireHold(holdId: string): ConsultationSlotHold {
    const hold = this.slotHolds.get(holdId);

    if (!hold) {
      throw new Error("Consultation slot hold not found");
    }

    return hold;
  }

  private requireActiveHold(holdId: string): ConsultationSlotHold {
    this.expireStaleHolds();
    const hold = this.requireHold(holdId);

    if (hold.status !== "held") {
      throw new Error(`Consultation slot hold is ${hold.status}`);
    }

    if (new Date(hold.expiresAt).getTime() <= Date.now()) {
      const expired = this.cloneHold({
        ...hold,
        status: "expired",
        updatedAt: new Date().toISOString(),
      });
      this.slotHolds.set(hold.id, expired);
      this.persistSlotHold(expired);
      throw new Error("Consultation slot hold has expired");
    }

    return hold;
  }

  private expireStaleHolds(): void {
    const now = Date.now();
    for (const hold of this.slotHolds.values()) {
      if (hold.status === "held" && new Date(hold.expiresAt).getTime() <= now) {
        const expired = this.cloneHold({
          ...hold,
          status: "expired",
          updatedAt: new Date().toISOString(),
        });
        this.slotHolds.set(hold.id, expired);
        this.persistSlotHold(expired);
      }
    }
  }

  private persistSlotHold(hold: ConsultationSlotHold): void {
    const persistence = this.marketplacePersistence?.persistSlotHold(hold);
    this.trackPersistence(persistence, "slot_hold_persistence_failed");
  }

  private persistBooking(booking: ConsultationBooking): void {
    const professional = this.professionals?.getProfessional(booking.professionalId);
    const persistence = this.marketplacePersistence?.persistConsultationBooking?.(
      booking,
      professional,
    );
    this.trackPersistence(persistence, "consultation_persistence_failed");
  }

  private persistPrescription(prescription: ConsultationPrescription): void {
    if (this.activeClinicalPersistenceBundle) {
      this.activeClinicalPersistenceBundle.prescriptions.push(prescription);
      return;
    }

    const persistence =
      this.marketplacePersistence?.persistConsultationPrescription?.(
        prescription,
      );
    this.trackPersistence(persistence, "prescription_persistence_failed");
  }

  private persistLabTestOrder(order: ConsultationLabTestOrder): void {
    if (this.activeClinicalPersistenceBundle) {
      this.activeClinicalPersistenceBundle.labTestOrders.push(order);
      return;
    }

    const persistence =
      this.marketplacePersistence?.persistConsultationLabTestOrder?.(order);
    this.trackPersistence(persistence, "lab_test_order_persistence_failed");
  }

  private persistClinicalIntake(
    intake: ConsultationClinicalIntakeRecord,
  ): void {
    if (this.activeClinicalPersistenceBundle) {
      this.activeClinicalPersistenceBundle.clinicalIntakes.push(intake);
      return;
    }

    const persistence =
      this.marketplacePersistence?.persistConsultationClinicalIntake?.(intake);
    this.trackPersistence(persistence, "clinical_intake_persistence_failed");
  }

  private persistClinicalNote(note: ConsultationClinicalNoteRecord): void {
    if (this.activeClinicalPersistenceBundle) {
      this.activeClinicalPersistenceBundle.clinicalNotes.push(note);
      return;
    }

    const persistence =
      this.marketplacePersistence?.persistConsultationClinicalNote?.(note);
    this.trackPersistence(persistence, "clinical_note_persistence_failed");
  }

  private persistClinicalAttachment(
    attachment: ConsultationClinicalAttachmentRecord,
  ): void {
    if (this.activeClinicalPersistenceBundle) {
      this.activeClinicalPersistenceBundle.clinicalAttachments.push(attachment);
      return;
    }

    const persistence =
      this.marketplacePersistence?.persistConsultationClinicalAttachment?.(
        attachment,
      );
    this.trackPersistence(persistence, "clinical_attachment_persistence_failed");
  }

  private persistCrisisHandoff(
    handoff: ConsultationCrisisHandoffRecord,
  ): void {
    if (this.activeClinicalPersistenceBundle) {
      this.activeClinicalPersistenceBundle.crisisHandoffs.push(handoff);
      return;
    }

    const persistence =
      this.marketplacePersistence?.persistConsultationCrisisHandoff?.(handoff);
    this.trackPersistence(persistence, "crisis_handoff_persistence_failed");
  }

  private persistClinicalAccessEvent(
    event: ConsultationClinicalAccessLineageEvent,
  ): void {
    const persistence =
      this.marketplacePersistence?.persistConsultationClinicalAccessEvent?.(
        event,
      );
    this.trackPersistence(persistence, "clinical_access_persistence_failed");
  }

  private persistEmergencyAccessGrant(
    grant: ConsultationClinicalEmergencyAccessGrant,
  ): void {
    const persistence =
      this.marketplacePersistence?.persistConsultationClinicalEmergencyAccessGrant?.(
        grant,
      );
    this.trackPersistence(
      persistence,
      "clinical_emergency_access_persistence_failed",
    );
  }

  private persistDataGovernanceRequest(
    request: ConsultationClinicalDataGovernanceRequest,
  ): void {
    const persistence =
      this.marketplacePersistence?.persistConsultationClinicalDataGovernanceRequest?.(
        request,
      );
    this.trackPersistence(
      persistence,
      "clinical_data_governance_persistence_failed",
    );
  }

  private persistAttachmentAccessGrant(
    grant: ConsultationClinicalAttachmentAccessGrant,
  ): void {
    const persistence =
      this.marketplacePersistence?.persistConsultationClinicalAttachmentAccessGrant?.(
        grant,
      );
    this.trackPersistence(
      persistence,
      "clinical_attachment_access_persistence_failed",
    );
  }

  private persistClinicalTimelineEvent(
    event: ConsultationClinicalTimelineEvent,
  ): void {
    if (this.activeClinicalPersistenceBundle) {
      this.activeClinicalPersistenceBundle.timelineEvents.push(event);
      return;
    }

    const persistence =
      this.marketplacePersistence?.persistConsultationClinicalTimelineEvent?.(
        event,
      );
    this.trackPersistence(persistence, "clinical_timeline_persistence_failed");
  }

  private trackPersistence(
    persistence: Promise<unknown> | undefined,
    warning: string,
  ): void {
    if (!persistence) {
      return;
    }

    let tracked: Promise<unknown>;
    tracked = persistence
      .catch((error) => {
        const reason =
          error instanceof Error && error.message
            ? `${warning}:${error.message}`
            : warning;
        this.persistenceWarnings.push(reason);
        logRuntimeEvent({
          level: "error",
          event: "clinical_continuity.persistence_failed",
          metadata: {
            warning,
            reason,
            pendingPersistenceCount: this.pendingPersistence.size,
          },
          error,
        });
      })
      .finally(() => this.pendingPersistence.delete(tracked));
    this.pendingPersistence.add(tracked);
  }

  private async assertNoNewClinicalPersistenceWarnings(
    previousWarningCount: number,
    message: string,
  ): Promise<void> {
    await this.flushClinicalPersistence();
    if (this.persistenceWarnings.length > previousWarningCount) {
      throw new Error(message);
    }
  }

  private async persistBundledClinicalAction<T>(
    action: () => T,
    warning: string,
  ): Promise<T> {
    const warningCount = this.persistenceWarnings.length;
    const parentBundle = this.activeClinicalPersistenceBundle;
    const bundle = {
      prescriptions: [] as ConsultationPrescription[],
      labTestOrders: [] as ConsultationLabTestOrder[],
      clinicalIntakes: [] as ConsultationClinicalIntakeRecord[],
      clinicalNotes: [] as ConsultationClinicalNoteRecord[],
      clinicalAttachments: [] as ConsultationClinicalAttachmentRecord[],
      crisisHandoffs: [] as ConsultationCrisisHandoffRecord[],
      timelineEvents: [] as ConsultationClinicalTimelineEvent[],
      auditEvents: [] as AuditEvent[],
    };
    this.activeClinicalPersistenceBundle = bundle;

    let result: T;
    try {
      result = action();
    } finally {
      this.activeClinicalPersistenceBundle = parentBundle;
    }

    if (parentBundle) {
      parentBundle.prescriptions.push(...bundle.prescriptions);
      parentBundle.labTestOrders.push(...bundle.labTestOrders);
      parentBundle.clinicalIntakes.push(...bundle.clinicalIntakes);
      parentBundle.clinicalNotes.push(...bundle.clinicalNotes);
      parentBundle.clinicalAttachments.push(...bundle.clinicalAttachments);
      parentBundle.crisisHandoffs.push(...bundle.crisisHandoffs);
      parentBundle.timelineEvents.push(...bundle.timelineEvents);
      parentBundle.auditEvents.push(...bundle.auditEvents);
      return result;
    }

    if (this.hasClinicalPersistenceBundleRows(bundle)) {
      const persistence =
        this.marketplacePersistence?.persistClinicalContinuityBundle?.(
          Object.freeze({
            prescriptions: Object.freeze([...bundle.prescriptions]),
            labTestOrders: Object.freeze([...bundle.labTestOrders]),
            clinicalIntakes: Object.freeze([...bundle.clinicalIntakes]),
            clinicalNotes: Object.freeze([...bundle.clinicalNotes]),
            clinicalAttachments: Object.freeze([
              ...bundle.clinicalAttachments,
            ]),
            crisisHandoffs: Object.freeze([...bundle.crisisHandoffs]),
            timelineEvents: Object.freeze([...bundle.timelineEvents]),
            auditEvents: Object.freeze([...bundle.auditEvents]),
          }),
        );
      this.trackPersistence(persistence, warning);
    }

    try {
      await this.assertNoNewClinicalPersistenceWarnings(warningCount, warning);
    } catch (error) {
      logRuntimeEvent({
        level: "error",
        event: "clinical_continuity.bundle_failed",
        metadata: {
          warning,
          previousWarningCount: warningCount,
          warningCount: this.persistenceWarnings.length,
          warnings: this.persistenceWarnings.slice(warningCount),
        },
        error,
      });
      throw error;
    }
    return result;
  }

  private hasClinicalPersistenceBundleRows(bundle: {
    readonly prescriptions: ReadonlyArray<ConsultationPrescription>;
    readonly labTestOrders: ReadonlyArray<ConsultationLabTestOrder>;
    readonly clinicalIntakes: ReadonlyArray<ConsultationClinicalIntakeRecord>;
    readonly clinicalNotes: ReadonlyArray<ConsultationClinicalNoteRecord>;
    readonly clinicalAttachments: ReadonlyArray<ConsultationClinicalAttachmentRecord>;
    readonly crisisHandoffs: ReadonlyArray<ConsultationCrisisHandoffRecord>;
    readonly timelineEvents: ReadonlyArray<ConsultationClinicalTimelineEvent>;
    readonly auditEvents: ReadonlyArray<AuditEvent>;
  }): boolean {
    return (
      bundle.prescriptions.length > 0 ||
      bundle.labTestOrders.length > 0 ||
      bundle.clinicalIntakes.length > 0 ||
      bundle.clinicalNotes.length > 0 ||
      bundle.clinicalAttachments.length > 0 ||
      bundle.crisisHandoffs.length > 0 ||
      bundle.timelineEvents.length > 0 ||
      bundle.auditEvents.length > 0
    );
  }

  private createCrisisHandoffFromIntake(
    intake: ConsultationClinicalIntakeRecord,
  ): ConsultationCrisisHandoffRecord | undefined {
    const signals = this.detectCrisisSignals({
      symptomSummary: intake.symptomSummary,
      answers: intake.answers,
      triageMetadata: intake.triageMetadata,
      escalationRecommendation: intake.escalationRecommendation,
      routingLogic: intake.routingLogic,
    });

    if (signals.length === 0) {
      return undefined;
    }

    return this.createCrisisHandoff({
      consultationId: intake.consultationId,
      patientId: intake.patientId,
      professionalId: intake.professionalId,
      sourceType: "clinical_intake",
      sourceId: intake.id,
      status: "handoff_created",
      severity: "review_required",
      detectedSignals: signals,
      actorId: intake.actorId,
      actorRole: intake.actorRole,
      handoffMetadata: {
        reviewRequired: true,
        trigger: "user_supplied_crisis_signal",
      },
      idempotencyKey: `clinical_intake:${intake.id}`,
    });
  }

  private detectCrisisSignals(
    input: Readonly<Record<string, unknown>>,
  ): ConsultationCrisisDetectedSignal[] {
    const text = this.flattenCrisisText(input).toLowerCase();
    const signals: ConsultationCrisisDetectedSignal[] = [];
    const patterns: Array<[string, RegExp]> = [
      ["self_harm_language", /\b(suicidal|self[-\s]?harm|kill myself|harm myself|end my life)\b/],
      ["emergency_symptoms", /\b(chest pain|trouble breathing|severe bleeding|stroke|seizure|overdose)\b/],
      ["violence_or_abuse", /\b(being abused|domestic violence|unsafe at home|hurt by someone)\b/],
      ["pregnancy_urgent_language", /\b(pregnan\w*).*(heavy bleeding|vision changes|severe headache)\b/],
    ];

    for (const [type, pattern] of patterns) {
      const match = text.match(pattern);
      if (match) {
        signals.push({ type, source: "keyword", matched: match[0] });
      }
    }

    if (this.hasCrisisFlag(input)) {
      signals.push({ type: "user_flagged_crisis", source: "metadata" });
    }

    return this.uniqueSignals(signals);
  }

  private flattenCrisisText(value: unknown): string {
    if (value === undefined || value === null) {
      return "";
    }
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
      return String(value);
    }
    if (Array.isArray(value)) {
      return value.map((item) => this.flattenCrisisText(item)).join(" ");
    }
    if (typeof value === "object") {
      return Object.entries(value as Record<string, unknown>)
        .map(([key, item]) => `${key} ${this.flattenCrisisText(item)}`)
        .join(" ");
    }
    return "";
  }

  private hasCrisisFlag(value: unknown): boolean {
    if (!value || typeof value !== "object") {
      return false;
    }

    const record = value as Record<string, unknown>;
    return Object.entries(record).some(([key, item]) => {
      const normalizedKey = key.toLowerCase();
      if (
        ["crisis", "crisisflag", "crisis_flag", "emergency", "selfharm"].includes(
          normalizedKey,
        ) &&
        item === true
      ) {
        return true;
      }
      if (typeof item === "object" && item !== null) {
        return this.hasCrisisFlag(item);
      }
      return false;
    });
  }

  private uniqueSignals(
    signals: ReadonlyArray<ConsultationCrisisDetectedSignal>,
  ): ConsultationCrisisDetectedSignal[] {
    const seen = new Set<string>();
    const unique: ConsultationCrisisDetectedSignal[] = [];
    for (const signal of signals) {
      const key = `${signal.type}:${signal.source}:${signal.matched || ""}`;
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(signal);
      }
    }
    return unique;
  }

  private normalizeCrisisSignals(
    signals?: ReadonlyArray<ConsultationCrisisDetectedSignal>,
  ): ConsultationCrisisDetectedSignal[] {
    return this.uniqueSignals(
      (signals || []).map((signal) => ({
        type: this.optionalText(signal.type, 64) || "crisis_signal",
        source: this.optionalText(signal.source, 64) || "metadata",
        matched: this.optionalText(signal.matched, 120),
      })),
    );
  }

  private normalizeCrisisStatus(status: unknown): CrisisHandoffStatus {
    if (isCrisisHandoffStatus(status)) {
      return status;
    }
    throw new Error("Unsupported crisis handoff status");
  }

  private initialCrisisStatusHistory(
    status: CrisisHandoffStatus,
    at: string,
  ): ReadonlyArray<Readonly<Record<string, unknown>>> {
    const sequence: CrisisHandoffStatus[] = [
      "detected",
      "review_required",
      "handoff_created",
    ];
    const index = sequence.indexOf(status);
    const statuses = index >= 0 ? sequence.slice(0, index + 1) : [status];
    return Object.freeze(statuses.map((item) => ({ status: item, at })));
  }

  private crisisStatusHistory(
    handoff: ConsultationCrisisHandoffRecord,
  ): ReadonlyArray<Readonly<Record<string, unknown>>> {
    const lifecycle = (handoff.handoffMetadata as any)?.lifecycle;
    return Array.isArray(lifecycle) ? lifecycle : [];
  }

  private assertCrisisStatusTransition(
    current: CrisisHandoffStatus,
    next: CrisisHandoffStatus,
  ): void {
    if (current === next) {
      return;
    }

    const allowed: Record<CrisisHandoffStatus, CrisisHandoffStatus[]> = {
      detected: ["review_required", "dismissed"],
      review_required: ["handoff_created", "escalated", "dismissed"],
      handoff_created: ["assigned", "acknowledged", "escalated", "resolved", "dismissed"],
      assigned: ["acknowledged", "escalated", "resolved", "dismissed"],
      acknowledged: ["escalated", "resolved", "dismissed"],
      escalated: ["acknowledged", "resolved", "dismissed"],
      resolved: [],
      dismissed: [],
    };

    if (!allowed[current].includes(next)) {
      throw new Error(`Cannot move crisis handoff from ${current} to ${next}`);
    }
  }

  private requireCrisisHandoff(
    handoffId: string,
  ): ConsultationCrisisHandoffRecord {
    const handoff = this.crisisHandoffs.get(handoffId);
    if (!handoff) {
      throw new Error("Crisis handoff was not found");
    }
    return handoff;
  }

  private recordCrisisHandoffTimeline(
    handoff: ConsultationCrisisHandoffRecord,
    eventStatus: string,
    input: {
      readonly actorId?: string;
      readonly actorRole?: string;
      readonly idempotencyKey?: string;
    } = {},
  ): void {
    if (!handoff.consultationId) {
      return;
    }

    this.recordClinicalTimelineEvent({
      consultationId: handoff.consultationId,
      patientId: handoff.patientId,
      professionalId: handoff.professionalId,
      eventType: `crisis_handoff_${eventStatus}`,
      actorId: input.actorId,
      actorRole: input.actorRole,
      entityType: "crisis_handoff",
      entityId: handoff.id,
      idempotencyKey: input.idempotencyKey
        ? `crisis_handoff_status:${handoff.id}:${input.idempotencyKey}`
        : undefined,
      payload: {
        handoffId: handoff.id,
        status: handoff.status,
        severity: handoff.severity,
        sourceType: handoff.sourceType,
        sourceId: handoff.sourceId,
        signalTypes: handoff.detectedSignals.map((signal) => signal.type),
        reviewRequired: ["detected", "review_required", "handoff_created", "assigned", "acknowledged", "escalated"].includes(
          handoff.status,
        ),
        nonDiagnostic: true,
      },
    });
  }

  private recordClinicalTimelineEvent(input: {
    readonly consultationId: string;
    readonly patientId: string;
    readonly professionalId?: string;
    readonly eventType: string;
    readonly actorId?: string;
    readonly actorRole?: string;
    readonly entityType?: string;
    readonly entityId?: string;
    readonly payload?: Readonly<Record<string, unknown>>;
    readonly idempotencyKey?: string;
  }): ConsultationClinicalTimelineEvent {
    const existing = input.idempotencyKey
      ? Array.from(this.timelineEvents.values()).find(
          (event) =>
            event.consultationId === input.consultationId &&
            event.idempotencyKey === input.idempotencyKey,
        )
      : undefined;

    if (existing) {
      return this.cloneTimelineEvent(existing);
    }

    const event = Object.freeze({
      id: this.createId("clinical_timeline"),
      consultationId: input.consultationId,
      patientId: input.patientId,
      professionalId: input.professionalId,
      eventType: input.eventType,
      actorId: input.actorId,
      actorRole: input.actorRole,
      entityType: input.entityType,
      entityId: input.entityId,
      payload: this.cloneRecord(input.payload),
      idempotencyKey: input.idempotencyKey,
      createdAt: new Date().toISOString(),
    });

    this.timelineEvents.set(event.id, event);
    this.persistClinicalTimelineEvent(event);
    this.auditClinicalTimelineEvent(event);
    this.publishConsultationRealtime(event);
    return this.cloneTimelineEvent(event);
  }

  private publishConsultationRealtime(
    event: ConsultationClinicalTimelineEvent,
  ): void {
    try {
      this.realtime?.publish({
        domain: "consultation",
        event: event.eventType,
        userIds: [
          event.patientId,
          event.professionalId,
          event.actorId,
        ].filter((id): id is string => Boolean(id)),
        aggregateType: "consultation",
        aggregateId: event.consultationId,
        idempotencyKey: event.idempotencyKey || event.id,
        correlationId: event.id,
        payload: {
          consultationId: event.consultationId,
          timelineEvent: this.cloneTimelineEvent(event),
        },
      });
    } catch {
      // Consultation REST/timeline state remains authoritative if realtime fails.
    }
  }

  private auditClinicalTimelineEvent(
    event: ConsultationClinicalTimelineEvent,
  ): void {
    if (this.activeClinicalPersistenceBundle) {
      this.activeClinicalPersistenceBundle.auditEvents.push(
        this.clinicalAuditEvent(event),
      );
      return;
    }

    const auditEvent = this.clinicalAuditEventPayload(event);
    const durable = this.audit?.logDurable?.(auditEvent);
    if (durable) {
      this.trackPersistence(durable, "clinical_audit_persistence_failed");
      return;
    }
    this.audit?.log?.(auditEvent);
  }

  private clinicalAuditEvent(event: ConsultationClinicalTimelineEvent): AuditEvent {
    return Object.freeze({
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      ...this.clinicalAuditEventPayload(event),
    });
  }

  private clinicalAuditEventPayload(
    event: ConsultationClinicalTimelineEvent,
  ): Omit<AuditEvent, "id" | "createdAt"> {
    return {
      actorId: event.actorId,
      action: event.eventType,
      entityType: event.entityType || "consultation",
      entityId: event.entityId || event.consultationId,
      metadata: {
        consultationId: event.consultationId,
        patientId: event.patientId,
        professionalId: event.professionalId,
        actorRole: event.actorRole,
        clinicalTimelineEventId: event.id,
        ...(event.payload || {}),
      },
    };
  }

  private defaultDeliveryTypeForMode(
    mode: ConsultationMode,
  ): ConsultationDeliveryType {
    return mode === "in_person" ? "facility" : "remote";
  }

  private normalizePrescriptionStatus(
    status: unknown,
  ): PrescriptionStatus | undefined {
    return isPrescriptionLifecycleStatus(status) ? status : undefined;
  }

  private initialPrescriptionReviewLineage(
    input: PrescriptionInput,
    status: PrescriptionStatus,
    now: string,
  ): ClinicalReviewLineage | undefined {
    const actorId = this.optionalText(input.actorId, 180);
    const reviewerId = this.optionalText(input.reviewerId, 180);
    const reviewNotes = this.optionalText(input.reviewNotes, 2000);
    const reason = this.optionalText(input.reviewReason || input.accessReason, 1000);
    if (
      ![
        "review_requested",
        "clinician_review",
        "revision_requested",
        "approved",
        "rejected",
      ].includes(status) &&
      !reviewNotes &&
      !reason
    ) {
      return undefined;
    }

    return Object.freeze({
      requestedById:
        status === "review_requested" || status === "clinician_review"
          ? actorId
          : undefined,
      requestedAt:
        status === "review_requested" || status === "clinician_review"
          ? now
          : undefined,
      reviewedById:
        status === "approved" ||
        status === "rejected" ||
        status === "revision_requested"
          ? reviewerId || actorId
          : undefined,
      reviewedAt:
        status === "approved" ||
        status === "rejected" ||
        status === "revision_requested"
          ? now
          : undefined,
      reviewStatus:
        status === "approved"
          ? "approved"
          : status === "rejected"
            ? "rejected"
            : status === "revision_requested"
              ? "revision_requested"
              : "pending",
      reviewNotes,
      overrideReason: reason,
    });
  }

  private nextPrescriptionReviewLineage(
    prescription: ConsultationPrescription,
    status: PrescriptionStatus,
    input: {
      readonly actorId?: string;
      readonly actorRole?: string;
      readonly reason?: string;
      readonly reviewNotes?: string;
      readonly now: string;
    },
  ): ClinicalReviewLineage | undefined {
    const existing = this.cloneRecord(
      prescription.reviewLineage as Readonly<Record<string, unknown>> | undefined,
    );
    const reviewStatus =
      status === "approved"
        ? "approved"
        : status === "rejected"
          ? "rejected"
          : status === "revision_requested"
            ? "revision_requested"
            : status === "review_requested" || status === "clinician_review"
              ? "pending"
              : existing?.reviewStatus;

    return Object.freeze({
      ...(existing || {}),
      requestedById:
        status === "review_requested"
          ? input.actorId
          : (existing?.requestedById as string | undefined),
      requestedAt:
        status === "review_requested"
          ? input.now
          : (existing?.requestedAt as string | undefined),
      reviewedById:
        status === "approved" ||
        status === "rejected" ||
        status === "revision_requested"
          ? input.actorId
          : (existing?.reviewedById as string | undefined),
      reviewedAt:
        status === "approved" ||
        status === "rejected" ||
        status === "revision_requested"
          ? input.now
          : (existing?.reviewedAt as string | undefined),
      reviewStatus: reviewStatus as ClinicalReviewLineage["reviewStatus"],
      reviewNotes:
        input.reviewNotes || (existing?.reviewNotes as string | undefined),
      overrideReason:
        input.reason || (existing?.overrideReason as string | undefined),
    });
  }

  private inputPrescriptionPharmacyId(
    input: Pick<PrescriptionInput, "pharmacyId" | "pharmacyFulfillment">,
  ): string | undefined {
    const fulfillment = this.cloneRecord(input.pharmacyFulfillment);
    return (
      this.optionalText(input.pharmacyId, 180) ||
      this.optionalText(fulfillment?.pharmacyId, 180)
    );
  }

  private async validatedPrescriptionPharmacyAssignment(
    input: Pick<
      PrescriptionInput,
      | "pharmacyId"
      | "pharmacyFulfillment"
      | "actorId"
      | "actorRole"
      | "reviewerId"
      | "reviewerRole"
      | "reviewReason"
      | "accessReason"
    >,
  ): Promise<
    | {
        readonly pharmacyId: string;
        readonly pharmacyFulfillment: Readonly<Record<string, unknown>>;
        readonly pharmacyValidationLineage: Readonly<Record<string, unknown>>;
      }
    | undefined
  > {
    const pharmacyId = this.inputPrescriptionPharmacyId(input);
    if (!pharmacyId) {
      return undefined;
    }

    const fulfillment = this.cloneRecord(input.pharmacyFulfillment) || {};
    const records =
      (await this.marketplacePersistence
        ?.listPharmacyLegitimacyRecords?.()
        .catch(() => [])) || [];
    const matchingRecords = records.filter(
      (record: any) => record.id === pharmacyId || record.pharmacyId === pharmacyId,
    );
    const approved = matchingRecords.find((record: any) =>
      this.isApprovedPrescriptionPharmacyRecord(record),
    );

    if (approved) {
      const validationLineage = Object.freeze({
        mode: "approved_pharmacy_legitimacy",
        pharmacyId: approved.pharmacyId,
        pharmacyVerificationRecordId: approved.id,
        verificationStatus: approved.verificationStatus,
        fulfillmentStatus: approved.fulfillmentStatus,
        approvedAt: approved.approvedAt,
        expiresAt: approved.expiresAt,
        validatedAt: new Date().toISOString(),
      });
      return Object.freeze({
        pharmacyId: approved.pharmacyId,
        pharmacyFulfillment: Object.freeze({
          ...fulfillment,
          pharmacyId: approved.pharmacyId,
          verificationRecordId: approved.id,
          validationLineage,
        }),
        pharmacyValidationLineage: validationLineage,
      });
    }

    if (matchingRecords.length > 0) {
      throw new Error(
        "Prescription pharmacy assignment failed closed because the pharmacy legitimacy record is not approved for fulfillment",
      );
    }

    const override = this.prescriptionPharmacyReviewerOverride(input);
    if (!override) {
      throw new Error(PRESCRIPTION_PHARMACY_VALIDATION_GATE);
    }

    const validationLineage = Object.freeze({
      mode: "reviewer_override",
      pharmacyId,
      reviewerId: override.reviewerId,
      reviewerRole: override.reviewerRole,
      overrideReason: override.reason,
      validatedAt: new Date().toISOString(),
    });
    return Object.freeze({
      pharmacyId,
      pharmacyFulfillment: Object.freeze({
        ...fulfillment,
        pharmacyId,
        validationLineage,
      }),
      pharmacyValidationLineage: validationLineage,
    });
  }

  private isApprovedPrescriptionPharmacyRecord(record: any): boolean {
    if (!record) {
      return false;
    }
    if (record.status !== "approved" || record.verificationStatus !== "approved") {
      return false;
    }
    if (
      record.suspendedAt ||
      record.revokedAt ||
      record.invalidatedAt ||
      record.fulfillmentStatus === "suspended" ||
      record.fulfillmentStatus === "restricted"
    ) {
      return false;
    }
    if (record.expiresAt && this.isIsoAtOrBefore(record.expiresAt)) {
      return false;
    }
    return true;
  }

  private prescriptionPharmacyReviewerOverride(
    input: Pick<
      PrescriptionInput,
      | "pharmacyFulfillment"
      | "actorId"
      | "actorRole"
      | "reviewerId"
      | "reviewerRole"
      | "reviewReason"
      | "accessReason"
    >,
  ):
    | {
        readonly reviewerId: string;
        readonly reviewerRole?: string;
        readonly reason: string;
      }
    | undefined {
    const fulfillment = this.cloneRecord(input.pharmacyFulfillment);
    const override = this.cloneRecord(
      fulfillment?.reviewerOverride as Readonly<Record<string, unknown>> | undefined,
    );
    const reviewerId =
      this.optionalText(input.reviewerId, 180) ||
      this.optionalText(override?.reviewerId, 180) ||
      this.optionalText(input.actorId, 180);
    const reason =
      this.optionalText(input.reviewReason || input.accessReason, 1000) ||
      this.optionalText(override?.reason, 1000) ||
      this.optionalText(override?.overrideReason, 1000);
    if (!reviewerId || !reason) {
      return undefined;
    }

    return Object.freeze({
      reviewerId,
      reviewerRole:
        this.optionalText(input.reviewerRole, 64) ||
        this.optionalText(override?.reviewerRole, 64) ||
        this.optionalText(input.actorRole, 64),
      reason,
    });
  }

  private normalizeHoldExpiry(value?: number): number {
    if (!value || !Number.isFinite(value) || value < 1) {
      return 10;
    }

    return Math.min(Math.round(value), 30);
  }

  private normalizePrescriptionItems(
    items?: ReadonlyArray<PrescriptionItemInput>,
  ): PrescriptionItem[] {
    const normalized = (items || [])
      .map((item) => ({
        medicineName: (item.medicineName || "").trim(),
        dosage: item.dosage,
        frequency: item.frequency,
        duration: item.duration,
        quantity: item.quantity,
        instructions: item.instructions,
      }))
      .filter((item) => item.medicineName.length > 0);

    if (normalized.length === 0) {
      throw new Error("At least one prescription item is required");
    }

    return normalized;
  }

  private normalizeTestNames(tests?: ReadonlyArray<string>): string[] {
    const normalized = Array.from(
      new Set(
        (tests || [])
          .map((test) => test.trim())
          .filter((test) => test.length > 0),
      ),
    );

    if (normalized.length === 0) {
      throw new Error("At least one lab test is required");
    }

    return normalized;
  }

  private normalizeLabLifecycleUpdate(
    status: LabTestOrderStatus | LabTestOrderLifecycleUpdateInput,
    reason?: string,
  ): LabTestOrderLifecycleUpdateInput {
    const input =
      typeof status === "string" ? { status, reason } : { ...status };

    if (!isLabTestOrderLifecycleStatus(input.status)) {
      throw new Error("Invalid lab test order lifecycle status");
    }

    return Object.freeze({
      ...input,
      reason: this.optionalText(input.reason, 500),
      labId: this.optionalText(input.labId, 180),
      resultSummary: this.optionalText(input.resultSummary, 2000),
      reviewedById: this.optionalText(input.reviewedById, 180),
      reviewedByRole: this.optionalText(input.reviewedByRole, 64),
      reviewNotes: this.optionalText(input.reviewNotes, 2000),
      escalationReason: this.optionalText(input.escalationReason, 1000),
      actorId: this.optionalText(input.actorId, 180),
      actorRole: this.optionalText(input.actorRole, 64),
      resultMetadata: this.cloneRecord(input.resultMetadata),
      metadata: this.cloneRecord(input.metadata),
    });
  }

  private requireApprovedLabForTests(
    labId: string,
    tests: ReadonlyArray<string>,
  ): LabDirectoryRecord {
    if (!this.labDirectory) {
      throw new Error("Lab assignment requires an approved lab directory record");
    }

    try {
      return this.labDirectory.requireApprovedLabForTests(labId, tests);
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "Approved lab does not support every ordered test"
      ) {
        throw error;
      }
      throw new Error("Lab assignment requires an approved lab directory record");
    }
  }

  private assertLabLifecycleTransition(
    order: ConsultationLabTestOrder,
    input: LabTestOrderLifecycleUpdateInput,
  ): void {
    const nextStatus = input.status;
    const allowed: Record<LabTestOrderStatus, ReadonlyArray<LabTestOrderStatus>> = {
      ordered: ["assigned", "sample_collected", "cancelled"],
      assigned: ["sample_collected", "processing", "cancelled"],
      sample_collected: ["processing", "cancelled"],
      processing: ["result_ingested", "cancelled"],
      result_ingested: [
        "clinician_review",
        "released_to_patient",
        "abnormal_escalated",
        "cancelled",
      ],
      clinician_review: ["released_to_patient", "abnormal_escalated", "cancelled"],
      released_to_patient: [],
      abnormal_escalated: ["clinician_review", "released_to_patient", "cancelled"],
      cancelled: [],
    };

    if (!allowed[order.status].includes(nextStatus)) {
      throw new Error(`Cannot move lab test order from ${order.status} to ${nextStatus}`);
    }

    if (nextStatus === "assigned" && !input.labId) {
      throw new Error("Lab assignment requires a labId");
    }
    if (nextStatus === "processing" && !order.labId && !input.labId) {
      throw new Error("Lab processing requires an approved assigned lab");
    }
    if (nextStatus === "result_ingested" && !input.resultMetadata && !input.resultSummary) {
      throw new Error("Lab result ingestion requires result metadata or summary");
    }
    if (
      nextStatus === "released_to_patient" &&
      order.reviewLineage?.reviewStatus !== "approved" &&
      input.reviewStatus !== "approved"
    ) {
      throw new Error("Lab results require clinician review approval before patient release");
    }
    if (
      nextStatus === "abnormal_escalated" &&
      !input.abnormalResult &&
      !order.reviewLineage?.abnormalResult
    ) {
      throw new Error("Abnormal lab escalation requires abnormal-result metadata");
    }
  }

  private nextLabReviewLineage(
    order: ConsultationLabTestOrder,
    input: LabTestOrderLifecycleUpdateInput,
    now: string,
    actorId: string,
  ): ClinicalReviewLineage | undefined {
    const existing = order.reviewLineage || {};
    if (
      input.status !== "result_ingested" &&
      input.status !== "clinician_review" &&
      input.status !== "released_to_patient" &&
      input.status !== "abnormal_escalated"
    ) {
      return order.reviewLineage;
    }

    const reviewStatus =
      input.reviewStatus ||
      (input.status === "clinician_review"
        ? "pending"
        : existing.reviewStatus || "pending");

    return Object.freeze({
      ...existing,
      requestedById:
        input.status === "result_ingested"
          ? actorId
          : existing.requestedById,
      requestedAt:
        input.status === "result_ingested"
          ? now
          : existing.requestedAt,
      reviewedById:
        input.reviewedById ||
        (reviewStatus === "approved" &&
        (input.status === "clinician_review" ||
          input.status === "released_to_patient")
          ? actorId
          : existing.reviewedById),
      reviewedAt:
        reviewStatus === "approved" || reviewStatus === "rejected"
          ? now
          : existing.reviewedAt,
      reviewStatus,
      reviewNotes: input.reviewNotes || existing.reviewNotes,
      abnormalResult: input.abnormalResult ?? existing.abnormalResult,
      releasedToPatientAt:
        input.status === "released_to_patient"
          ? now
          : existing.releasedToPatientAt,
    });
  }

  private normalizeDuration(value?: number): number {
    if (!value || !Number.isFinite(value) || value < 5) {
      return DEFAULT_DURATION_MINUTES;
    }

    return Math.round(value);
  }

  private professionalReviewEscalation(
    input: ProfessionalReviewTriageInput,
  ): ProfessionalReviewTriageEscalation | undefined {
    const source = this.optionalText(input.source, 64);
    const reportId = this.optionalText(input.reportId, 160);

    if (source !== "report_interpretation" || !reportId) {
      return undefined;
    }

    return Object.freeze({
      mode: "professional_review",
      source,
      reportId,
      nonDiagnosticCopy: PROFESSIONAL_REVIEW_NON_DIAGNOSTIC_COPY,
    });
  }

  private optionalText(value: unknown, maxLength: number): string | undefined {
    if (typeof value !== "string") {
      return undefined;
    }

    const trimmed = value.trim();

    if (!trimmed) {
      return undefined;
    }

    return trimmed.slice(0, maxLength);
  }

  private optionalIsoText(value: unknown): string | undefined {
    const text = this.optionalText(value, 80);
    if (!text) {
      return undefined;
    }

    const timestamp = new Date(text).getTime();
    return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : undefined;
  }

  private optionalPositiveInteger(value: unknown): number | undefined {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      return undefined;
    }

    return Math.floor(value);
  }

  private boundedSignedUrlSeconds(value: unknown): number {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return 300;
    }

    return Math.max(1, Math.min(900, Math.floor(value)));
  }

  private secondsBetween(start: string, end: string): number {
    const startTime = new Date(start).getTime();
    const endTime = new Date(end).getTime();
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) {
      return 300;
    }

    return Math.max(1, Math.floor((endTime - startTime) / 1000));
  }

  private deriveAttachmentQuarantineState(
    explicitState: unknown,
    moderationStatus?: string,
    malwareReviewStatus?: string,
    quarantineReason?: string,
  ): string {
    const explicit = this.optionalText(explicitState, 64);
    if (explicit && explicit !== "clear") {
      return explicit;
    }
    if (
      quarantineReason ||
      ["quarantined", "rejected"].includes(moderationStatus || "") ||
      ["quarantined", "malicious", "failed"].includes(
        malwareReviewStatus || "",
      )
    ) {
      return "quarantined";
    }

    return explicit || "clear";
  }

  private deriveAttachmentLifecycleState(
    explicitState: unknown,
    input: {
      readonly immutableEvidence: boolean;
      readonly legalHold: boolean;
      readonly quarantineState?: string;
      readonly retentionExpiresAt?: string;
      readonly softDeletedAt?: string;
    },
    fallback = "active",
  ): string {
    if (input.softDeletedAt) {
      return "soft_deleted";
    }
    if (
      input.retentionExpiresAt &&
      !input.legalHold &&
      this.isIsoAtOrBefore(input.retentionExpiresAt)
    ) {
      return "retention_expired";
    }
    if (input.quarantineState === "quarantined") {
      return "quarantined";
    }
    if (input.immutableEvidence) {
      return "evidence_preserved";
    }

    return this.optionalText(explicitState, 64) || fallback || "active";
  }

  private assertClinicalAttachmentLegalHoldAllowsLifecycleChange(input: {
    readonly legalHold: boolean;
    readonly requestedLifecycleState?: string;
    readonly softDeletedAt?: string;
    readonly deletedById?: string;
    readonly deletionReason?: string;
  }): void {
    if (!input.legalHold) {
      return;
    }

    const requestedLifecycleState = this.optionalText(
      input.requestedLifecycleState,
      64,
    );
    if (
      input.softDeletedAt ||
      input.deletedById ||
      input.deletionReason ||
      ["deleted", "soft_deleted", "retention_expired"].includes(
        requestedLifecycleState || "",
      )
    ) {
      throw new Error(
        "Legal hold prevents clinical attachment deletion or retention expiration",
      );
    }
  }

  private appendAttachmentModerationLineage(
    existing: ConsultationClinicalAttachmentRecord,
    input: ConsultationClinicalAttachmentGovernanceInput,
    next: Readonly<Record<string, unknown>>,
  ): Readonly<Record<string, unknown>> | undefined {
    const changed =
      next.moderationStatus !== existing.moderationStatus ||
      next.escalationState !== existing.escalationState ||
      next.malwareReviewStatus !== existing.malwareReviewStatus ||
      next.visibilityStatus !== existing.visibilityStatus ||
      next.quarantineState !== existing.quarantineState ||
      next.lifecycleState !== existing.lifecycleState ||
      Boolean(input.accessReason);
    if (!changed) {
      return existing.moderationEscalationLineage;
    }

    const previousEvents = Array.isArray(
      existing.moderationEscalationLineage?.events,
    )
      ? (existing.moderationEscalationLineage?.events as ReadonlyArray<unknown>)
      : [];

    return Object.freeze({
      ...(this.cloneRecord(existing.moderationEscalationLineage) || {}),
      events: Object.freeze([
        ...previousEvents,
        Object.freeze({
          ...next,
          actorId: this.optionalText(input.actorId, 180),
          actorRole: this.optionalText(input.actorRole, 64),
          accessReason: this.optionalText(input.accessReason, 1000),
        }),
      ]),
    });
  }

  private isIsoAtOrBefore(value: string, reference = new Date().toISOString()): boolean {
    const valueTime = new Date(value).getTime();
    const referenceTime = new Date(reference).getTime();
    return (
      Number.isFinite(valueTime) &&
      Number.isFinite(referenceTime) &&
      valueTime <= referenceTime
    );
  }

  private derivedAttachmentVisibility(
    moderationStatus?: string,
    malwareReviewStatus?: string,
    quarantineReason?: string,
    suspensionReason?: string,
    fallback = "pending_review",
    quarantineState?: string,
    softDeletedAt?: string,
    retentionExpiresAt?: string,
    legalHold = false,
  ): string {
    if (softDeletedAt) {
      return "deleted";
    }
    if (
      retentionExpiresAt &&
      !legalHold &&
      this.isIsoAtOrBefore(retentionExpiresAt)
    ) {
      return "expired";
    }
    if (suspensionReason) {
      return "suspended";
    }
    if (
      quarantineState === "quarantined" ||
      quarantineReason ||
      ["quarantined", "rejected"].includes(moderationStatus || "") ||
      ["quarantined", "malicious", "failed"].includes(
        malwareReviewStatus || "",
      )
    ) {
      return "quarantined";
    }

    return fallback || "pending_review";
  }

  private isClinicalAttachmentRestricted(
    attachment: ConsultationClinicalAttachmentRecord,
  ): boolean {
    return (
      ["quarantined", "suspended", "deleted", "expired", "suppressed"].includes(
        attachment.visibilityStatus,
      ) ||
      ["quarantined", "soft_deleted", "retention_expired"].includes(
        attachment.lifecycleState,
      ) ||
      attachment.quarantineState === "quarantined" ||
      Boolean(attachment.softDeletedAt) ||
      (Boolean(attachment.retentionExpiresAt) &&
        !attachment.legalHold &&
        this.isIsoAtOrBefore(attachment.retentionExpiresAt as string)) ||
      ["quarantined", "rejected"].includes(
        attachment.moderationStatus || "",
      ) ||
      ["quarantined", "malicious", "failed"].includes(
        attachment.malwareReviewStatus || "",
      )
    );
  }

  private withComputedAttachmentAccessGrantStatus(
    grant: ConsultationClinicalAttachmentAccessGrant,
  ): ConsultationClinicalAttachmentAccessGrant {
    if (grant.status !== "active") {
      return grant;
    }

    return Object.freeze({
      ...grant,
      status:
        new Date(grant.signedUrlExpiresAt).getTime() <= Date.now()
          ? "expired"
          : "active",
    });
  }

  private addMinutes(date: Date, minutes: number): Date {
    return new Date(date.getTime() + minutes * 60 * 1000);
  }

  private sameInstant(left: string, right: string): boolean {
    const leftTime = new Date(left).getTime();
    const rightTime = new Date(right).getTime();
    return (
      Number.isFinite(leftTime) &&
      Number.isFinite(rightTime) &&
      leftTime === rightTime
    );
  }

  private cloneBooking(booking: ConsultationBooking): ConsultationBooking {
    return Object.freeze({
      ...booking,
      homeVisitAddress: booking.homeVisitAddress
        ? Object.freeze({ ...booking.homeVisitAddress })
        : undefined,
      protectedCheckout: this.cloneProtectedCheckoutMetadata(
        booking.protectedCheckout,
        "consultation",
        booking.id,
      ),
    });
  }

  private cloneHold(hold: ConsultationSlotHold): ConsultationSlotHold {
    return Object.freeze({
      ...hold,
      homeVisitAddress: hold.homeVisitAddress
        ? Object.freeze({ ...hold.homeVisitAddress })
        : undefined,
      protectedCheckout: this.cloneProtectedCheckoutMetadata(
        hold.protectedCheckout,
        "healthcare_booking",
        hold.id,
      ),
    });
  }

  private inputProtectedCheckoutMetadata(input: {
    readonly protectedCheckout?: ConsultationProtectedCheckoutMetadata | null;
    readonly protectedCheckoutMetadata?: ConsultationProtectedCheckoutMetadata | null;
  }) {
    return input.protectedCheckoutMetadata !== undefined
      ? input.protectedCheckoutMetadata
      : input.protectedCheckout;
  }

  private cloneProtectedCheckoutMetadata(
    metadata: ConsultationProtectedCheckoutMetadata | null | undefined,
    entityType: ConsultationProtectedCheckoutEntityType,
    entityId: string,
  ): ConsultationProtectedCheckoutMetadata | null | undefined {
    if (metadata === null) {
      return null;
    }

    if (!metadata) {
      return undefined;
    }

    return Object.freeze({
      ...metadata,
      entityType: metadata.entityType || entityType,
      entityId: metadata.entityId || entityId,
      context: metadata.context
        ? Object.freeze({ ...metadata.context })
        : undefined,
    });
  }

  private clonePrescription(
    prescription: ConsultationPrescription,
  ): ConsultationPrescription {
    return Object.freeze({
      ...prescription,
      items: Object.freeze(
        prescription.items.map((item) => Object.freeze({ ...item })),
      ),
      precautions: this.cloneRecord(prescription.precautions),
      refillPolicy: this.cloneRecord(prescription.refillPolicy),
      pharmacyFulfillment: this.cloneRecord(prescription.pharmacyFulfillment),
      reviewLineage: this.cloneRecord(
        prescription.reviewLineage as Readonly<Record<string, unknown>> | undefined,
      ) as ClinicalReviewLineage | undefined,
      pharmacyValidationLineage: this.cloneRecord(
        prescription.pharmacyValidationLineage,
      ),
    });
  }

  private cloneLabTestOrder(
    order: ConsultationLabTestOrder,
  ): ConsultationLabTestOrder {
    return Object.freeze({
      ...order,
      tests: Object.freeze([...order.tests]),
      metadata: this.cloneRecord(order.metadata),
      resultMetadata: this.cloneRecord(order.resultMetadata),
      reviewLineage: this.cloneRecord(
        order.reviewLineage as Readonly<Record<string, unknown>> | undefined,
      ) as ClinicalReviewLineage | undefined,
      statusHistory: order.statusHistory
        ? Object.freeze(
            order.statusHistory.map((entry) => Object.freeze({ ...entry })),
          )
        : undefined,
    });
  }

  private cloneClinicalIntake(
    intake: ConsultationClinicalIntakeRecord,
  ): ConsultationClinicalIntakeRecord {
    return Object.freeze({
      ...intake,
      painLocation: this.cloneRecord(intake.painLocation),
      answers: this.cloneJson(intake.answers),
      triageMetadata: this.cloneRecord(intake.triageMetadata),
      escalationRecommendation: this.cloneRecord(intake.escalationRecommendation),
      routingLogic: this.cloneRecord(intake.routingLogic),
    });
  }

  private cloneClinicalNote(
    note: ConsultationClinicalNoteRecord,
  ): ConsultationClinicalNoteRecord {
    return Object.freeze({
      ...note,
      structuredData: this.cloneRecord(note.structuredData),
    });
  }

  private cloneClinicalAttachment(
    attachment: ConsultationClinicalAttachmentRecord,
  ): ConsultationClinicalAttachmentRecord {
    return Object.freeze({
      ...attachment,
      metadata: this.cloneRecord(attachment.metadata),
      uploaderIdentity: this.cloneRecord(attachment.uploaderIdentity),
      encryptionMetadata: this.cloneRecord(attachment.encryptionMetadata),
      continuityLinkage: this.cloneRecord(attachment.continuityLinkage),
      replayLineage: this.cloneRecord(attachment.replayLineage),
      signedUrlPolicy: this.cloneRecord(attachment.signedUrlPolicy),
      moderationEscalationLineage: this.cloneRecord(
        attachment.moderationEscalationLineage,
      ),
    });
  }

  private cloneCrisisHandoff(
    handoff: ConsultationCrisisHandoffRecord,
  ): ConsultationCrisisHandoffRecord {
    return Object.freeze({
      ...handoff,
      detectedSignals: Object.freeze(
        handoff.detectedSignals.map((signal) => Object.freeze({ ...signal })),
      ),
      handoffMetadata: this.cloneRecord(handoff.handoffMetadata),
    });
  }

  private cloneClinicalAccessEvent(
    event: ConsultationClinicalAccessLineageEvent,
  ): ConsultationClinicalAccessLineageEvent {
    return Object.freeze({
      ...event,
      metadata: this.cloneRecord(event.metadata),
    });
  }

  private cloneEmergencyAccessGrant(
    grant: ConsultationClinicalEmergencyAccessGrant,
  ): ConsultationClinicalEmergencyAccessGrant {
    return Object.freeze({ ...grant });
  }

  private cloneDataGovernanceRequest(
    request: ConsultationClinicalDataGovernanceRequest,
  ): ConsultationClinicalDataGovernanceRequest {
    return Object.freeze({
      ...request,
      retentionPolicy: this.cloneRecord(request.retentionPolicy),
    });
  }

  private cloneAttachmentAccessGrant(
    grant: ConsultationClinicalAttachmentAccessGrant,
  ): ConsultationClinicalAttachmentAccessGrant {
    return Object.freeze({ ...grant });
  }

  private cloneTimelineEvent(
    event: ConsultationClinicalTimelineEvent,
  ): ConsultationClinicalTimelineEvent {
    return Object.freeze({
      ...event,
      payload: this.cloneRecord(event.payload),
    });
  }

  private cloneRecord<T extends Readonly<Record<string, unknown>> | undefined>(
    value: T,
  ): T {
    if (!value) {
      return undefined as T;
    }

    return Object.freeze(this.cloneJson(value)) as T;
  }

  private cloneJson<T>(value: T): T {
    if (value === undefined || value === null) {
      return value;
    }

    return JSON.parse(JSON.stringify(value));
  }

  private createId(prefix: string): string {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
