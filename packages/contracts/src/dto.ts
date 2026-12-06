import type {
  AnalyticsEntityType,
  AwarenessCampaignStatus,
  AwarenessImpactType,
  BloodType,
  BloodUrgency,
  CreatorEconomyEventType,
  DistrictCode,
  EnabledHealthcareRoomType,
  HealthRecordType,
  HealthcareRoomConsentDecision,
  HealthcareRoomConsentKind,
  HealthcareRoomLifecycle,
  HealthcareRoomModerationReportStatus,
  HealthcareRoomParticipantRole,
  HealthcareRoomType,
  HealthcareProviderCategory,
  HealthcareToolKind,
  ModerationSeverity,
  NestReelCategory,
  NestReelLegacyRejectedAction,
  NestReelModerationStatus,
  NestReelTrustTier,
  NestReelVisibilityAction,
  NestPulseAction,
  NestPulseActionStatus,
  NestPulseCreatorActionNotificationType,
  NestPulseLedgerDirection,
  NestPulseLedgerReason,
  NotificationChannel,
  NotificationDeferPolicy,
  NotificationPriority,
  NotificationSafetyOverrideReason,
  NotificationStatus,
  NotificationTag,
  NotificationType,
  PaymentProvider,
  PaymentPurpose,
  PaymentRecipientType,
  PaymentStatus,
  RefundReconciliationCaseStatus,
  RefundStatus,
  PatientGroupSpecialization,
  EscrowDisputeSeverity,
  EscrowDisputeStatus,
  EscrowReleaseAttemptStatus,
  EscrowReleaseMethod,
  EscrowTransactionStatus,
  ProfessionalConsultationMode,
  ProtectedTransactionEntityType,
  ProviderDeliveryType,
  ProviderPricingUnit,
  ProviderUrgencyType,
  ProviderWorkPreference,
  RecommendationType,
  ReplayJobStatus,
  ReplayStatus,
  RoomMode,
  RoomParticipantRole,
  RoomRecordingStatus,
  RoomRequestStatus,
  RoomRequestType,
  RoomType,
  RoomVisibility,
  SubscriptionPlanType,
  SubscriptionStatus,
  SubscriptionTier,
  SupportParticipationMode,
  TipRecipientType,
  TransactionProtectionMode,
  TransactionProtectionPolicyScope,
  TrustSignalCode,
  UserRole,
  VerificationStatus,
  VerificationSubjectType,
  VisitSafetyEventType,
  VisitSafetySessionStatus,
} from './enums';

export type JsonObject = Record<string, unknown>;

export type AiHealthSafetyContextDto = 'nestreel' | 'report_interpretation';

export type AiConfidenceLevelDto = 'low' | 'moderate' | 'high';

export type HealthVaultConsentScopeDto =
  | 'health_vault_read'
  | 'health_vault_write'
  | 'report_interpretation'
  | 'donor_contact';

export interface AiConfidenceDisclosureDto {
  context: AiHealthSafetyContextDto;
  confidence: number;
  level: AiConfidenceLevelDto;
  label: string;
  nonDiagnosticCopy: string;
  professionalEscalationAvailable: boolean;
  escalationLabel?: string;
  escalationRoute?: string;
  providerDiscoveryHint?: string;
  providerDiscoveryRoute?: string;
  generatedAt?: string;
  reasons?: ReadonlyArray<string>;
}

export interface CreateReportInterpretationDto {
  userId?: string;
  reportId?: string;
  healthRecordId?: string;
  sourceLabel?: string;
  sourceType?: HealthRecordType | 'lab_result' | 'imaging' | 'other';
  observations?: ReadonlyArray<string> | string;
  questions?: ReadonlyArray<string> | string;
  locale?: string;
  consentScope?: Extract<
    HealthVaultConsentScopeDto,
    'report_interpretation'
  >;
  professionalReviewRequested?: boolean;
  metadata?: JsonObject;
}

export interface ReportInterpretationDto {
  id: string;
  reportId: string;
  healthRecordId?: string;
  generatedAt: string;
  sourceLabel?: string;
  sourceType?: HealthRecordType | 'lab_result' | 'imaging' | 'other';
  summary: string;
  observations: ReadonlyArray<string>;
  suggestedQuestions: ReadonlyArray<string>;
  safetyNotes?: ReadonlyArray<string>;
  professionalReviewRequested?: boolean;
  confidenceDisclosure: AiConfidenceDisclosureDto & {
    context: 'report_interpretation';
  };
}

export type ProfessionalReviewTriageSourceDto = 'report_interpretation';

export interface ProfessionalReviewTriageRequestDto {
  symptom?: string;
  source?: ProfessionalReviewTriageSourceDto;
  reportId?: string;
}

export interface ProfessionalReviewTriageEscalationDto {
  mode: 'professional_review';
  source: ProfessionalReviewTriageSourceDto;
  reportId: string;
  nonDiagnosticCopy: string;
}

export interface ProfessionalReviewTriageResultDto {
  symptom: string;
  suggestedSpecialist: string;
  escalation?: ProfessionalReviewTriageEscalationDto;
}

export type HealthVaultReportKindDto =
  | 'lab_result'
  | 'imaging'
  | 'vaccination'
  | 'discharge_summary'
  | 'prescription_metadata'
  | 'other';

export type HealthVaultReportStatusDto =
  | 'metadata_only'
  | 'awaiting_review'
  | 'reviewed';

export type HealthVaultMilestoneCategoryDto =
  | 'appointment'
  | 'report_upload'
  | 'wellness'
  | 'medication_review'
  | 'care_plan'
  | 'other';

export type HealthVaultMilestoneStatusDto =
  | 'planned'
  | 'completed'
  | 'paused';

export interface HealthVaultRecordPrivacyDto {
  visibility: 'private';
  containsPhi: boolean;
  shareableByDefault: false;
  diagnosticUseAllowed: false;
}

export interface HealthVaultPolicyDto {
  classification: 'health_sensitive';
  persistence: 'in_memory_until_restart';
  defaultVisibility: 'private';
  fileBodiesStored: false;
  extractedReportValuesStored: false;
  diagnosticUseAllowed: false;
  sharingRequiresExplicitConsent: true;
}

export interface HealthVaultSafetyNoticeDto {
  diagnosticLanguageAllowed: false;
  emergencyUseAllowed: false;
  aiExplanationsRequireConfidenceLabel: true;
  professionalEscalationCopy: string;
}

export interface HealthVaultPolicyBundleDto {
  policy: HealthVaultPolicyDto;
  safety: HealthVaultSafetyNoticeDto;
}

export interface HealthVaultSavedReelDto {
  id: string;
  reelId: string;
  title: string;
  creatorName: string;
  district: DistrictCode;
  tags: ReadonlyArray<string>;
  savedAt: string;
  source: 'nestreel';
  safetyLabel: 'education_only';
  privacy: HealthVaultRecordPrivacyDto;
}

export interface HealthVaultSavedAiExplanationDto {
  id: string;
  explanationId: string;
  sourceType: 'reel' | 'report_metadata' | 'milestone' | 'general';
  sourceId?: string;
  promptSummary: string;
  explanationSummary: string;
  confidenceLabel: 'low' | 'medium' | 'high';
  clinicianReviewRecommended: boolean;
  savedAt: string;
  tags: ReadonlyArray<string>;
  safetyLabel: 'ai_explanation_not_medical_advice';
  privacy: HealthVaultRecordPrivacyDto;
}

export interface HealthVaultReportFileMetadataDto {
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  checksum?: string;
}

export interface HealthVaultReportMetadataEntryDto {
  id: string;
  displayName: string;
  reportKind: HealthVaultReportKindDto;
  issuerName?: string;
  documentDate?: string;
  uploadedAt: string;
  status: HealthVaultReportStatusDto;
  file: HealthVaultReportFileMetadataDto;
  contentStored: false;
  extractedValuesStored: false;
  privacy: HealthVaultRecordPrivacyDto;
}

export interface HealthVaultMilestoneDto {
  id: string;
  title: string;
  category: HealthVaultMilestoneCategoryDto;
  status: HealthVaultMilestoneStatusDto;
  occurredAt?: string;
  dueAt?: string;
  noteSummary?: string;
  createdAt: string;
  privacy: HealthVaultRecordPrivacyDto;
}

export interface HealthVaultSnapshotDto {
  generatedAt: string;
  policy: HealthVaultPolicyDto;
  safety: HealthVaultSafetyNoticeDto;
  counts: {
    savedReels: number;
    savedAiExplanations: number;
    reportMetadataEntries: number;
    milestones: number;
  };
  savedReels: ReadonlyArray<HealthVaultSavedReelDto>;
  savedAiExplanations: ReadonlyArray<HealthVaultSavedAiExplanationDto>;
  reportMetadataEntries: ReadonlyArray<HealthVaultReportMetadataEntryDto>;
  milestones: ReadonlyArray<HealthVaultMilestoneDto>;
}

