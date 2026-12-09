import type {
  ActiveEntityDto,
  AnalyticsReportDto,
  AuthResponseDto as ContractAuthResponseDto,
  AuthUserDto as ContractAuthUserDto,
  CreatorUploadMetadataInputDto,
  CreatorUploadModerationSubmissionDto,
  EscrowDisputeDto as ContractEscrowDisputeDto,
  EscrowDisputeSeverity,
  EscrowDisputeStatus,
  EscrowFeeTierDto,
  EscrowReleaseAttemptDto,
  EscrowReleaseAttemptStatus,
  EscrowReleaseChallengeDto,
  EscrowReleaseMethod,
  EscrowTransactionStatus as ContractEscrowTransactionStatus,
  HealthcareRoomModerationReportDto,
  HospitalDirectoryDto,
  HospitalRegistrationVerificationDto,
  JsonObject,
  LoginDto,
  ModerationCaseDto as ContractModerationCaseDto,
  ModerationSeverity as ContractModerationSeverity,
  PaymentProvider,
  PaymentPurpose,
  PaymentRecipientType,
  PaymentReconciliationInputDto,
  PaymentReconciliationReportDto,
  PaymentRefundAccountingDto,
  PaymentRefundDto,
  PaymentRefundReconciliationCaseDto,
  PaymentStatus,
  PaymentTransactionDto,
  ReconcileRefundInputDto,
  RefundStatus,
  UnresolvedRefundsResponseDto,
  InitiateRefundDto,
  ProfessionalLicenseVerificationDto,
  ProtectedCheckoutInputDto,
  ProtectedTransactionDto as ContractProtectedTransactionDto,
  WebhookReceiptDto,
  ProtectedTransactionEntityType,
  ProtectedTransactionQuoteDto,
  RefreshSessionDto,
  RefreshTokenDto,
  ReplayDto,
  RoomAnalyticsDto,
  RoomDto,
  TransactionProtectionMode,
  TransactionProtectionPolicyDto,
  TransactionProtectionPolicyScope,
  TrustSignalCode,
  TrustSignalSnapshotDto,
  UserRole,
  VerificationEvidenceDto,
  VerificationRecordDto as ContractVerificationRecordDto,
  VerificationRequestDto as ContractVerificationRequestDto,
  VerificationReviewInputDto,
  VerificationStatus,
  VerificationSubjectType,
  VerificationSubmissionDto,
  VerificationTransitionDto,
  VisitSafetyEventType,
  VisitSafetyLogDto,
  VisitSafetySessionDto,
  VisitSafetySessionStatus,
} from '@lifenest/contracts';

export type {
  ActiveEntityDto,
  AnalyticsReportDto,
  CreatorUploadMetadataInputDto,
  CreatorUploadModerationSubmissionDto,
  EscrowDisputeSeverity,
  EscrowDisputeStatus,
  EscrowFeeTierDto,
  EscrowReleaseAttemptDto,
  EscrowReleaseAttemptStatus,
  EscrowReleaseChallengeDto,
  EscrowReleaseMethod,
  HealthcareRoomModerationReportDto,
  HospitalDirectoryDto,
  HospitalRegistrationVerificationDto,
  JsonObject,
  LoginDto,
  PaymentProvider,
  PaymentPurpose,
  PaymentRecipientType,
  PaymentReconciliationInputDto,
  PaymentReconciliationReportDto,
  PaymentRefundAccountingDto,
  PaymentRefundDto,
  PaymentRefundReconciliationCaseDto,
  PaymentStatus,
  PaymentTransactionDto,
  ReconcileRefundInputDto,
  RefundStatus,
  UnresolvedRefundsResponseDto,
  InitiateRefundDto,
  ProfessionalLicenseVerificationDto,
  ProtectedCheckoutInputDto,
  ProtectedTransactionEntityType,
  WebhookReceiptDto,
  ProtectedTransactionQuoteDto,
  RefreshSessionDto,
  RefreshTokenDto,
  ReplayDto,
  RoomAnalyticsDto,
  RoomDto,
  TransactionProtectionMode,
  TransactionProtectionPolicyDto,
  TransactionProtectionPolicyScope,
  TrustSignalCode,
  TrustSignalSnapshotDto,
  UserRole,
  VerificationEvidenceDto,
  VerificationReviewInputDto,
  VerificationStatus,
  VerificationSubjectType,
  VerificationSubmissionDto,
  VerificationTransitionDto,
  VisitSafetyEventType,
  VisitSafetyLogDto,
  VisitSafetySessionDto,
  VisitSafetySessionStatus,
};

