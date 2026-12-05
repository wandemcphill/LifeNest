export type HealthVaultDistrict =
  | 'vively'
  | 'thrivemen'
  | 'nextgen'
  | 'medsphere'
  | 'herbalnest'
  | 'fitcircle';

export type HealthVaultReportKind =
  | 'lab_result'
  | 'imaging'
  | 'vaccination'
  | 'discharge_summary'
  | 'prescription_metadata'
  | 'other';

export type HealthVaultReportStatus =
  | 'metadata_only'
  | 'awaiting_review'
  | 'reviewed';

export type HealthVaultMilestoneCategory =
  | 'appointment'
  | 'report_upload'
  | 'wellness'
  | 'medication_review'
  | 'care_plan'
  | 'other';

export type HealthVaultMilestoneStatus = 'planned' | 'completed' | 'paused';

export interface HealthVaultRecordPrivacy {
  visibility: 'private';
  containsPhi: boolean;
  shareableByDefault: false;
  diagnosticUseAllowed: false;
}

export interface HealthVaultSavedReel {
  id: string;
  reelId: string;
  title: string;
  creatorName: string;
  district: HealthVaultDistrict;
  tags: string[];
  savedAt: string;
  source: 'nestreel';
  safetyLabel: 'education_only';
  privacy: HealthVaultRecordPrivacy;
}

export interface HealthVaultSavedAiExplanation {
  id: string;
  explanationId: string;
  sourceType: 'reel' | 'report_metadata' | 'milestone' | 'general';
  sourceId?: string;
  promptSummary: string;
  explanationSummary: string;
  confidenceLabel: 'low' | 'medium' | 'high';
  clinicianReviewRecommended: boolean;
  savedAt: string;
  tags: string[];
  safetyLabel: 'ai_explanation_not_medical_advice';
  privacy: HealthVaultRecordPrivacy;
}

export interface HealthVaultReportFileMetadata {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  checksum?: string;
}

export interface HealthVaultReportMetadataEntry {
  id: string;
  displayName: string;
  reportKind: HealthVaultReportKind;
  issuerName?: string;
  documentDate?: string;
  uploadedAt: string;
  status: HealthVaultReportStatus;
  file: HealthVaultReportFileMetadata;
  contentStored: false;
  extractedValuesStored: false;
  privacy: HealthVaultRecordPrivacy;
}

export interface HealthVaultMilestone {
  id: string;
  title: string;
  category: HealthVaultMilestoneCategory;
  status: HealthVaultMilestoneStatus;
  occurredAt?: string;
  dueAt?: string;
  noteSummary?: string;
  createdAt: string;
  privacy: HealthVaultRecordPrivacy;
}

export interface HealthVaultPolicy {
  classification: 'health_sensitive';
  persistence: 'database_encrypted' | 'disabled_missing_key';
  defaultVisibility: 'private';
  fileBodiesStored: false;
  extractedReportValuesStored: false;
  diagnosticUseAllowed: false;
  sharingRequiresExplicitConsent: true;
}

export interface HealthVaultSafetyNotice {
  diagnosticLanguageAllowed: false;
  emergencyUseAllowed: false;
  aiExplanationsRequireConfidenceLabel: true;
  professionalEscalationCopy:
    'For symptoms, urgent concerns, medication, diagnosis, or treatment decisions, contact a qualified professional or local emergency services.';
}

export interface HealthVaultSnapshot {
  generatedAt: string;
  policy: HealthVaultPolicy;
  safety: HealthVaultSafetyNotice;
  counts: {
    savedReels: number;
    savedAiExplanations: number;
    reportMetadataEntries: number;
    milestones: number;
  };
  savedReels: HealthVaultSavedReel[];
  savedAiExplanations: HealthVaultSavedAiExplanation[];
  reportMetadataEntries: HealthVaultReportMetadataEntry[];
  milestones: HealthVaultMilestone[];
}

export interface HealthVaultListResponse<T> {
  generatedAt: string;
  policy: HealthVaultPolicy;
  items: T[];
}

export interface CreateSavedReelInput {
  reelId?: string;
  title?: string;
  creatorName?: string;
  district?: string;
  tags?: unknown;
  savedAt?: string;
}

export interface CreateSavedAiExplanationInput {
  explanationId?: string;
  sourceType?: string;
  sourceId?: string;
  promptSummary?: string;
  explanationSummary?: string;
  confidenceLabel?: string;
  clinicianReviewRecommended?: boolean;
  tags?: unknown;
  savedAt?: string;
}

export interface CreateReportMetadataInput {
  displayName?: string;
  reportKind?: string;
  issuerName?: string;
  documentDate?: string;
  uploadedAt?: string;
  status?: string;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  checksum?: string;
  values?: unknown;
  results?: unknown;
  findings?: unknown;
  diagnosis?: unknown;
  recommendation?: unknown;
}

export interface CreateMilestoneInput {
  title?: string;
  category?: string;
  status?: string;
  occurredAt?: string;
  dueAt?: string;
  noteSummary?: string;
}