export interface HealthVaultListResponseDto<T> {
  generatedAt: string;
  policy: HealthVaultPolicyDto;
  items: ReadonlyArray<T>;
}

export interface CreateHealthVaultSavedReelDto {
  reelId?: string;
  title?: string;
  creatorName?: string;
  district?: DistrictCode;
  tags?: ReadonlyArray<string>;
  savedAt?: string;
}

export interface CreateHealthVaultSavedAiExplanationDto {
  explanationId?: string;
  sourceType?: 'reel' | 'report_metadata' | 'milestone' | 'general';
  sourceId?: string;
  promptSummary?: string;
  explanationSummary?: string;
  confidenceLabel?: 'low' | 'medium' | 'high';
  clinicianReviewRecommended?: boolean;
  tags?: ReadonlyArray<string>;
  savedAt?: string;
}

export interface CreateHealthVaultReportMetadataDto {
  displayName?: string;
  reportKind?: HealthVaultReportKindDto;
  issuerName?: string;
  documentDate?: string;
  uploadedAt?: string;
  status?: HealthVaultReportStatusDto;
  fileName?: string;
  mimeType?: string;
  fileSizeBytes?: number;
  checksum?: string;
}

export interface CreateHealthVaultMilestoneDto {
  title?: string;
  category?: HealthVaultMilestoneCategoryDto;
  status?: HealthVaultMilestoneStatusDto;
  occurredAt?: string;
  dueAt?: string;
  noteSummary?: string;
}

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  verified: boolean;
  createdAt?: string;
}

export interface RegisterUserDto {
  email: string;
  password: string;
  fullName: string;
}

export interface LoginDto {
  email: string;
  password: string;
  deviceId?: string;
}

export interface RefreshTokenDto {
  refreshToken: string;
  deviceId?: string;
}

export interface AuthResponseDto {
  accessToken: string;
  refreshToken: string;
  user: AuthUserDto;
}

export interface RefreshSessionDto {
  id: string;
  userId: string;
  deviceId?: string;
  expiresAt: string;
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
  active: boolean;
}

export interface LogoutResponseDto {
  loggedOut: boolean;
  alreadyRevoked?: boolean;
  session?: RefreshSessionDto;
}

export interface RevokeSessionsResponseDto {
  userId: string;
  deviceId?: string;
  revokedCount: number;
  sessions: ReadonlyArray<RefreshSessionDto>;
}

export interface OtpRequestDto {
  email: string;
  purpose?: string;
}

export interface OtpVerifyDto extends OtpRequestDto {
  code: string;
}

export interface OtpChallengeDto {
  email: string;
  purpose: string;
  expiresAt: string;
  devCode?: string;
}

export interface OtpVerificationResponseDto {
  verified: boolean;
  email: string;
  purpose: string;
}

export interface TippingDto {
  label: 'Tips';
  action: 'Tipping';
  providers: ReadonlyArray<PaymentProvider>;
}

export interface RoomPresenceDto {
  roomId: string;
  visibleCount: number;
  stageCount: number;
  threadCount: number;
  creatorPresent?: boolean;
  pendingRequestCount?: number;
}

export interface RoomParticipantDto {
  userId: string;
  alias: string;
  displayName?: string;
  role: RoomParticipantRole;
  audioEnabled: boolean;
  handRaised: boolean;
  present: boolean;
  joinedAt: string;
  lastSeenAt: string;
  leftAt?: string;
}

export interface RoomRequestDto {
  id: string;
  roomId: string;
  userId: string;
  type: RoomRequestType;
  status: RoomRequestStatus;
  createdAt: string;
  expiresAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancelReason?: string;
  expiredAt?: string;
}

export interface RoomThreadMessageDto {
  id: string;
  roomId: string;
  authorId: string;
  authorAlias: string;
  body: string;
  createdAt: string;
}

export interface RoomReactionCountDto {
  reaction: string;
  count: number;
}

export interface RoomReactionBurstDto extends RoomReactionCountDto {
  id: string;
  roomId: string;
  senderId?: string;
  senderAlias?: string;
  createdAt: string;
  expiresAt: string;
}

export interface RoomRecordingDto {
  id: string;
  roomId: string;
  creatorId: string;
  status: RoomRecordingStatus;
  sourceUrl: string;
  startedAt: string;
  startedBy: string;
  stoppedAt?: string;
  stoppedBy?: string;
  durationSeconds?: number;
  replayId?: string;
  replayJobId?: string;
}

export interface RoomStageDto {
  ownerId: string;
  videoOwnerId: string;
  creatorOwned: true;
  speakerIds: ReadonlyArray<string>;
  pendingRequestCount: number;
  pendingAudioRequestCount: number;
  pendingStageRequestCount: number;
  canRequestAudio: boolean;
  canRequestStage: boolean;
}

export interface RoomMediaTokenDto {
  provider: 'livekit';
  platform: 'LifeNest';
  serverUrl: string;
  roomName: string;
  channelName: string;
  participantIdentity: string;
  uid: string;
  role: 'provider' | 'patient' | 'clinical_moderator';
  token: string;
  expiresAt: string;
  expiresInSeconds: number;
  readiness: {
    configured: true;
    fakeToken: false;
    secureTransportRequired: true;
  };
  permissions: {
    canPublishAudio: boolean;
    canPublishVideo: boolean;
    canSubscribe: true;
    canPublishData: boolean;
    canRecord: false;
    canChat: false;
    canTip: false;
  };
}

export interface RoomDto {
  id: string;
  roomNumber?: number;
  title: string;
  district: DistrictCode;
  hostId: string;
  creatorId?: string;
  type: RoomType;
  mode: RoomMode;
  visibility?: RoomVisibility;
  threadOnly?: boolean;
  supportMode?: boolean;
  platform?: 'LifeNest';
  isAnonymousDefault?: boolean;
  anonymousByDefault?: boolean;
  creatorOwnsStage: boolean;
  recordingEnabled: boolean;
  participants?: ReadonlyArray<RoomParticipantDto>;
  participantCount?: number;
  totalParticipantCount?: number;
  presence?: RoomPresenceDto;
  stage?: RoomStageDto;
  requests?: ReadonlyArray<RoomRequestDto>;
  thread?: ReadonlyArray<RoomThreadMessageDto>;
  reactions?: ReadonlyArray<RoomReactionCountDto>;
  recentReactionBursts?: ReadonlyArray<RoomReactionBurstDto>;
  recordings?: ReadonlyArray<RoomRecordingDto>;
  activeRecordingId?: string;
  tipping?: TippingDto;
  createdAt?: string;
}

export interface HealthcareRoomParticipantDto {
  id?: string;
  roomId: string;
  userId: string;
  role: HealthcareRoomParticipantRole;
  joinedAt?: string;
  leftAt?: string;
  removedAt?: string;
  removedBy?: string;
  metadata?: Readonly<JsonObject>;
}

export interface HealthcareRoomConsentRecordDto {
  id: string;
  roomId: string;
  userId: string;
  actorId?: string;
  consentKind: HealthcareRoomConsentKind;
  decision: HealthcareRoomConsentDecision;
  policyVersion: string;
  grantedAt?: string;
  revokedAt?: string;
  deviceId?: string;
  metadata?: Readonly<JsonObject>;
  createdAt: string;
}

export interface HealthcareRoomLifecycleEventDto {
  id: string;
  roomId: string;
  fromLifecycle?: HealthcareRoomLifecycle;
  toLifecycle: HealthcareRoomLifecycle;
  actorId?: string;
  actorRole?: string;
  reason?: string;
  metadata?: Readonly<JsonObject>;
  createdAt: string;
}

