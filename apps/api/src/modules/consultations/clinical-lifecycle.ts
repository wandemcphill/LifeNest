export const PRESCRIPTION_LIFECYCLE_STATUSES = [
  "draft",
  "review_requested",
  "clinician_review",
  "revision_requested",
  "approved",
  "issued",
  "sent_to_pharmacy",
  "dispensed",
  "cancelled",
  "rejected",
] as const;

export type PrescriptionLifecycleStatus =
  (typeof PRESCRIPTION_LIFECYCLE_STATUSES)[number];

export const PRESCRIPTION_REVIEW_REQUIRED_STATUSES = [
  "draft",
  "review_requested",
  "clinician_review",
  "revision_requested",
] as const satisfies ReadonlyArray<PrescriptionLifecycleStatus>;

export const PRESCRIPTION_TERMINAL_STATUSES = [
  "dispensed",
  "cancelled",
  "rejected",
] as const satisfies ReadonlyArray<PrescriptionLifecycleStatus>;

export const LAB_TEST_ORDER_LIFECYCLE_STATUSES = [
  "ordered",
  "assigned",
  "sample_collected",
  "processing",
  "result_ingested",
  "clinician_review",
  "released_to_patient",
  "abnormal_escalated",
  "cancelled",
] as const;

export type LabTestOrderLifecycleStatus =
  (typeof LAB_TEST_ORDER_LIFECYCLE_STATUSES)[number];

export const LAB_RESULT_REVIEW_REQUIRED_STATUSES = [
  "result_ingested",
  "clinician_review",
  "abnormal_escalated",
] as const satisfies ReadonlyArray<LabTestOrderLifecycleStatus>;

export const LAB_TEST_ORDER_TERMINAL_STATUSES = [
  "released_to_patient",
  "cancelled",
] as const satisfies ReadonlyArray<LabTestOrderLifecycleStatus>;

export const CRISIS_HANDOFF_STATUSES = [
  "detected",
  "review_required",
  "handoff_created",
  "assigned",
  "acknowledged",
  "escalated",
  "resolved",
  "dismissed",
] as const;

export type CrisisHandoffStatus = (typeof CRISIS_HANDOFF_STATUSES)[number];

export const GUARDIAN_ACCESS_STATUSES = [
  "pending",
  "active",
  "revoked",
  "expired",
  "denied",
] as const;

export type GuardianAccessStatus = (typeof GUARDIAN_ACCESS_STATUSES)[number];

export const MEDIA_PIPELINE_STATUSES = [
  "uploaded",
  "object_written",
  "scan_pending",
  "scan_clean",
  "scan_failed",
  "transcode_pending",
  "transcoded",
  "manifest_ready",
  "ready",
  "quarantined",
  "deleted",
] as const;

export type MediaPipelineStatus = (typeof MEDIA_PIPELINE_STATUSES)[number];

export interface ClinicalReviewLineage {
  readonly requestedById?: string;
  readonly requestedAt?: string;
  readonly reviewedById?: string;
  readonly reviewedAt?: string;
  readonly reviewStatus?: "pending" | "approved" | "rejected" | "revision_requested";
  readonly reviewNotes?: string;
  readonly overrideReason?: string;
  readonly abnormalResult?: boolean;
  readonly releasedToPatientAt?: string;
}

export function isPrescriptionLifecycleStatus(
  value: unknown,
): value is PrescriptionLifecycleStatus {
  return typeof value === "string" && PRESCRIPTION_LIFECYCLE_STATUSES.includes(
    value as PrescriptionLifecycleStatus,
  );
}

export function isLabTestOrderLifecycleStatus(
  value: unknown,
): value is LabTestOrderLifecycleStatus {
  return typeof value === "string" && LAB_TEST_ORDER_LIFECYCLE_STATUSES.includes(
    value as LabTestOrderLifecycleStatus,
  );
}

export function isCrisisHandoffStatus(value: unknown): value is CrisisHandoffStatus {
  return typeof value === "string" && CRISIS_HANDOFF_STATUSES.includes(
    value as CrisisHandoffStatus,
  );
}

export function isGuardianAccessStatus(value: unknown): value is GuardianAccessStatus {
  return typeof value === "string" && GUARDIAN_ACCESS_STATUSES.includes(
    value as GuardianAccessStatus,
  );
}

export function isMediaPipelineStatus(value: unknown): value is MediaPipelineStatus {
  return typeof value === "string" && MEDIA_PIPELINE_STATUSES.includes(
    value as MediaPipelineStatus,
  );
}