export type AuthUserDto = ContractAuthUserDto;
export type AuthResponseDto = ContractAuthResponseDto;
export type ModerationSeverity = ContractModerationSeverity;
export type EscrowTransactionStatus = ContractEscrowTransactionStatus;
export type ProtectedTransactionDto = ContractProtectedTransactionDto;
export type EscrowDisputeDto = ContractEscrowDisputeDto;

export type AdminRole = 'admin' | 'moderator';

export type AuthRole = AdminRole | UserRole | string;

export interface AdminUser extends Omit<ContractAuthUserDto, 'role'> {
  readonly role: AuthRole;
  readonly verificationStatus?: string;
}

export interface AdminAuthResponse extends Omit<ContractAuthResponseDto, 'user'> {
  readonly session: RefreshSessionDto;
  readonly user: AdminUser;
}

export type AdminAuthResponseDto = AdminAuthResponse;

export type AdminHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export type AdminAuthMode = 'required' | 'optional' | 'none';

export type AdminResponseType = 'json' | 'text' | 'blob' | 'arrayBuffer' | 'void';

export type AdminQueryPrimitive = string | number | boolean;

export type AdminQueryValue =
  | AdminQueryPrimitive
  | ReadonlyArray<AdminQueryPrimitive>
  | null
  | undefined;

export type AdminQueryParams = Record<string, AdminQueryValue>;

export type AdminApiErrorKind =
  | 'http'
  | 'network'
  | 'timeout'
  | 'abort'
  | 'parse'
  | 'auth'
  | 'unknown';

export interface AdminApiErrorShape {
  readonly name: 'AdminApiError';
  readonly kind: AdminApiErrorKind;
  readonly message: string;
  readonly statusCode?: number;
  readonly requestId?: string;
  readonly path?: string;
  readonly method?: string;
  readonly timestamp?: string;
  readonly details?: unknown;
  readonly retryable: boolean;
}

export interface AdminBackendErrorPayload {
  readonly statusCode?: number;
  readonly requestId?: string;
  readonly path?: string;
  readonly method?: string;
  readonly timestamp?: string;
  readonly error?:
    | string
    | {
        readonly message?: string | ReadonlyArray<string>;
        readonly error?: string;
        readonly statusCode?: number;
        readonly [key: string]: unknown;
      };
}

export interface AdminApiRetryOptions {
  readonly attempts?: number;
  readonly delayMs?: number;
  readonly maxDelayMs?: number;
  readonly backoffFactor?: number;
  readonly retryOn?: (error: AdminApiErrorShape, attempt: number) => boolean;
}

export interface AdminAuthTokens {
  readonly accessToken: string;
  readonly refreshToken?: string;
}

export interface AdminApiAuthProvider {
  readonly getAccessToken?: () => string | null | undefined | Promise<string | null | undefined>;
  readonly getRefreshToken?: () => string | null | undefined | Promise<string | null | undefined>;
  readonly onTokensChanged?: (
    tokens: AdminAuthTokens | undefined,
    response?: AdminAuthResponseDto,
  ) => void | Promise<void>;
  readonly onUnauthorized?: (error: AdminApiErrorShape) => void | Promise<void>;
}

export interface AdminApiClientConfig {
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
  readonly credentials?: RequestCredentials;
  readonly auth?: AdminApiAuthProvider;
  readonly fetch?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  readonly autoRefresh?: boolean;
  readonly deviceId?: string;
  readonly defaultHeaders?: HeadersInit;
}