export interface HealthcareRoomModerationReportDto {
  id: string;
  roomId: string;
  reporterId?: string;
  subjectUserId?: string;
  subjectRole?: HealthcareRoomParticipantRole;
  parentReportId?: string;
  moderationCaseId?: string;
  category: string;
  reason?: string;
  status: HealthcareRoomModerationReportStatus;
  lineage?: Readonly<JsonObject>;
  metadata?: Readonly<JsonObject>;
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HealthcareRoomRuntimeDto {
  id: string;
  title: string;
  description?: string;
  type: HealthcareRoomType;
  lifecycle: HealthcareRoomLifecycle;
  creatorLiveEnabled: boolean;
  district?: DistrictCode;
  hostId: string;
  providerId?: string;
  patientId?: string;
  currentUserRole?: HealthcareRoomParticipantRole;
  scheduledAt?: string;
  startedAt?: string;
  endedAt?: string;
  recordingEnabled: boolean;
  consentRequired: boolean;
  consultationEntryConsent?: HealthcareRoomConsentRecordDto;
  participants: ReadonlyArray<HealthcareRoomParticipantDto>;
  lastSessionSummary?: string;
  trustBadge?: ProviderTrustBadgeDto;
  createdAt?: string;
  updatedAt?: string;
}

export interface HealthcareRoomServerCreateDto {
  type: EnabledHealthcareRoomType;
  title: string;
  description?: string;
  district?: DistrictCode;
  hostId: string;
  providerId?: string;
  patientId?: string;
  scheduledAt?: string;
  recordingEnabled?: boolean;
  participants?: ReadonlyArray<{
    userId: string;
    role: HealthcareRoomParticipantRole;
  }>;
  metadata?: JsonObject;
}

export interface HealthcareRoomClientCommandDto {
  roomId: string;
  actorId?: string;
  idempotencyKey?: string;
  metadata?: JsonObject;
}

export interface HealthcareRoomEnterCommandDto
  extends HealthcareRoomClientCommandDto {
  consentRecordId?: string;
}

export interface HealthcareRoomConsentCommandDto
  extends HealthcareRoomClientCommandDto {
  consentKind: HealthcareRoomConsentKind;
  decision: Extract<HealthcareRoomConsentDecision, 'granted' | 'declined'>;
  policyVersion: string;
  deviceId?: string;
}

export interface HealthcareRoomModerationReportCommandDto
  extends HealthcareRoomClientCommandDto {
  subjectUserId?: string;
  subjectRole?: HealthcareRoomParticipantRole;
  parentReportId?: string;
  category: string;
  reason?: string;
}

export interface RoomParticipantCommandDto {
  roomId?: string;
  id?: string;
  userId?: string;
  uid?: string;
  displayName?: string;
  name?: string;
  alias?: string;
}

export interface RoomThreadMessageCommandDto extends RoomParticipantCommandDto {
  body?: string;
  message?: string;
}

export interface RoomStageRequestReviewCommandDto extends RoomParticipantCommandDto {
  requestId: string;
  creatorId?: string;
  reviewerId?: string;
  approved?: boolean;
  status?: 'approved' | 'declined';
  decision?: 'approved' | 'declined';
  now?: string;
}

export interface RoomRequestCancelCommandDto extends RoomParticipantCommandDto {
  requestId: string;
  creatorId?: string;
  requesterId?: string;
  reason?: string;
}

export interface RoomRequestsExpireCommandDto {
  roomId?: string;
  id?: string;
  requestId?: string;
  now?: string;
}

export interface RoomReactionBurstCommandDto extends RoomParticipantCommandDto {
  reaction?: string;
  emoji?: string;
  count?: number;
  quantity?: number;
}

export interface RoomRecordingCommandDto extends RoomParticipantCommandDto {
  creatorId?: string;
  title?: string;
  durationSeconds?: number;
}

export interface TipCommandDto {
  senderId: string;
  recipientId: string;
  recipientType: TipRecipientType;
  amount: number;
  currency: 'NGN';
  roomId?: string;
}

export interface AppreciationContentSafetyDto {
  moderationState?: 'approved' | 'clear' | 'safe' | string;
  moderationStatus?: string;
  status?: string;
  misinformationRisk?: number;
  misinformationScore?: number;
  unsafe?: boolean;
  flagged?: boolean;
  amplificationAllowed?: boolean;
  source?: string;
}

export interface SendAppreciationDto {
  idempotencyKey?: string;
  recipientId: string;
  recipientType: Extract<TipRecipientType, 'creator' | 'professional'> | 'provider' | 'doctor' | 'pharmacist' | 'hospital' | 'laboratory';
  amount: number;
  currency?: 'NGN';
  contextType?: 'nestreel' | 'provider_profile' | string;
  contentType?: string;
  contentId?: string;
  note?: string;
  contentSafety?: AppreciationContentSafetyDto;
  metadata?: JsonObject;
}

export interface AppreciationReceiptDto {
  receiptType: 'sender_appreciation_receipt' | 'creator_appreciation_receipt';
  reference: string;
  amount: number;
  currency: string;
  contentType?: string;
  contentId?: string;
  disclosure: string;
  [key: string]: unknown;
}

export interface AppreciationResultDto {
  status: 'accepted';
  accepted: true;
  paymentStatus: 'charged';
  deduped: boolean;
  appreciationId: string;
  reference: string;
  amount: number;
  currency: string;
  platformFee: number;
  creatorAmount: number;
  recipient: {
    id: string;
    type: Extract<TipRecipientType, 'creator' | 'professional'>;
    displayName?: string;
  };
  receipt: AppreciationReceiptDto;
  creatorReceipt: AppreciationReceiptDto & {
    senderLabel: 'a LifeNest member';
    senderId?: undefined;
  };
  earnings: {
    id: string;
    status: 'pending';
    holdUntil: string;
  };
  safety: {
    moderationState: string;
    misinformationRisk: number;
  };
  rankingIsolation: {
    affectsRanking: false;
    affectsVisibility: false;
    affectsRecommendations: false;
    signal: 'none';
  };
}

export type AppreciationFailureCode =
  | 'safety_blocked'
  | 'insufficient_funds'
  | 'idempotency_conflict';

export interface AppreciationFailureDto {
  status: 'failed';
  accepted: false;
  paymentStatus: 'not_charged';
  failure: AppreciationFailureCode;
  message: string;
}

export type AppreciationResponseDto =
  | AppreciationResultDto
  | AppreciationFailureDto;

export interface InitializePaymentDto {
  provider?: PaymentProvider;
  amount: number;
  currency?: 'NGN';
  email?: string;
  callbackUrl?: string;
  webhookUrl?: string;
  purpose?: PaymentPurpose;
  recipientType?: PaymentRecipientType;
  recipientId?: string;
  reference?: string;
  metadata?: JsonObject;
}

export type PaymentIntentDto = InitializePaymentDto;

export interface PaymentSplitDto {
  grossAmount: number;
  platformAmount: number;
  recipientAmount: number;
  platformPercentage: 40;
  recipientPercentage: 60;
}

export interface PaymentReconciliationSettlementBreakdownDto {
  providerGrossAmount: number;
  principalAmount: number;
  escrowFeeAmount: number;
  platformCommissionAmount: number;
  recipientSettlementAmount: number;
}

export interface PaymentTransactionDto {
  id: string;
  reference: string;
  provider: PaymentProvider;
  amount: number;
  currency: string;
  status: PaymentStatus;
  purpose: PaymentPurpose;
  recipientType?: PaymentRecipientType;
  recipientId?: string;
  split: PaymentSplitDto;
  providerPayload: Readonly<JsonObject>;
  createdAt: string;
  updatedAt: string;
  metadata?: Readonly<JsonObject>;
}

export interface PaymentWebhookDto {
  provider: PaymentProvider;
  eventId?: string;
  event?: string;
  reference?: string;
  status?: string;
  payload?: JsonObject;
  headers?: Record<string, string | string[] | undefined>;
  signature?: string | string[];
  secret?: string;
}

export interface WebhookReceiptDto {
  key: string;
  provider: PaymentProvider;
  eventId: string;
  firstSeen: boolean;
  duplicate: boolean;
  signatureVerified: boolean;
  receivedAt: string;
  payload?: Readonly<JsonObject>;
}

export interface WebhookSignatureVerificationDto {
  provider: PaymentProvider;
  required: boolean;
  verified: boolean;
  signatureHeader: string;
  algorithm: 'hmac-sha512' | 'hmac-sha256';
  payloadScope: 'body' | 'data';
  checkedAt: string;
  reason?: 'secret_not_configured' | 'signature_missing' | 'invalid_signature';
}

export interface PaymentWebhookResultDto {
  accepted: boolean;
  duplicate: boolean;
  reason?: 'invalid_signature';
  signature: WebhookSignatureVerificationDto;
  receipt?: WebhookReceiptDto;
  transaction?: PaymentTransactionDto;
  settlement?: JsonObject;
}

export interface PaymentReconciliationProviderRecordDto {
  reference: string;
  provider?: PaymentProvider;
  amount?: number;
  providerGrossAmount?: number;
  principalAmount?: number;
  escrowFeeAmount?: number;
  platformCommissionAmount?: number;
  recipientSettlementAmount?: number;
  currency?: string;
  status?: string;
  fee?: number;
  settledAmount?: number;
  observedAt?: string;
  raw?: JsonObject;
}

export interface PaymentReconciliationInputDto {
  provider?: PaymentProvider;
  status?: PaymentStatus;
  from?: string;
  to?: string;
  providerRecords?: ReadonlyArray<PaymentReconciliationProviderRecordDto>;
}

export interface PaymentReconciliationReportRecordDto {
  reference: string;
  provider: PaymentProvider;
  amount: number;
  currency: string;
  status: PaymentStatus;
  split: PaymentSplitDto;
  settlementBreakdown?: PaymentReconciliationSettlementBreakdownDto;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentReconciliationMismatchDto {
  reference: string;
  field: 'provider' | 'amount' | 'currency' | 'status';
  local?: string | number;
  provider?: string | number;
}

export interface PaymentReconciliationReportDto {
  id: string;
  generatedAt: string;
  filters: {
    provider?: PaymentProvider;
    status?: PaymentStatus;
    from?: string;
    to?: string;
  };
  transactionCount: number;
  providerRecordCount: number;
  totals: {
    grossAmount: number;
    platformAmount: number;
    recipientAmount: number;
  };
  settlementTotals?: PaymentReconciliationSettlementBreakdownDto;
  byStatus: Readonly<Record<PaymentStatus, number>>;
  byProvider: Readonly<
    Record<
      PaymentProvider,
      {
        count: number;
        grossAmount: number;
        platformAmount: number;
        recipientAmount: number;
        settlementTotals?: PaymentReconciliationSettlementBreakdownDto;
      }
    >
  >;
  missingProviderRecords: ReadonlyArray<string>;
  unmatchedProviderRecords: ReadonlyArray<PaymentReconciliationProviderRecordDto>;
  mismatches: ReadonlyArray<PaymentReconciliationMismatchDto>;
  records: ReadonlyArray<PaymentReconciliationReportRecordDto>;
}

export interface InitiateRefundDto {
  paymentReference: string;
  idempotencyKey: string;
  amount?: number;
  reason?: string;
  metadata?: JsonObject;
}

export interface PaymentRefundDto {
  id: string;
  refundReference: string;
  idempotencyKey: string;
  paymentReference: string;
  paymentTransactionId?: string;
  provider: PaymentProvider;
  amount: number;
  currency: string;
  status: RefundStatus;
  reason?: string;
  providerRefundId?: string;
  providerPayload?: Readonly<JsonObject>;
  requestedByUserId?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
  metadata?: Readonly<JsonObject>;
}

export interface PaymentRefundReconciliationCaseDto {
  id: string;
  paymentReference: string;
  refundReference: string;
  provider: string;
  previousStatus?: string;
  incomingStatus?: string;
  classification: string;
  status: RefundReconciliationCaseStatus | string;
  createdAt: string;
  updatedAt: string;
}

/** HTTP response for GET /payments/refunds/unresolved — never a bare array. */
export interface UnresolvedRefundsResponseDto {
  refunds: ReadonlyArray<PaymentRefundDto>;
  reconciliationCases: ReadonlyArray<PaymentRefundReconciliationCaseDto>;
}

export interface ReconcileRefundInputDto {
  allowAuthoritativeNotFoundRetry?: boolean;
}

export interface PaymentRefundAccountingDto {
  paymentReference: string;
  paymentAmount: number;
  currency: string;
  committedAmount: number;
  succeededAmount: number;
  pendingAmount: number;
  remainingAmount: number;
  refunds: ReadonlyArray<PaymentRefundDto>;
}

export interface AnalyticsEventDto {
  id: string;
  userId?: string;
  creatorId?: string;
  sessionId?: string;
  eventName: string;
  district?: DistrictCode | string;
  entityId?: string;
  entityType?: AnalyticsEntityType;
  roomId?: string;
  replayId?: string;
  value?: number;
  durationSeconds?: number;
  metadata: JsonObject;
  occurredAt: string;
  createdAt: string;
}

export type AnalyticsEventInputDto = Partial<
  Omit<AnalyticsEventDto, 'id' | 'createdAt' | 'metadata'>
> & {
  eventName: string;
  metadata?: JsonObject;
};

export interface AnalyticsEventFilterDto {
  userId?: string;
  creatorId?: string;
  entityId?: string;
  entityType?: AnalyticsEntityType;
  roomId?: string;
  replayId?: string;
  eventName?: string;
  district?: DistrictCode | string;
  since?: string;
  until?: string;
}

export interface AnalyticsPipelineSummaryDto {
  totalEvents: number;
  uniqueUsers: number;
  latestEventId?: string;
  lastProcessedAt?: string;
  stages: ReadonlyArray<{
    stage: 'ingested' | 'normalized' | 'aggregated' | 'ranked';
    processed: number;
  }>;
  eventCounts: Record<string, number>;
  entityCounts: Record<string, number>;
}

export interface AnalyticsBatchResponseDto {
  accepted: number;
  rejected: number;
  pipeline: AnalyticsPipelineSummaryDto;
  events: ReadonlyArray<AnalyticsEventDto>;
}

export interface ActiveEntityDto {
  id: string;
  type: RecommendationType;
  title: string;
  creatorId?: string;
  district?: DistrictCode | string;
  score: number;
  rankReasons: ReadonlyArray<string>;
  metrics: Record<string, number>;
  lastActivityAt?: string;
}

export interface RetentionMetricsDto {
  totalUsers: number;
  returningUsers: number;
  retentionRate: number;
  cohorts?: ReadonlyArray<{
    cohortDate: string;
    users: number;
    day1RetentionRate: number;
    day7RetentionRate: number;
  }>;
}

export interface AnalyticsReportDto {
  generatedAt: string;
  filter: AnalyticsEventFilterDto;
  pipeline: AnalyticsPipelineSummaryDto;
  totals: {
    events: number;
    users: number;
    creators: number;
    rooms: number;
    replays: number;
  };
  engagement: {
    roomJoins: number;
    replayViews: number;
    replayCompletions: number;
    recommendationClicks: number;
    averageWatchTimeMinutes: number;
  };
  retention: RetentionMetricsDto;
  active: {
    rooms: ReadonlyArray<ActiveEntityDto>;
    replays: ReadonlyArray<ActiveEntityDto>;
  };
}

export interface CreatorInsightsDto {
  creatorId: string;
  activeSubscribers: number;
  uniqueAudience: number;
  replayViews: number;
  replayCompletionRate: number;
  livestreamAttendance: number;
  averageWatchTimeMinutes: number;
  retentionRate: number;
  trackedEvents: number;
  topRooms: ReadonlyArray<ActiveEntityDto>;
  topReplays: ReadonlyArray<ActiveEntityDto>;
}

export interface RoomAnalyticsDto {
  roomId: string;
  title: string;
  creatorId?: string;
  peakParticipants: number;
  uniqueParticipants: number;
  averageWatchTimeMinutes: number;
  replayViews: number;
  engagementEvents: number;
  retentionRate: number;
  trackedEvents: number;
}

export interface RecommendationRankingInputsDto {
  userId?: string;
  district?: DistrictCode | string;
  generatedAt: string;
  userSignals: {
    activeDays: number;
    returningUser: boolean;
    tagAffinity: Record<string, number>;
    creatorAffinity: Record<string, number>;
    districtAffinity: Record<string, number>;
    recentEntityAffinity: Record<string, number>;
  };
  activeRooms: ReadonlyArray<ActiveEntityDto>;
  activeReplays: ReadonlyArray<ActiveEntityDto>;
  creatorQuality: Record<
    string,
    {
      audienceRetentionRate: number;
      averageWatchTimeMinutes: number;
      trackedEvents: number;
    }
  >;
  retention: {
    totalUsers: number;
    returningUsers: number;
    retentionRate: number;
  };
}

export interface RecommendationContextDto {
  userId?: string;
  district?: DistrictCode;
  limit: number;
}

export interface RecommendationSignalsDto {
  baseline: number;
  trend: number;
  districtMatch: number;
  districtAffinity: number;
  creatorAffinity: number;
  tagAffinity: number;
  recentEntityAffinity: number;
  creatorQuality: number;
  engagement: number;
  retention: number;
  completion: number;
  recency: number;
}

export interface RankedRecommendationDto {
  id: string;
  type: RecommendationType;
  title: string;
  district: DistrictCode;
  creatorId: string;
  score: number;
  rank: number;
  tags: ReadonlyArray<string>;
  roomId?: string;
  replayId?: string;
  reasons: ReadonlyArray<string>;
  signals: RecommendationSignalsDto;
}

export interface RecommendationFeedResponseDto {
  context: RecommendationContextDto;
  generatedAt: string;
  items: ReadonlyArray<RankedRecommendationDto>;
}

export interface NestReelCreatorSummaryDto {
  id: string;
  displayName: string;
  trustTier: NestReelTrustTier;
  verified: boolean;
}

export interface NestReelModerationSummaryDto {
  status: NestReelModerationStatus;
  healthClaimReviewRequired: boolean;
  amplificationAllowed: boolean;
  publicLabel: string;
}

export interface NestReelFeedItemDto {
  id: string;
  title: string;
  caption: string;
  category: NestReelCategory;
  adjacentCategory: NestReelCategory;
  durationSeconds: number;
  creator: NestReelCreatorSummaryDto;
  tags: ReadonlyArray<string>;
  thumbnailTone: string;
  mediaUrl?: string;
  aiConfidence: number;
  aiConfidenceDisclosure?: AiConfidenceDisclosureDto & { context: 'nestreel' };
  professionalEscalationAvailable: boolean;
  moderation: NestReelModerationSummaryDto;
  visibility: {
    poweredBy: 'nestpulse';
    ordering: 'healthcare_safety_ranked' | 'not_publicly_amplified';
  };
}

export interface NestReelFeedResponseDto {
  strategy: 'vertical_contextual_continuity';
  category: NestReelCategory;
  generatedAt: string;
  maxDurationSeconds: 180;
  nextCursor?: string;
  items: ReadonlyArray<NestReelFeedItemDto>;
}

export interface NestReelPolicyDto {
  maxDurationSeconds: 180;
  verticalSwipe: 'same_contextual_category';
  horizontalSwipe: 'adjacent_wellness_category';
  poweredBy: 'nestpulse';
  monetaryActionsAffectRanking: false;
  boosting: 'server_rejected_non_ranking';
  misinformationAmplification: 'blocked';
  trustGate: {
    minimumTrustScore: number;
    minimumEducationalValue: number;
    creatorVerificationRequired: boolean;
  };
  ai: {
    diagnosticLanguageAllowed: false;
    confidenceIndicatorsRequired: true;
    professionalEscalationRequired: true;
  };
}

export interface NestReelEdgesResponseDto {
  reelId: string;
  category: NestReelCategory;
  verticalContext: ReadonlyArray<NestReelFeedItemDto>;
  leftAlternative: ReadonlyArray<NestReelFeedItemDto>;
  rightAdjacent: ReadonlyArray<NestReelFeedItemDto>;
  depthChildren: ReadonlyArray<NestReelFeedItemDto>;
  rules: {
    verticalSwipe: 'same_contextual_category';
    horizontalSwipe: 'adjacent_wellness_category';
    misinformationAmplification: 'blocked';
  };
}

export interface NestReelActionInputDto {
  action?: NestReelVisibilityAction;
  amount?: number;
  userId?: string;
  idempotencyKey?: string;
}

export type NestReelActionResultActionDto =
  | NestReelVisibilityAction
  | NestReelLegacyRejectedAction;

export interface NestReelActionResultDto {
  reelId: string;
  action: NestReelActionResultActionDto;
  accepted: boolean;
  visibility: NestReelFeedItemDto['visibility'];
  moderation: NestReelModerationSummaryDto;
  notification?: {
    type: 'creator_action';
    title: string;
    body: string;
  };
}

export interface NestPulseContentSafetyDto {
  amplificationAllowed: boolean;
  moderationStatus?: NestReelModerationStatus | 'unknown';
  misinformationRisk?: number;
  unsafeReason?: string;
}

export interface NestPulseVisibilityActionCommandDto {
  action: NestPulseAction;
  actorId?: string;
  userId?: string;
  accountId?: string;
  creatorId?: string;
  amountCoins?: number;
  amount?: number;
  idempotencyKey?: string;
  contentSafety: NestPulseContentSafetyDto;
  metadata?: JsonObject;
}

export interface NestPulseCreditCommandDto {
  amountCoins: number;
  reference?: string;
  metadata?: JsonObject;
}

export interface NestPulseBalanceDto {
  accountId: string;
  availableCoins: number;
  updatedAt: string;
}

export interface NestPulseCoinLedgerEntryDto {
  id: string;
  sequence: number;
  accountId: string;
  direction: Exclude<NestPulseLedgerDirection, 'neutral'>;
  amountCoins: number;
  balanceAfter: number;
  reference: string;
  reason: NestPulseLedgerReason;
  createdAt: string;
  metadata?: Readonly<JsonObject>;
  previousHash: string;
  hash: string;
}

export interface NestPulseVisibilityStateDto {
  reelId: string;
  likes: number;
  saves: number;
  completions: number;
  reports: number;
  tipCoins: number;
  boostCoins: number;
  communitySupportDelta: number;
  saveRateDelta: number;
  completionRateDelta: number;
  tipSupportDelta: number;
  boostEffectiveScore: number;
  amplificationBlocked: boolean;
  lastActionAt?: string;
}

export interface NestPulseTipSplitDto {
  grossCoins: number;
  platformCoins: number;
  creatorCoins: number;
  platformPercentage: 40;
  creatorPercentage: 60;
  note: string;
}

export interface NestPulseBoostMetadataDto {
  grossCoins: number;
  previousBoostCoins: number;
  totalBoostCoins: number;
  effectiveBoostBefore: number;
  effectiveBoostAfter: number;
  incrementalEffectiveBoost: number;
  diminishingFormula: '1 - exp(-coins / 90)';
  note: string;
}

export interface NestPulseActionLedgerEntryDto {
  id: string;
  sequence: number;
  reelId: string;
  action: NestPulseAction;
  actorId: string;
  creatorId?: string;
  status: NestPulseActionStatus;
  direction: NestPulseLedgerDirection;
  amountCoins: number;
  visibilityDelta: Readonly<Record<string, number>>;
  amplificationBlocked: boolean;
  blockReason?: string;
  contentSafety: Required<NestPulseContentSafetyDto>;
  tipSplit?: NestPulseTipSplitDto;
  boost?: NestPulseBoostMetadataDto;
  coinLedgerEntryIds: ReadonlyArray<string>;
  metadata?: Readonly<JsonObject>;
  idempotencyKey?: string;
  createdAt: string;
}

export interface NestPulseCreatorActionNotificationPayloadDto
  extends Required<
    Pick<
      EnqueueNotificationDto,
      | 'userId'
      | 'title'
      | 'body'
      | 'channels'
      | 'priority'
      | 'tags'
      | 'safetyCritical'
      | 'deferPolicy'
      | 'metadata'
    >
  > {
  type: NestPulseCreatorActionNotificationType;
  quietHours?: Partial<NotificationQuietHoursDto>;
}

export interface NestPulseCreatorActionNotificationResultDto {
  payload: NestPulseCreatorActionNotificationPayloadDto;
  enqueued?: NotificationDto;
}

export interface NestPulseActionResultDto {
  accepted: boolean;
  action: NestPulseActionLedgerEntryDto;
  visibility: NestPulseVisibilityStateDto;
  actorBalance?: NestPulseBalanceDto;
  creatorBalance?: NestPulseBalanceDto;
  notification?: NestPulseCreatorActionNotificationResultDto;
  policy: {
    unsafeAmplificationBlocked: true;
    tipSplit: '40/60';
    tipNote: string;
    boostCurve: 'diminishing_returns';
  };
}

export interface NestPulsePolicyDto {
  actions: ReadonlyArray<NestPulseAction>;
  unsafeAmplificationBlocked: true;
  amplificationActions: ReadonlyArray<Exclude<NestPulseAction, 'report'>>;
  tipSplit: {
    platformPercentage: 40;
    creatorPercentage: 60;
    note: string;
  };
  boost: {
    curve: 'diminishing_returns';
    formula: '1 - exp(-coins / 90)';
    note: string;
  };
  bounds: {
    maxActionCoins: number;
    maxActionLedgerEntries: number;
  };
}

export interface SupportParticipantDto {
  userId: string;
  participantId: string;
  alias: string;
  displayName: string;
  anonymous: boolean;
  threadOnly: boolean;
  nameHidden: true;
  present: boolean;
  joinedAt: string;
  lastSeenAt: string;
  leftAt?: string;
}

export interface SupportThreadMessageDto {
  id: string;
  groupId: string;
  authorId: string;
  authorAlias: string;
  anonymous: boolean;
  threadOnly: boolean;
  body: string;
  createdAt: string;
}

export interface SupportGroupPrivacyDto {
  participantNamesHidden: boolean;
  anonymousAliases: boolean;
  anonymousByDefault: true;
  threadOnly: boolean;
  allowAnonymousParticipation: boolean;
  allowedParticipationModes: ReadonlyArray<SupportParticipationMode>;
}

export interface SupportGroupDto {
  id: string;
  title: string;
  platform: 'LifeNest';
  threadOnly: boolean;
  participantNamesHidden: boolean;
  anonymousAliases: boolean;
  allowAnonymousParticipation: boolean;
  anonymousByDefault: true;
  privacy: SupportGroupPrivacyDto;
  participants: ReadonlyArray<SupportParticipantDto>;
  participantCount: number;
  totalParticipantCount: number;
  anonymousParticipantCount: number;
  thread: ReadonlyArray<SupportThreadMessageDto>;
  tipping: TippingDto;
  createdAt: string;
}

export interface SupportGroupCommandDto {
  groupId?: string;
  id?: string;
  userId?: string;
  uid?: string;
  participantId?: string;
  threadParticipantId?: string;
  name?: string;
  displayName?: string;
  alias?: string;
  anonymous?: boolean;
  mode?: 'thread_only';
  participationMode?: 'thread_only';
}

export interface SupportThreadMessageCommandDto extends SupportGroupCommandDto {
  body?: string;
  message?: string;
}

export interface ReplayDto {
  id: string;
  roomId: string;
  creatorId: string;
  title: string;
  status: ReplayStatus;
  jobId: string;
  qualities: ReadonlyArray<string>;
  sourceUrl?: string;
  sourceType?: string;
  recordingId?: string;
  durationSeconds?: number;
  event?: string;
  platform: 'LifeNest';
  createdAt: string;
  updatedAt: string;
  readyAt?: string;
  archivedAt?: string;
  replayReadyEvent: 'replay:ready';
  legacyReplayReadyEvent: 'replay.ready';
  tipping: TippingDto;
}

export interface SaveReplayDto {
  roomId?: string;
  creatorId?: string;
  title?: string;
  sourceUrl?: string;
  sourceType?: string;
  recordingId?: string;
  durationSeconds?: number;
  recordingStartedAt?: string;
  recordingStoppedAt?: string;
}

export interface ReplayJobDto {
  id: string;
  replayId: string;
  status: ReplayJobStatus;
  attempts: number;
  payload: JsonObject;
  events: ReadonlyArray<string>;
  createdAt: string;
  updatedAt: string;
  error?: string;
}

export type MedicalSearchDocumentType =
  | 'professional'
  | 'hospital'
  | 'laboratory'
  | 'storefront';

export interface MedicalSearchDocumentDto {
  id: string;
  type: MedicalSearchDocumentType;
  title: string;
  district?: DistrictCode | string;
  verified: boolean;
  rating?: number;
  moderationSafe: boolean;
  approved?: boolean;
  approvalStatus?: 'approved' | 'pending' | 'rejected';
  approvedBy?: string;
  approvedAt?: string;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
  languages?: ReadonlyArray<string>;
  facets?: Readonly<JsonObject>;
  tags: ReadonlyArray<string>;
}

export interface MedicalSearchResultDto extends MedicalSearchDocumentDto {
  distanceKm?: number;
  rankReasons: ReadonlyArray<string>;
  score: number;
  semanticScore?: number;
  textScore: number;
}

export interface MedicalSearchQueryDto {
  q?: string;
  district?: DistrictCode | string;
  type?: MedicalSearchDocumentType | 'pharmacy' | 'pharmacies';
  lat?: string;
  lng?: string;
  radiusKm?: string;
}

export interface MedicalProviderDiscoveryQueryContextDto {
  source?: string;
  reportId?: string;
  district?: DistrictCode | string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
}

export type MedicalProviderDiscoveryAllowedTypeDto = Extract<
  MedicalSearchDocumentType,
  'professional' | 'hospital'
>;

export interface MedicalProviderDiscoveryDisclosureDto {
  mode: 'professional_review';
  allowedTypes: ReadonlyArray<MedicalProviderDiscoveryAllowedTypeDto>;
  queryContext: MedicalProviderDiscoveryQueryContextDto;
  safetyCopy: string;
}

export interface MedicalProviderDiscoverySearchResponseDto {
  index: unknown;
  search: {
    query: string;
    filters: unknown;
    limit: number;
    ranking: unknown;
    results: ReadonlyArray<MedicalSearchResultDto>;
  };
  providerDiscovery: MedicalProviderDiscoveryDisclosureDto;
}

export type MarketplaceDiscoveryCardKindDto =
  | 'provider'
  | 'pharmacy'
  | 'storefront'
  | 'healthcare_worker'
  | 'wellness_provider'
  | 'healthcare_service'
  | 'product'
  | 'room'
  | 'replay';

export interface MarketplaceDiscoveryFiltersDto {
  query: string;
  district?: DistrictCode | string;
  type?: MarketplaceDiscoveryCardKindDto | 'professional' | 'hospital' | 'laboratory' | 'lab' | 'service';
  providerCategory?: string;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
  minPrice?: number;
  maxPrice?: number;
  escrowAvailable?: boolean;
  protectedCheckout?: boolean;
  verifiedOnly?: boolean;
  emergencyProviders?: boolean;
  homeVisits?: boolean;
  remoteConsultations?: boolean;
  specializations: ReadonlyArray<string>;
  languages: ReadonlyArray<string>;
  qualifications: ReadonlyArray<string>;
  availability?: string;
  dayNightAvailability?: 'day' | 'night';
  soloTeamPreference?: 'solo' | 'team';
  limit: number;
  offset: number;
}

export interface MarketplaceDiscoveryTrustBadgeDto {
  id: string;
  label: string;
  tone: 'trust' | 'safety' | 'commerce' | 'availability' | 'neutral';
}

export interface MarketplaceDiscoveryTrustDto {
  verified: boolean;
  verifiedProvider: boolean;
  verifiedPharmacy: boolean;
  moderationSafe: boolean;
  approved: boolean;
  escrowAvailable: boolean;
  protectedCheckoutAvailable: boolean;
  trustScore: number;
  safetyHistory: 'clear' | 'restricted';
  badges: ReadonlyArray<MarketplaceDiscoveryTrustBadgeDto>;
  approvedAt?: string;
}

export interface MarketplaceDiscoveryAvailabilityDto {
  availableNow: boolean;
  emergencyAvailable: boolean;
  homeVisits: boolean;
  remoteConsultations: boolean;
  dayNight: 'day' | 'night' | 'day_night' | 'unknown';
  teamPreference?: 'solo' | 'team';
  responseSpeed?: string;
  freshness?: string;
}

export interface MarketplaceDiscoveryCommerceDto {
  price?: number;
  currency?: string;
  escrowAvailable: boolean;
  protectedCheckoutAvailable: boolean;
  checkoutCopy?: string;
  stockStatus?: 'available' | 'low_stock' | 'out_of_stock' | 'not_applicable';
}

export interface MarketplaceDiscoveryHealthcareDto {
  specializations: ReadonlyArray<string>;
  languages: ReadonlyArray<string>;
  qualifications: ReadonlyArray<string>;
  yearsExperience?: number;
  completedVisits?: number;
  serviceRadiusKm?: number;
}

export interface MarketplaceDiscoveryCardDto {
  id: string;
  kind: MarketplaceDiscoveryCardKindDto;
  title: string;
  subtitle?: string;
  category?: string;
  providerCategory?: string;
  district?: DistrictCode | string;
  distanceKm?: number;
  rating?: number;
  score: number;
  rankReasons: ReadonlyArray<string>;
  routeTarget?: string;
  trust: MarketplaceDiscoveryTrustDto;
  availability: MarketplaceDiscoveryAvailabilityDto;
  commerce: MarketplaceDiscoveryCommerceDto;
  healthcare: MarketplaceDiscoveryHealthcareDto;
  tags: ReadonlyArray<string>;
  source: 'search' | 'storefronts' | 'recommendations';
}

export interface MarketplaceDiscoveryRailDto {
  id: string;
  title: string;
  items: ReadonlyArray<MarketplaceDiscoveryCardDto>;
}

export interface MarketplaceDiscoveryResponseDto {
  query: string;
  filters: MarketplaceDiscoveryFiltersDto;
  rankingVersion: 'discovery-core-v1';
  generatedAt: string;
  results: ReadonlyArray<MarketplaceDiscoveryCardDto>;
  rails: ReadonlyArray<MarketplaceDiscoveryRailDto>;
  pagination: {
    limit: number;
    offset: number;
    total: number;
    hasMore: boolean;
    nextOffset?: number;
  };
  analytics: {
    accepted: number;
    events: ReadonlyArray<{
      id: string;
      eventName: string;
    }>;
  };
  safetyCopy: string;
}

export type VerificationEvidenceDto = Readonly<JsonObject>;

export interface VerificationReviewInputDto {
  note?: string;
  reviewerId?: string;
  evidence?: JsonObject;
  reason?: string;
}

export interface VerificationReviewNoteDto {
  note: string;
  reviewerId?: string;
  status: VerificationStatus;
  evidence?: VerificationEvidenceDto;
  createdAt: string;
}

export interface VerificationSubmissionDto {
  subjectId?: string;
  subjectType: VerificationSubjectType;
  submittedBy?: string;
  credentialType?: string;
  documentIds?: ReadonlyArray<string>;
  expiresAt?: string;
  evidence?: JsonObject;
}

export interface VerificationRecordDto {
  id: string;
  subjectId: string;
  subjectType: VerificationSubjectType;
  submittedBy?: string;
  credentialType?: string;
  status: VerificationStatus;
  documentIds?: ReadonlyArray<string>;
  expiresAt?: string;
  trustBadge?: ProviderTrustBadgeDto;
  evidence?: VerificationEvidenceDto;
  notes: ReadonlyArray<string>;
  createdAt: string;
  updatedAt: string;
}

export type VerificationRequestDto = VerificationRecordDto;

export interface VerificationTransitionDto {
  note?: string;
  evidence?: JsonObject;
}

export interface ProfessionalLicenseVerificationDto {
  professionalId?: string;
  licenseNumber?: string;
}

export interface HospitalRegistrationVerificationDto {
  hospitalId?: string;
  registrationNumber?: string;
}

export interface HospitalDirectoryDto {
  id: string;
  name: string;
  address?: string;
  services: ReadonlyArray<string>;
  verificationStatus: VerificationStatus;
  status: VerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterHospitalDto {
  name?: string;
  address?: string;
  services?: ReadonlyArray<string>;
}

export interface LabDirectoryDto {
  id: string;
  name: string;
  address?: string;
  tests: ReadonlyArray<string>;
  verificationStatus: VerificationStatus;
  status: VerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterLabDto {
  name?: string;
  address?: string;
  tests?: ReadonlyArray<string>;
}

export interface PharmacyVerificationDto {
  id: string;
  pharmacyId: string;
  submittedBy?: string;
  status: VerificationStatus;
  verificationStatus: VerificationStatus;
  nafdacRequired: true;
  premisesLicense?: string;
  superintendentPharmacistLicense?: string;
  nafdacRegistrationNumbers: ReadonlyArray<string>;
  notes: ReadonlyArray<string>;
  createdAt: string;
  updatedAt: string;
}

export interface SubmitPharmacyVerificationDto {
  pharmacyId?: string;
  submittedBy?: string;
  premisesLicense?: string;
  superintendentPharmacistLicense?: string;
  nafdacRegistrationNumbers?: ReadonlyArray<string>;
}

export interface ProfessionalAvailabilityWindowDto {
  id: string;
  dayOfWeek: number;
  startsAt: string;
  endsAt: string;
  slotMinutes: number;
  timezone: string;
  modes: ReadonlyArray<ProfessionalConsultationMode>;
  location?: string;
  notes?: string;
  effectiveFrom?: string;
  effectiveUntil?: string;
}

export interface ProfessionalAvailabilityInputDto {
  dayOfWeek?: number;
  startsAt?: string;
  endsAt?: string;
  slotMinutes?: number;
  timezone?: string;
  mode?: ProfessionalConsultationMode;
  modes?: ReadonlyArray<ProfessionalConsultationMode>;
  location?: string;
  notes?: string;
  effectiveFrom?: string;
  effectiveUntil?: string;
}

export interface ProfessionalAvailabilityQueryDto {
  from?: string;
  to?: string;
  durationMinutes?: number;
  mode?: ProfessionalConsultationMode;
}

export interface ProfessionalAvailabilitySlotDto {
  professionalId: string;
  startsAt: string;
  endsAt: string;
  mode: ProfessionalConsultationMode;
  timezone: string;
  windowId: string;
}

export interface ProfessionalAvailabilityDecisionDto {
  professionalId: string;
  available: boolean;
  startsAt: string;
  endsAt: string;
  reason?: string;
  windowId?: string;
}

export interface ProviderPricingEntryDto {
  unit: ProviderPricingUnit;
  amount: number;
  currency: string;
  label?: string;
}

export interface ProviderEquipmentFamiliarityDto {
  tool: HealthcareToolKind;
  familiarity: 'beginner' | 'experienced' | 'certified';
}

export interface ProviderTrustBadgeDto {
  type: string;
  label: string;
  status: VerificationStatus;
  sourceCredentialIds: ReadonlyArray<string>;
  issuedAt?: string;
  expiresAt?: string;
}

export interface ProviderServiceOfferingDto {
  id: string;
  name: string;
  category: HealthcareProviderCategory | string;
  patientGroups: ReadonlyArray<PatientGroupSpecialization>;
  modes: ReadonlyArray<ProfessionalConsultationMode>;
  deliveryTypes: ReadonlyArray<ProviderDeliveryType>;
  urgencyTypes: ReadonlyArray<ProviderUrgencyType>;
  durationMinutes: number;
  pricing: ReadonlyArray<ProviderPricingEntryDto>;
  active: boolean;
}

export interface HealthcareMarketplaceProfileDto {
  providerCategories: ReadonlyArray<HealthcareProviderCategory | string>;
  primaryCategory: HealthcareProviderCategory | string;
  dynamicCategoryLabels: ReadonlyArray<string>;
  yearsOfExperience: number;
  languages: ReadonlyArray<string>;
  patientGroups: ReadonlyArray<PatientGroupSpecialization>;
  equipment: ReadonlyArray<ProviderEquipmentFamiliarityDto>;
  carePhilosophy?: string;
  pricing: ReadonlyArray<ProviderPricingEntryDto>;
  workPreferences: ReadonlyArray<ProviderWorkPreference>;
  shiftPreferences: ReadonlyArray<string>;
  serviceRadiusKm?: number;
  homeVisits: boolean;
  remoteConsultations: boolean;
  soloTeamPreference: 'solo' | 'team' | 'either';
  emergencyAvailability: boolean;
  trustBadges: ReadonlyArray<ProviderTrustBadgeDto>;
  escrowPreference: 'required' | 'preferred' | 'not_required' | 'not_configured';
  allowUnscheduledBookings: boolean;
  serviceOfferings: ReadonlyArray<ProviderServiceOfferingDto>;
  safetyReview: {
    moderationSafe: boolean;
    reviewRequired: boolean;
    reviewGate: 'none' | 'human_review' | 'medical_safety_review' | 'credential_review';
    signalCodes: ReadonlyArray<string>;
    publicGuidance: string;
  };
}

export interface ProfessionalDto {
  id: string;
  userId: string;
  role: string;
  displayName?: string;
  licenseNumber?: string;
  specialties: ReadonlyArray<string>;
  languages: ReadonlyArray<string>;
  tags: ReadonlyArray<string>;
  district?: DistrictCode | string;
  rating?: number;
  marketplaceProfile?: HealthcareMarketplaceProfileDto;
  evidence?: VerificationEvidenceDto;
  reviewNotes: ReadonlyArray<VerificationReviewNoteDto>;
  rejectionReason?: string;
  suspensionReason?: string;
  availabilitySchedule: ReadonlyArray<ProfessionalAvailabilityWindowDto>;
  verificationRequired: true;
  verificationStatus: VerificationStatus;
  status: VerificationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface OnboardProfessionalDto {
  userId?: string;
  displayName?: string;
  licenseNumber?: string;
  specialty?: string;
  specialties?: ReadonlyArray<string>;
  languages?: ReadonlyArray<string>;
  tags?: ReadonlyArray<string>;
  district?: DistrictCode | string;
  rating?: number;
  evidence?: JsonObject;
}

export interface SubscriptionDto {
  id: string;
  userId: string;
  creatorId?: string;
  storefrontId?: string;
  replayCourseId?: string;
  planType: SubscriptionPlanType;
  tier: SubscriptionTier;
  amount: number;
  currency: string;
  status: SubscriptionStatus;
  accessGranted: boolean;
  platformAmount: number;
  creatorAmount: number;
  platformPercentage: 40;
  creatorPercentage: 60;
  startedAt: string;
  renewsAt?: string;
  cancelledAt?: string;
}

export interface SubscribeDto {
  userId?: string;
  creatorId?: string;
  storefrontId?: string;
  replayCourseId?: string;
  planType?: SubscriptionPlanType;
  tier?: SubscriptionTier;
  amount?: number;
  currency?: 'NGN';
  status?: SubscriptionStatus;
}

export interface SubscriptionAccessCheckDto {
  userId?: string;
  creatorId?: string;
  replayCourseId?: string;
  storefrontId?: string;
}

export interface SubscriptionAccessResponseDto {
  userId?: string;
  accessGranted: boolean;
  subscriptionId?: string;
  planType?: SubscriptionPlanType;
  tier?: SubscriptionTier;
}

export interface SubscriptionRevenueSummaryDto {
  creatorId?: string;
  activeSubscriptions: number;
  grossAmount: number;
  platformAmount: number;
  creatorAmount: number;
  split: '40/60';
}

export interface CreatorEconomyEventDto {
  id: string;
  creatorId: string;
  type: CreatorEconomyEventType;
  amount: number;
  currency: string;
  platformAmount: number;
  creatorAmount: number;
  metadata?: JsonObject;
  createdAt: string;
}

export interface CreatorEconomyEventInputDto {
  creatorId?: string;
  type?: CreatorEconomyEventType;
  amount?: number;
  currency?: 'NGN';
  metadata?: JsonObject;
}

export interface CreatorMetricsDto {
  creatorId?: string;
  subscribers: number;
  roomRentals: number;
  replayPurchases: number;
  tips: number;
  monthlyRevenue: number;
  platformRevenue: number;
  split: '40/60';
  events: ReadonlyArray<CreatorEconomyEventDto>;
}

export interface CreatorCanHostDto {
  creatorId: string;
  canHost: boolean;
  activeRoomRentals: number;
  rule: string;
}

export interface AwarenessPolicyDto {
  diagnosticLanguageAllowed: false;
  clinicalEligibilityDecision: 'verified_facility_only';
  amplificationCurrency: 'nestpulse';
  misinformationAmplification: 'blocked';
  donorPrivacy: 'contact_consent_required';
  supportedImpactTypes: ReadonlyArray<AwarenessImpactType>;
  bloodTypes: ReadonlyArray<BloodType>;
  lowBandwidthReady: boolean;
}

export interface AwarenessCampaignDto {
  id: string;
  title: string;
  topic: string;
  status: AwarenessCampaignStatus;
  countryCode: string;
  region: string;
  languageCodes: ReadonlyArray<string>;
  summary: string;
  safetyLabel: string;
  communityAmplifiers: number;
  nestPulseAmplification: number;
  impact: Readonly<Record<AwarenessImpactType, number>>;
  createdAt: string;
  endsAt?: string;
}

export interface AwarenessCampaignQueryDto {
  status?: AwarenessCampaignStatus;
}

export interface AmplifyAwarenessCampaignDto {
  amountCoins?: number;
}

export interface AwarenessCampaignAmplifyResultDto {
  accepted: boolean;
  campaign: AwarenessCampaignDto;
  policy: {
    paidBoostHasDiminishingReturns: true;
    unsafeAmplificationBlocked: true;
  };
}

export interface AwarenessImpactSummaryDto {
  generatedAt: string;
  totalLivesTouched: number;
  impact: Readonly<Record<AwarenessImpactType, number>>;
  campaigns: number;
}

export interface BloodDonationRequestDto {
  id: string;
  bloodTypes: ReadonlyArray<BloodType>;
  facilityName: string;
  city: string;
  urgency: BloodUrgency;
  unitsNeeded: number;
  contactWindow: string;
  safetyNote: string;
  createdAt: string;
}

export interface BloodDonationRequestQueryDto {
  urgency?: BloodUrgency;
}

export interface BloodDonationSummaryDto {
  activeRequests: number;
  criticalRequests: number;
  donorPledges: number;
  neededUnitsByBloodType: Readonly<Record<BloodType, number>>;
  safetyNote: string;
}

export interface DonorPledgeInputDto {
  userId?: string;
  bloodType?: BloodType;
  city?: string;
  requestId?: string;
  contactConsent?: boolean;
}

export interface DonorPledgeDto {
  id: string;
  userId: string;
  bloodType: BloodType;
  city: string;
  requestId?: string;
  contactConsent: true;
  status: 'received' | 'matched_pending_review';
  safetyNote: string;
  createdAt: string;
}

export interface DonorPledgeResponseDto {
  accepted: boolean;
  pledge: DonorPledgeDto;
}

export interface NotificationDto {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  channels: ReadonlyArray<NotificationChannel>;
  priority: NotificationPriority;
  tags: ReadonlyArray<NotificationTag>;
  safetyCritical: boolean;
  pacing: NotificationPacingDto;
  status: NotificationStatus;
  metadata?: JsonObject;
  createdAt: string;
  scheduledFor?: string;
  deliveredAt?: string;
  readAt?: string;
  failureReason?: string;
}

export interface NotificationQuietHoursDto {
  active: boolean;
  startsAt?: string;
  endsAt?: string;
  timezone?: string;
}

export interface NotificationPacingDto {
  priority: NotificationPriority;
  safetyCritical: boolean;
  deferPolicy: NotificationDeferPolicy;
  quietHours: NotificationQuietHoursDto;
  deferred: boolean;
  deferUntil?: string;
  overrideReason?: NotificationSafetyOverrideReason;
}

export interface EnqueueNotificationDto {
  userId?: string;
  type?: NotificationType;
  title?: string;
  body?: string;
  channels?: ReadonlyArray<NotificationChannel>;
  priority?: NotificationPriority;
  tags?: ReadonlyArray<NotificationTag>;
  safetyCritical?: boolean;
  quietHours?: Partial<NotificationQuietHoursDto>;
  deferPolicy?: NotificationDeferPolicy;
  deferUntil?: string;
  metadata?: JsonObject;
  deliverNow?: boolean;
}

export interface UnreadNotificationCountDto {
  userId: string;
  unread: number;
}

export interface MarkNotificationFailedDto {
  failureReason?: string;
}

export interface ModerationCaseDto {
  id: string;
  severity: ModerationSeverity;
  subjectId: string;
  reason: string;
  status:
    | 'open'
    | 'in_review'
    | 'triaged'
    | 'resolved'
    | 'dismissed'
    | 'escalated'
    | 'crisis_escalated'
    | 'medical_escalated';
  version?: number;
}

export type CreatorUploadSubmissionStatus =
  | 'metadata_changes_required'
  | 'moderator_review_queued'
  | 'medical_review_required'
  | 'safety_escalated';

export type CreatorUploadReviewGate =
  | 'metadata_changes'
  | 'human_review'
  | 'medical_safety_review'
  | 'crisis_escalation';

export interface CreatorUploadMetadataInputDto {
  uploadId?: string;
  creatorId?: string;
  title?: string;
  caption?: string;
  category?: string;
  district?: DistrictCode | string;
  tags?: ReadonlyArray<string>;
  healthClaims?: ReadonlyArray<string>;
  declaresHealthClaim?: boolean;
  visibility?: 'private' | 'followers' | 'public';
}

export interface CreatorUploadModerationSubmissionDto {
  resultType: 'creator_upload_metadata_submission';
  submissionId: string;
  status: CreatorUploadSubmissionStatus;
  reviewGate: CreatorUploadReviewGate;
  metadataOnly: true;
  mediaAccepted: false;
  mediaUploadState: 'not_requested' | 'deferred_until_review';
  publishAllowed: false;
  amplificationAllowed: false;
  reviewRequired: boolean;
  humanReviewRequired: boolean;
  healthClaimReviewRequired: boolean;
  safeResponseRequired: boolean;
  moderationCaseId?: string;
  severity: ModerationSeverity;
  signalCodes: ReadonlyArray<string>;
  requiredActions: ReadonlyArray<string>;
  publicGuidance: string;
  receivedAt: string;
}

export interface EscrowFeeTierDto {
  id?: string;
  minAmount: number;
  maxAmount?: number;
  feeAmount: number;
  currency?: string;
  active?: boolean;
}

export interface TransactionProtectionPolicyDto {
  scope: TransactionProtectionPolicyScope;
  scopeId: string;
  mode: TransactionProtectionMode;
  metadata?: JsonObject;
}

export interface ProtectedTransactionQuoteDto {
  amount: number;
  currency: string;
  protectionMode: TransactionProtectionMode;
  useEscrow: boolean;
  escrowFeeAmount: number;
  totalPaymentAmount: number;
  trustSignals: ReadonlyArray<TrustSignalCode>;
}

export interface ProtectedCheckoutInputDto {
  amount: number;
  currency?: string;
  provider?: PaymentProvider;
  productId?: string;
  categoryId?: string;
  requestedMode?: TransactionProtectionMode;
  protectionPreference?: 'direct' | 'escrow';
  buyerId?: string;
  recipientId?: string;
  recipientType?: PaymentRecipientType;
  entityType?: ProtectedTransactionEntityType;
  entityId?: string;
  purpose?: Exclude<PaymentPurpose, 'wallet_topup'>;
  email?: string;
  callbackUrl?: string;
  autoReleaseHours?: number;
  paymentExpiresMinutes?: number;
  metadata?: JsonObject;
}

export interface ProtectedTransactionDto {
  id: string;
  protectedReference: string;
  paymentReference?: string;
  buyerId: string;
  recipientId: string;
  recipientType: PaymentRecipientType;
  entityType: ProtectedTransactionEntityType;
  entityId: string;
  status: EscrowTransactionStatus;
  protectionMode: TransactionProtectionMode;
  principalAmount: number;
  escrowFeeAmount: number;
  totalPaymentAmount: number;
  currency: string;
  autoReleaseAt?: string;
  paymentExpiresAt?: string;
  fundedAt?: string;
  releasedAt?: string;
  disputedAt?: string;
  metadata?: JsonObject;
  createdAt: string;
  updatedAt: string;
}

export interface EscrowReleaseChallengeDto {
  id: string;
  escrowId: string;
  method: EscrowReleaseMethod;
  expiresAt: string;
  usedAt?: string;
  attempts: number;
  actorId?: string;
  metadata?: JsonObject;
  createdAt: string;
  secret?: string;
  qrPayload?: string;
}

export interface EscrowReleaseAttemptDto {
  id: string;
  escrowId: string;
  challengeId?: string;
  method: EscrowReleaseMethod;
  status: EscrowReleaseAttemptStatus;
  idempotencyKey: string;
  actorId?: string;
  failureReason?: string;
  metadata?: JsonObject;
  createdAt: string;
}

export interface EscrowDisputeDto {
  id: string;
  escrowId: string;
  openedById: string;
  status: EscrowDisputeStatus;
  reason: string;
  severity: EscrowDisputeSeverity;
  escalationTier?: string;
  resolution?: JsonObject;
  metadata?: JsonObject;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string;
}

export interface TrustSignalSnapshotDto {
  id: string;
  escrowId?: string;
  entityType: ProtectedTransactionEntityType;
  entityId: string;
  signal: TrustSignalCode;
  active: boolean;
  metadata?: JsonObject;
  createdAt: string;
}

export interface VisitSafetySessionDto {
  id: string;
  participantId: string;
  providerId?: string;
  entityType?: ProtectedTransactionEntityType;
  entityId?: string;
  status: VisitSafetySessionStatus;
  expectedStartedAt?: string;
  expectedDurationMinutes?: number;
  checkedInAt?: string;
  checkedOutAt?: string;
  durationSeconds?: number;
  suspicious: boolean;
  suspiciousReasons: ReadonlyArray<string>;
  noCheckoutDetectedAt?: string;
  metadata?: JsonObject;
  createdAt: string;
  updatedAt: string;
}

export interface VisitSafetyLogDto {
  id: string;
  sessionId: string;
  eventType: VisitSafetyEventType;
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  actorId?: string;
  metadata?: JsonObject;
  createdAt: string;
}
