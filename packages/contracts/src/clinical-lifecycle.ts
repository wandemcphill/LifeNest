export const PRESCRIPTION_LIFECYCLE_STATUSES = [
  'draft',
  'review_requested',
  'clinician_review',
  'revision_requested',
  'approved',
  'issued',
  'sent_to_pharmacy',
  'dispensed',
  'cancelled',
  'rejected',
] as const;

export type PrescriptionLifecycleStatus =
  (typeof PRESCRIPTION_LIFECYCLE_STATUSES)[number];

export const LAB_TEST_ORDER_LIFECYCLE_STATUSES = [
  'ordered',
  'assigned',
  'sample_collected',
  'processing',
  'result_ingested',
  'clinician_review',
  'released_to_patient',
  'abnormal_escalated',
  'cancelled',
] as const;

export type LabTestOrderLifecycleStatus =
  (typeof LAB_TEST_ORDER_LIFECYCLE_STATUSES)[number];

export const CRISIS_HANDOFF_STATUSES = [
  'detected',
  'review_required',
  'handoff_created',
  'assigned',
  'acknowledged',
  'escalated',
  'resolved',
  'dismissed',
] as const;

export type CrisisHandoffStatus = (typeof CRISIS_HANDOFF_STATUSES)[number];

export const GUARDIAN_ACCESS_STATUSES = [
  'pending',
  'active',
  'revoked',
  'expired',
  'denied',
] as const;

export type GuardianAccessStatus = (typeof GUARDIAN_ACCESS_STATUSES)[number];

export const MEDIA_PIPELINE_STATUSES = [
  'uploaded',
  'object_written',
  'scan_pending',
  'scan_clean',
  'scan_failed',
  'transcode_pending',
  'transcoded',
  'manifest_ready',
  'ready',
  'quarantined',
  'deleted',
] as const;

export type MediaPipelineStatus = (typeof MEDIA_PIPELINE_STATUSES)[number];