export interface AdminApiRequestOptions<TBody = unknown> {
  readonly method?: AdminHttpMethod;
  readonly body?: TBody;
  readonly query?: AdminQueryParams;
  readonly headers?: HeadersInit;
  readonly auth?: AdminAuthMode;
  readonly timeoutMs?: number;
  readonly responseType?: AdminResponseType;
  readonly retry?: AdminApiRetryOptions | boolean;
  readonly signal?: AbortSignal;
  readonly credentials?: RequestCredentials;
  readonly skipAuthRefresh?: boolean;
}

export interface AdminRequestOptions {
  readonly method?: AdminHttpMethod;
  readonly body?: unknown;
  readonly token?: string;
  readonly timeoutMs?: number;
  readonly retries?: number;
  readonly query?: AdminQueryParams;
}

export type AdminApiPathParams = Record<string, string | number>;

export interface AdminLogoutResponseDto {
  readonly loggedOut: boolean;
  readonly alreadyRevoked?: boolean;
  readonly session?: RefreshSessionDto;
}

export interface AdminRevokeSessionsResponseDto {
  readonly userId?: string;
  readonly deviceId?: string;
  readonly revokedCount: number;
  readonly sessions: ReadonlyArray<RefreshSessionDto>;
}

export interface AdminOtpRequestDto {
  readonly email: string;
  readonly purpose?: string;
}

export interface AdminOtpRequestResponseDto {
  readonly email: string;
  readonly purpose: string;
  readonly expiresAt: string;
  readonly devCode?: string;
}

export interface AdminOtpVerifyDto extends AdminOtpRequestDto {
  readonly code: string;
}

export interface AdminOtpVerifyResponseDto {
  readonly verified: boolean;
  readonly email: string;
  readonly purpose: string;
}

export type ModerationCaseStatus =
  | ContractModerationCaseDto['status']
  | 'in_review'
  | 'crisis_escalated'
  | 'medical_escalated'
  | 'dismissed';

export type AdminModerationCaseStatus = ModerationCaseStatus;

export type ModerationCaseAction =
  | 'approve'
  | 'reject'
  | 'escalate'
  | 'resolve'
  | 'lock'
  | 'unlock';

export type ModerationEscalationStatus =
  | 'none'
  | 'moderator_review'
  | 'medical_safety_review'
  | 'crisis_response'
  | 'emergency_care'
  | 'human_review'
  | 'medical_escalation'
  | 'crisis_escalation'
  | string;

export type AdminModerationReviewOutcome =
  | 'allowed'
  | 'review_required'
  | 'blocked'
  | 'escalated'
  | string;

export type AdminModerationEscalationStatus = ModerationEscalationStatus;

export interface ModerationSignalDto {
  readonly code: string;
  readonly severity: ModerationSeverity;
  readonly matchedTerms: ReadonlyArray<string>;
  readonly message: string;
}

export type AdminModerationSignalDto = ModerationSignalDto;

export interface ModerationCaseDto
  extends Pick<ContractModerationCaseDto, 'id' | 'severity'>,
    Partial<Pick<ContractModerationCaseDto, 'subjectId' | 'reason'>> {
  readonly type?: string;
  readonly status: ModerationCaseStatus;
  readonly source?: string;
  readonly content?: string;
  readonly signals?: ReadonlyArray<ModerationSignalDto>;
  readonly escalationRequired?: boolean;
  readonly escalationStatus?: ModerationEscalationStatus;
  readonly humanReviewRequired?: boolean;
  readonly safeResponseRequired?: boolean;
  readonly amplificationLocked?: boolean;
  readonly report?: {
    readonly reason: string;
    readonly reporterId?: string;
    readonly targetId?: string;
    readonly targetType: string;
    readonly receivedAt: string;
  };
  readonly supportGroupSafety?: JsonObject;
  readonly medicalGuardrail?: JsonObject;
  readonly lastAction?: {
    readonly action: ModerationCaseAction;
    readonly actorId?: string;
    readonly actorRole?: string;
    readonly at: string;
    readonly note?: string;
  };
  readonly createdAt?: string;
  readonly updatedAt?: string;
  readonly history?: ReadonlyArray<{
    readonly status: ModerationCaseStatus;
    readonly at: string;
    readonly note?: string;
    readonly action?: ModerationCaseAction;
    readonly actorId?: string;
    readonly actorRole?: string;
    readonly amplificationLocked?: boolean;
  }>;
}

