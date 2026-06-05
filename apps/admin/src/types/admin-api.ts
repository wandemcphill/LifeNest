import type {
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
  HospitalRegistrationVerificationDto,
  JsonObject,
  LoginDto,
  ModerationCaseDto as ContractModerationCaseDto,
  ModerationSeverity as ContractModerationSeverity,
  PaymentProvider,
  PaymentPurpose,
  PaymentRecipientType,
  ProfessionalLicenseVerificationDto,
  ProtectedCheckoutInputDto,
  ProtectedTransactionDto as ContractProtectedTransactionDto,
  ProtectedTransactionEntityType,
  ProtectedTransactionQuoteDto,
  RefreshSessionDto,
  RefreshTokenDto,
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
} from '@lifenest/contracts';

export type {
  CreatorUploadMetadataInputDto,
  CreatorUploadModerationSubmissionDto,
  EscrowDisputeSeverity,
  EscrowDisputeStatus,
  EscrowFeeTierDto,
  EscrowReleaseAttemptDto,
  EscrowReleaseAttemptStatus,
  EscrowReleaseChallengeDto,
  EscrowReleaseMethod,
  HospitalRegistrationVerificationDto,
  JsonObject,
  LoginDto,
  PaymentProvider,
  PaymentPurpose,
  PaymentRecipientType,
  ProfessionalLicenseVerificationDto,
  ProtectedCheckoutInputDto,
  ProtectedTransactionEntityType,
  ProtectedTransactionQuoteDto,
  RefreshSessionDto,
  RefreshTokenDto,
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
  readonly revoked: number;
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
  readonly subjectId?: string;
  readonly subjectType?: AdminVerificationSubjectType;
  readonly credentialType?: string;
  readonly contentType?: string;
  readonly filename?: string;
  readonly metadata?: JsonObject;
}

export interface AdminCredentialUploadIntentDto {
  readonly documentId: string;
  readonly uploadUrl: string;
  readonly objectKey: string;
  readonly expiresAt: string;
  readonly headers?: Record<string, string>;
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
  readonly evidenceType?: string;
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