export type AdminModerationCaseDto = ModerationCaseDto;

export interface AdminModerationTextInputDto {
  readonly content: string;
}

export interface AdminModerationAssessmentDto {
  readonly allowed: boolean;
  readonly amplificationAllowed: boolean;
  readonly reviewOutcome: AdminModerationReviewOutcome;
  readonly misinformationReview: unknown;
  readonly severity: ModerationSeverity;
  readonly signals: ReadonlyArray<ModerationSignalDto>;
  readonly escalationRequired: boolean;
  readonly escalationStatus: ModerationEscalationStatus;
  readonly humanReviewRequired: boolean;
  readonly safeResponseRequired: boolean;
  readonly caseCreated?: boolean;
  readonly case?: ModerationCaseDto;
  readonly publicGuidance?: string;
  readonly [key: string]: unknown;
}

export interface AdminModerationCaseListQuery extends AdminQueryParams {
  readonly status?: ModerationCaseStatus;
}

export interface AdminModerationCaseTransitionDto {
  readonly status: ModerationCaseStatus;
  readonly note?: string;
}

export type AdminVerificationSubjectType = VerificationSubjectType | 'storefront';

export interface VerificationRecordDto
  extends Omit<ContractVerificationRecordDto, 'status' | 'subjectType'> {
  readonly status: VerificationStatus | string;
  readonly subjectType: AdminVerificationSubjectType | string;
}

export type AdminVerificationRecordDto = VerificationRecordDto;

export interface AdminVerificationRequestDto
  extends Omit<ContractVerificationRequestDto, 'status' | 'subjectType'> {
  readonly status: VerificationStatus | string;
  readonly subjectType: AdminVerificationSubjectType | string;
}

export interface AdminVerificationSubmissionDto
  extends Omit<VerificationSubmissionDto, 'subjectType'> {
  readonly subjectType: AdminVerificationSubjectType;
}

export interface AdminVerificationListQuery extends AdminQueryParams {
  readonly status?: VerificationStatus | string;
  readonly subjectType?: AdminVerificationSubjectType;
}

export interface AdminVerificationExpiringQuery extends AdminQueryParams {
  readonly withinDays?: number;
}

export interface AdminVerificationSubjectTrustDto {
  readonly subjectType: AdminVerificationSubjectType;
  readonly subjectId: string;
  readonly verificationState: VerificationStatus | string;
  readonly directoryEligible: boolean;
  readonly consultationEligible: boolean;
  readonly trustBadges: ReadonlyArray<JsonObject>;
  readonly lastVerifiedAt?: string;
  readonly verifiedUntil?: string;
}

export interface AdminCredentialUploadIntentInputDto {
  readonly ownerId?: string;
  readonly subjectId: string;
  readonly subjectType?: AdminVerificationSubjectType;
  readonly credentialType?: string;
  readonly sha256: string;
  readonly mimeType: string;
  readonly filename?: string;
  readonly sizeBytes?: number;
}

export interface AdminCredentialUploadIntentDto {
  readonly document?: {
    readonly id?: string;
    readonly subjectId?: string;
    readonly subjectType?: string;
    readonly credentialType?: string;
    readonly objectKey?: string;
    readonly sha256?: string;
    readonly mimeType?: string;
    readonly filename?: string;
    readonly scanStatus?: string;
    readonly moderationStatus?: string;
    readonly private?: boolean;
    readonly createdAt?: string;
  };
  readonly upload?: {
    readonly objectKey?: string;
    readonly allowed?: boolean;
    readonly scanStatus?: string;
    readonly moderationStatus?: string;
    readonly signedUrl?: unknown;
  };
}

export interface AdminCredentialDocumentStatusInputDto {
  readonly scanStatus?: string;
  readonly moderationStatus?: string;
  readonly note?: string;
  readonly metadata?: JsonObject;
}

export interface AdminProtectedTransactionListQuery extends AdminQueryParams {
  readonly status?: EscrowTransactionStatus;
}

export interface AdminProtectedCheckoutResponseDto {
  readonly mode: 'escrow';
  readonly quote: ProtectedTransactionQuoteDto;
  readonly transaction: ProtectedTransactionDto;
  readonly paymentIntent: unknown;
  readonly nextActions: ReadonlyArray<string>;
  readonly trustSignals: ReadonlyArray<TrustSignalSnapshotDto>;
}

export interface AdminConfigureFeeTiersDto {
  readonly tiers: ReadonlyArray<EscrowFeeTierDto>;
}

export type AdminTransactionProtectionPolicyInputDto = TransactionProtectionPolicyDto;

export interface AdminRunTimeoutsInputDto {
  readonly now?: string;
}

export interface AdminRunTimeoutsResponseDto {
  readonly checkedAt: string;
  readonly expired: ReadonlyArray<ProtectedTransactionDto>;
  readonly autoReleased: ReadonlyArray<unknown>;
}

export interface AdminReconciliationReportInputDto {
  readonly status?: EscrowTransactionStatus;
  readonly from?: string;
  readonly to?: string;
}

export interface AdminReconciliationReportDto {
  readonly id?: string;
  readonly createdAt?: string;
  readonly generatedAt?: string;
  readonly filters?: Readonly<Record<string, unknown>>;
  readonly summary: {
    readonly status?: EscrowTransactionStatus;
    readonly from?: string;
    readonly to?: string;
    readonly escrowCount: number;
    readonly totals: JsonObject;
    readonly byStatus?: Record<string, number>;
    readonly releasedWithoutPayment?: ReadonlyArray<string>;
    readonly disputedHeld?: ReadonlyArray<string>;
    readonly staleReleasePending?: ReadonlyArray<string>;
    readonly staleReleasePendingCount?: number;
    readonly disputedCount?: number;
  };
  readonly records: ReadonlyArray<ProtectedTransactionDto>;
}

export type EscrowReconciliationReportDto = AdminReconciliationReportDto;

export interface AdminCreateReleaseChallengeDto {
  readonly method?: EscrowReleaseMethod;
  readonly ttlMinutes?: number;
  readonly actorId?: string;
  readonly metadata?: JsonObject;
}

export interface AdminReleaseProtectedTransactionDto {
  readonly method?: EscrowReleaseMethod;
  readonly challengeId?: string;
  readonly secret?: string;
  readonly idempotencyKey?: string;
  readonly actorId?: string;
  readonly actorRole?: UserRole | string;
  readonly metadata?: JsonObject;
}

export interface AdminOpenEscrowDisputeDto {
  readonly openedById?: string;
  readonly reason: string;
  readonly severity?: EscrowDisputeSeverity;
  readonly escalationTier?: string;
  readonly metadata?: JsonObject;
}

export interface AdminCreateDisputeEvidenceDto {
  readonly sha256: string;
  readonly evidenceType?: string;
  readonly mimeType?: string;
  readonly contentType?: string;
  readonly filename?: string;
  readonly submittedById?: string;
  readonly actorRole?: UserRole | string;
  readonly metadata?: JsonObject;
}

export interface AdminDisputeEvidenceUploadResponseDto {
  readonly dispute: EscrowDisputeDto;
  readonly evidence: JsonObject;
  readonly uploadIntent: unknown;
}

export interface AdminTransitionEscrowDisputeDto {
  readonly status?: EscrowDisputeStatus;
  readonly actorId?: string;
  readonly actorRole?: UserRole | string;
  readonly resolution?: JsonObject;
  readonly metadata?: JsonObject;
}

export interface AdminTransitionEscrowDisputeResponseDto {
  readonly dispute: EscrowDisputeDto;
}

export type AdminApiLoadStatus = 'idle' | 'loading' | 'success' | 'error';

export type AdminApiLoadable<TData> =
  | {
      readonly status: 'idle';
      readonly data?: TData;
      readonly error?: undefined;
      readonly updatedAt?: undefined;
    }
  | {
      readonly status: 'loading';
      readonly data?: TData;
      readonly error?: undefined;
      readonly updatedAt?: undefined;
    }
  | {
      readonly status: 'success';
      readonly data: TData;
      readonly error?: undefined;
      readonly updatedAt: string;
    }
  | {
      readonly status: 'error';
      readonly data?: TData;
      readonly error: AdminApiErrorShape;
      readonly updatedAt: string;
    };

export type AdminHospitalReviewAction = 'review' | 'approve' | 'reject' | 'suspend';

export interface AdminHospitalListQuery extends AdminQueryParams {
  readonly status?: VerificationStatus | string;
}

export type AdminWalletAccountType =
  | 'customer'
  | 'creator'
  | 'professional'
  | 'store'
  | 'storefront'
  | 'platform';

export type AdminWalletPayoutStatus =
  | 'requested'
  | 'approved'
  | 'processing'
  | 'paid'
  | 'failed'
  | 'cancelled';

export type AdminWalletSettlementPurpose =
  | 'order'
  | 'consultation'
  | 'subscription'
  | 'room_rental'
  | 'tip'
  | 'wallet_topup'
  | 'other';

export type AdminWalletSettlementKind = 'payment' | 'subscription' | 'room_rental';

export interface AdminWalletSettlementInputDto {
  readonly amount: number;
  readonly recipientId: string;
  readonly recipientType: AdminWalletAccountType | string;
  readonly reference?: string;
  readonly currency?: string;
  readonly purpose?: AdminWalletSettlementPurpose | string;
  readonly subscriptionId?: string;
  readonly roomRentalId?: string;
  readonly metadata?: JsonObject;
}

export interface AdminWalletSettlementResultDto {
  readonly grossAmount: number;
  readonly platformFee: number;
  readonly creatorAmount: number;
  readonly platformPercentage?: number;
  readonly recipientPercentage?: number;
  readonly reference: string;
  readonly currency: string;
  readonly platformEntry?: JsonObject;
  readonly recipientEntry?: JsonObject;
}

export interface AdminWalletCreditInputDto {
  readonly amount: number;
  readonly reason?: string;
  readonly reference?: string;
  readonly idempotencyKey?: string;
  readonly currency?: string;
  readonly metadata?: JsonObject;
}

export interface AdminWalletLedgerEntryDto {
  readonly id: string;
  readonly accountId: string;
  readonly accountType?: string;
  readonly direction?: string;
  readonly amount: number;
  readonly currency?: string;
  readonly reference?: string;
  readonly reason?: string;
  readonly balanceAfter?: number;
  readonly createdAt?: string;
  readonly [key: string]: unknown;
}

export interface AdminWalletAccountDto {
  readonly accountId: string;
  readonly accountType?: string;
  readonly availableBalance?: number;
  readonly pendingBalance?: number;
  readonly currency?: string;
  readonly ledger?: ReadonlyArray<AdminWalletLedgerEntryDto>;
  readonly [key: string]: unknown;
}

export interface AdminPaymentTransactionListQuery extends AdminQueryParams {
  readonly provider?: PaymentProvider | string;
  readonly status?: PaymentStatus | string;
  readonly from?: string;
  readonly to?: string;
}

export interface AdminWebhookReceiptDto extends WebhookReceiptDto {
  readonly processingStatus?: string;
  readonly receivedCount?: number;
  readonly duplicateCount?: number;
  readonly processingAttempts?: number;
  readonly lastReceivedAt?: string;
  readonly transactionReference?: string;
  readonly providerEvent?: string;
  readonly providerStatus?: string;
  readonly lastError?: string;
  readonly [key: string]: unknown;
}

export interface AdminWebhookReceiptProviderSummaryDto {
  readonly receiptCount: number;
  readonly duplicateCount: number;
  readonly verifiedSignatureCount: number;
  readonly unverifiedSignatureCount: number;
  readonly retryableCount: number;
  readonly failedCount: number;
}

export interface AdminWebhookReceiptSummaryDto {
  readonly generatedAt: string;
  readonly provider?: PaymentProvider | string;
  readonly receiptCount: number;
  readonly duplicateCount: number;
  readonly verifiedSignatureCount: number;
  readonly unverifiedSignatureCount: number;
  readonly retryableCount: number;
  readonly failedCount: number;
  readonly byProvider?: Readonly<Record<string, AdminWebhookReceiptProviderSummaryDto>>;
}

export interface AdminWebhookIdempotencyStatusDto {
  readonly provider: PaymentProvider | string;
  readonly eventId: string;
  readonly key: string;
  readonly processed: boolean;
  readonly duplicateWouldBeIgnored: boolean;
  readonly receipt?: AdminWebhookReceiptDto;
}

export interface AdminWalletPayoutHistoryEntryDto {
  readonly status: AdminWalletPayoutStatus | string;
  readonly at: string;
  readonly providerReference?: string;
  readonly failureReason?: string;
}

export interface AdminWalletPayoutDto {
  readonly id: string;
  readonly reference: string;
  readonly accountId: string;
  readonly accountType: AdminWalletAccountType | string;
  readonly amount: number;
  readonly currency: string;
  readonly status: AdminWalletPayoutStatus | string;
  readonly provider?: string;
  readonly providerReference?: string;
  readonly requestedAt: string;
  readonly updatedAt: string;
  readonly history?: ReadonlyArray<AdminWalletPayoutHistoryEntryDto>;
}

export interface AdminWalletPayoutTransitionInputDto {
  readonly status: AdminWalletPayoutStatus;
  readonly reference?: string;
  readonly providerReference?: string;
  readonly failureReason?: string;
  readonly metadata?: JsonObject;
}

export interface AdminWalletPayoutListQuery extends AdminQueryParams {
  readonly accountId?: string;
}

export interface AdminWalletLedgerIntegrityDto {
  readonly valid: boolean;
  readonly checkedAt: string;
  readonly entryCount: number;
  readonly lastHash?: string;
  readonly failures: ReadonlyArray<string>;
}

export interface AdminWalletLedgerReconciliationAccountDto {
  readonly accountId: string;
  readonly accountType: string;
  readonly currency: string;
  readonly storedBalance: number;
  readonly replayedBalance: number;
  readonly entryCount: number;
  readonly matches: boolean;
  readonly updatedAt?: string;
}

export interface AdminWalletLedgerReconciliationDto {
  readonly valid: boolean;
  readonly checkedAt: string;
  readonly entryCount: number;
  readonly failureCount: number;
  readonly failures: ReadonlyArray<string>;
  readonly accountCount: number;
  readonly mismatchedAccountCount: number;
  readonly accounts?: ReadonlyArray<AdminWalletLedgerReconciliationAccountDto>;
}

export interface AdminWalletLedgerReconciliationQuery extends AdminQueryParams {
  readonly accountId?: string;
}

export interface AdminActiveEntityQuery extends AdminQueryParams {
  readonly district?: string;
  readonly limit?: number;
}

export interface AdminReplayListQuery extends AdminQueryParams {
  readonly roomId?: string;
}

export interface AdminVisitSafetySessionListQuery extends AdminQueryParams {
  readonly status?: VisitSafetySessionStatus;
}

export interface AdminVisitSafetyLogQuery extends AdminQueryParams {
  readonly sessionId?: string;
}

export interface AdminVisitSafetyNoteInputDto {
  readonly note: string;
  readonly escalate?: boolean;
}

export interface AdminVisitSafetyNoteResultDto {
  readonly session: VisitSafetySessionDto;
  readonly log: VisitSafetyLogDto;
}
