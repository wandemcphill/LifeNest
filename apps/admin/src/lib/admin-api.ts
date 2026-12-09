import { API_ENDPOINTS } from '@lifenest/contracts';
import type {
  ActiveEntityDto,
  AdminActiveEntityQuery,
  AdminApiAuthProvider,
  AdminApiClientConfig,
  AdminApiErrorKind,
  AdminApiErrorShape,
  AdminApiLoadable,
  AdminApiPathParams,
  AdminApiRequestOptions,
  AdminApiRetryOptions,
  AdminAuthMode,
  AdminAuthResponse,
  AdminAuthResponseDto,
  AdminAuthTokens,
  AdminBackendErrorPayload,
  AdminConfigureFeeTiersDto,
  AdminHospitalListQuery,
  AdminReplayListQuery,
  AdminVisitSafetyLogQuery,
  AdminVisitSafetyNoteInputDto,
  AdminVisitSafetyNoteResultDto,
  AdminVisitSafetySessionListQuery,
  AdminPaymentTransactionListQuery,
  AdminWalletAccountDto,
  AdminWalletCreditInputDto,
  AdminWalletLedgerEntryDto,
  AdminWalletLedgerIntegrityDto,
  AdminWalletLedgerReconciliationDto,
  AdminWalletLedgerReconciliationQuery,
  AdminWalletPayoutDto,
  AdminWalletPayoutListQuery,
  AdminWalletPayoutTransitionInputDto,
  AdminWalletSettlementInputDto,
  AdminWalletSettlementResultDto,
  AdminWebhookIdempotencyStatusDto,
  AdminWebhookReceiptDto,
  AdminWebhookReceiptSummaryDto,
  AdminCredentialDocumentStatusInputDto,
  AdminCredentialUploadIntentDto,
  AdminCredentialUploadIntentInputDto,
  AdminCreateDisputeEvidenceDto,
  AdminCreateReleaseChallengeDto,
  AdminDisputeEvidenceUploadResponseDto,
  AdminHttpMethod,
  AdminLogoutResponseDto,
  AdminModerationAssessmentDto,
  AdminModerationCaseDto,
  AdminModerationCaseListQuery,
  AdminModerationCaseTransitionDto,
  AdminModerationTextInputDto,
  AdminOpenEscrowDisputeDto,
  AdminOtpRequestDto,
  AdminOtpRequestResponseDto,
  AdminOtpVerifyDto,
  AdminOtpVerifyResponseDto,
  AdminProtectedCheckoutResponseDto,
  AdminProtectedTransactionListQuery,
  AdminQueryParams,
  AdminReconciliationReportDto,
  AdminReconciliationReportInputDto,
  AdminReleaseProtectedTransactionDto,
  AdminRequestOptions,
  AdminResponseType,
  AdminRevokeSessionsResponseDto,
  AdminRunTimeoutsInputDto,
  AdminRunTimeoutsResponseDto,
  AdminTransactionProtectionPolicyInputDto,
  AdminTransitionEscrowDisputeDto,
  AdminTransitionEscrowDisputeResponseDto,
  AdminVerificationExpiringQuery,
  AdminVerificationListQuery,
  AdminVerificationRecordDto,
  AdminVerificationSubmissionDto,
  AdminVerificationSubjectTrustDto,
  CreatorUploadMetadataInputDto,
  CreatorUploadModerationSubmissionDto,
  EscrowDisputeDto,
  EscrowDisputeStatus,
  EscrowFeeTierDto,
  EscrowReconciliationReportDto,
  EscrowReleaseAttemptDto,
  EscrowReleaseChallengeDto,
  HealthcareRoomModerationReportDto,
  HospitalDirectoryDto,
  HospitalRegistrationVerificationDto,
  LoginDto,
  ModerationCaseAction,
  ModerationCaseDto,
  ModerationCaseStatus,
  PaymentReconciliationInputDto,
  PaymentReconciliationReportDto,
  PaymentRefundAccountingDto,
  PaymentRefundDto,
  PaymentTransactionDto,
  InitiateRefundDto,
  ReconcileRefundInputDto,
  UnresolvedRefundsResponseDto,
  ProfessionalLicenseVerificationDto,
  ProtectedCheckoutInputDto,
  ProtectedTransactionDto,
  ProtectedTransactionEntityType,
  ProtectedTransactionQuoteDto,
  RefreshSessionDto,
  RefreshTokenDto,
  ReplayDto,
  RoomAnalyticsDto,
  RoomDto,
  TransactionProtectionPolicyDto,
  TrustSignalSnapshotDto,
  VerificationEvidenceDto,
  VerificationStatus,
  VerificationTransitionDto,
  VisitSafetyLogDto,
  VisitSafetySessionDto,
} from '../types/admin-api';
import { resolveAdminApiBaseUrl } from './admin-runtime-config';

const escrowReconciliationReportPath = `${API_ENDPOINTS.protectedTransactions.reconciliation}/:reportId`;
const roomReportsPath = `${API_ENDPOINTS.rooms.detail}/reports`;

export const DEFAULT_ADMIN_API_TIMEOUT_MS = 15000;

export const ADMIN_AUTH_STORAGE_KEYS = {
  accessToken: 'lifenest.admin.accessToken',
  refreshToken: 'lifenest.admin.refreshToken',
  user: 'lifenest.admin.user',
  session: 'lifenest.admin.session',
} as const;

export class AdminApiError extends Error implements AdminApiErrorShape {
  readonly name = 'AdminApiError' as const;
  readonly kind: AdminApiErrorKind;
  readonly statusCode?: number;
  readonly status: number;
  readonly requestId?: string;
  readonly path?: string;
  readonly method?: string;
  readonly timestamp?: string;
  readonly details?: unknown;
  readonly retryable: boolean;

  constructor(shape: Omit<AdminApiErrorShape, 'name'>);
  constructor(message: string, status?: number, details?: unknown);
  constructor(
    shapeOrMessage: Omit<AdminApiErrorShape, 'name'> | string,
    status?: number,
    details?: unknown,
  ) {
    const shape =
      typeof shapeOrMessage === 'string'
        ? {
            kind: 'http' as const,
            message: shapeOrMessage,
            statusCode: status,
            details,
            retryable: Boolean(status && (status === 408 || status === 429 || status >= 500)),
          }
        : shapeOrMessage;

    super(shape.message);
    this.kind = shape.kind;
    this.statusCode = shape.statusCode;
    this.status = shape.statusCode ?? 0;
    this.requestId = shape.requestId;
    this.path = shape.path;
    this.method = shape.method;
    this.timestamp = shape.timestamp;
    this.details = shape.details;
    this.retryable = shape.retryable;
  }

  toJSON(): AdminApiErrorShape {
    return {
      name: this.name,
      kind: this.kind,
      message: this.message,
      statusCode: this.statusCode,
      requestId: this.requestId,
      path: this.path,
      method: this.method,
      timestamp: this.timestamp,
      details: this.details,
      retryable: this.retryable,
    };
  }
}

export const browserAdminAuthProvider: AdminApiAuthProvider = {
  getAccessToken: () => readStorage(ADMIN_AUTH_STORAGE_KEYS.accessToken),
  getRefreshToken: () => readStorage(ADMIN_AUTH_STORAGE_KEYS.refreshToken),
  onTokensChanged: (tokens, response) => {
    if (!tokens) {
      clearStoredAdminAuth();
      return;
    }

    writeStorage(ADMIN_AUTH_STORAGE_KEYS.accessToken, tokens.accessToken);

    if (tokens.refreshToken) {
      writeStorage(ADMIN_AUTH_STORAGE_KEYS.refreshToken, tokens.refreshToken);
    }

    if (response?.user) {
      writeStorage(ADMIN_AUTH_STORAGE_KEYS.user, JSON.stringify(response.user));
    }

    if (response?.session) {
      writeStorage(ADMIN_AUTH_STORAGE_KEYS.session, JSON.stringify(response.session));
    }
  },
};

export class AdminApiClient {
  private readonly baseUrl: string;
  private readonly timeoutMs: number;
  private readonly credentials?: RequestCredentials;
  private readonly auth?: AdminApiAuthProvider;
  private readonly fetcher: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  private readonly autoRefresh: boolean;
  private readonly deviceId?: string;
  private readonly defaultHeaders?: HeadersInit;

  constructor(config: AdminApiClientConfig = {}) {
    const fetcher = config.fetch ?? globalThis.fetch?.bind(globalThis);

    if (!fetcher) {
      throw new AdminApiError({
        kind: 'network',
        message: 'No fetch implementation is available for the admin API client.',
        retryable: false,
      });
    }

    this.baseUrl = resolveAdminApiBaseUrl(config.baseUrl);
    this.timeoutMs = config.timeoutMs ?? DEFAULT_ADMIN_API_TIMEOUT_MS;
    this.credentials = config.credentials ?? 'include';
    this.auth = config.auth ?? browserAdminAuthProvider;
    this.fetcher = fetcher;
    this.autoRefresh = config.autoRefresh ?? true;
    this.deviceId = config.deviceId;
    this.defaultHeaders = config.defaultHeaders;
  }

  async request<TResponse = unknown, TBody = unknown>(
    path: string,
    options: AdminApiRequestOptions<TBody> = {},
  ): Promise<TResponse> {
    const execute = () => this.execute<TResponse, TBody>(path, options);
    const retryOptions = options.retry === true ? {} : options.retry || undefined;
    const run = retryOptions ? () => withAdminApiRetry(execute, retryOptions) : execute;

    try {
      return await run();
    } catch (error) {
      const apiError = toAdminApiError(error);

      if (this.shouldRefreshAfter(apiError, options)) {
        const refreshed = await this.refreshStoredSession();

        if (refreshed) {
          return this.execute<TResponse, TBody>(path, {
            ...options,
            skipAuthRefresh: true,
          });
        }
      }

      if (apiError.statusCode === 401) {
        await this.auth?.onUnauthorized?.(apiError.toJSON());
      }

      throw apiError;
    }
  }

  async setAuthTokens(response: AdminAuthResponseDto): Promise<void> {
    await this.auth?.onTokensChanged?.(
      {
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
      },
      response,
    );
  }

  async clearAuthTokens(): Promise<void> {
    await this.auth?.onTokensChanged?.(undefined);
  }

  async getRefreshToken(): Promise<string | null | undefined> {
    return this.auth?.getRefreshToken?.();
  }

  async refreshStoredSession(): Promise<AdminAuthResponseDto | undefined> {
    const refreshToken = await this.auth?.getRefreshToken?.();

    if (!refreshToken) {
      return undefined;
    }

    const response = await this.execute<AdminAuthResponseDto, RefreshTokenDto>(
      API_ENDPOINTS.auth.refresh,
      {
        method: 'POST',
        body: {
          refreshToken,
          deviceId: this.deviceId,
        },
        auth: 'none',
        skipAuthRefresh: true,
      },
    );

    await this.setAuthTokens(response);
    return response;
  }

  private async execute<TResponse, TBody>(
    path: string,
    options: AdminApiRequestOptions<TBody>,
  ): Promise<TResponse> {
    const method = options.method ?? methodForBody(options.body);
    const authMode = options.auth ?? 'required';
    const headers = new Headers(this.defaultHeaders);

    mergeHeaders(headers, options.headers);
    await this.attachAuthHeader(headers, authMode, options.skipAuthRefresh);

    const body = serializeAdminApiBody(options.body, headers);
    const url = buildAdminApiUrl(this.baseUrl, path, options.query);
    const timeoutMs = options.timeoutMs ?? this.timeoutMs;
    const abort = createTimeoutSignal(options.signal, timeoutMs);

    try {
      const response = await this.fetcher(url, {
        method,
        headers,
        body,
        signal: abort.signal,
        credentials: options.credentials ?? this.credentials,
      });

      return await parseAdminApiResponse<TResponse>(
        response,
        options.responseType ?? 'json',
      );
    } catch (error) {
      if (error instanceof AdminApiError) {
        throw error;
      }

      throw normalizeFetchFailure(error, abort.didTimeout());
    } finally {
      abort.dispose();
    }
  }

  private async attachAuthHeader(
    headers: Headers,
    authMode: AdminAuthMode,
    skipAuthRefresh?: boolean,
  ) {
    if (authMode === 'none' || headers.has('Authorization')) {
      return;
    }

    let accessToken = await this.auth?.getAccessToken?.();

    if (!accessToken && authMode === 'required' && this.autoRefresh && !skipAuthRefresh) {
      const refreshed = await this.refreshStoredSession();
      accessToken = refreshed?.accessToken;
    }

    if (accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`);
      return;
    }

    if (authMode === 'required') {
      throw new AdminApiError({
        kind: 'auth',
        statusCode: 401,
        message: 'Admin API authentication is required.',
        retryable: false,
      });
    }
  }

  private shouldRefreshAfter(
    error: AdminApiError,
    options: AdminApiRequestOptions<unknown>,
  ) {
    return (
      this.autoRefresh &&
      !options.skipAuthRefresh &&
      options.auth !== 'none' &&
      error.statusCode === 401
    );
  }
}

export function createAdminApiClient(config?: AdminApiClientConfig) {
  return new AdminApiClient(config);
}

export const defaultAdminApiClient = createAdminApiClient();

export function createAdminApi(client = defaultAdminApiClient) {
  return {
    client,
    auth: createAdminAuthApi(client),
    users: createAdminUsersApi(client),
    moderation: createAdminModerationApi(client),
    verification: createAdminVerificationApi(client),
    protectedTransactions: createAdminProtectedTransactionsApi(client),
    professionals: createAdminProfessionalsApi(client),
    hospitals: createAdminHospitalsApi(client),
    laboratories: createAdminLaboratoriesApi(client),
    pharmacies: createAdminPharmaciesApi(client),
    storefronts: createAdminStorefrontsApi(client),
    finance: createAdminFinanceApi(client),
    rooms: createAdminRoomsApi(client),
    escalations: createAdminEscalationsApi(client),
    reports: createAdminReportsApi(client),
    audit: createAdminAuditApi(client),
    security: createAdminSecurityApi(client),
    observability: createAdminObservabilityApi(client),
    analytics: createAdminAnalyticsApi(client),
    search: createAdminSearchApi(client),
  } as const;
}

export interface AdminUserProfileRecord {
  readonly id: string;
  readonly displayName?: string;
  readonly role?: string;
  readonly district?: string;
}

export function createAdminUsersApi(client = defaultAdminApiClient) {
  return {
    list() {
      return client.request<ReadonlyArray<AdminUserProfileRecord>>(API_ENDPOINTS.users.list, {
        method: 'GET',
        retry: true,
      });
    },
  } as const;
}

export function adminApiForToken(token: string) {
  return createAdminApi(
    createAdminApiClient({
      autoRefresh: false,
      auth: {
        getAccessToken: () => token,
      },
    }),
  );
}

export const adminApi = createAdminApi(defaultAdminApiClient);

export function createAdminAuthApi(client = defaultAdminApiClient) {
  return {
    async login(input: LoginDto) {
      const response = await client.request<AdminAuthResponseDto, LoginDto>(
        API_ENDPOINTS.auth.login,
        {
          method: 'POST',
          body: input,
          auth: 'none',
        },
      );
      await client.setAuthTokens(response);
      return response;
    },

    async refresh(input?: Partial<RefreshTokenDto>) {
      const refreshToken = input?.refreshToken ?? (await client.getRefreshToken());

      if (!refreshToken) {
        throw new AdminApiError({
          kind: 'auth',
          statusCode: 401,
          message: 'A refresh token is required to refresh the admin session.',
          retryable: false,
        });
      }

      const response = await client.request<AdminAuthResponseDto, RefreshTokenDto>(
        API_ENDPOINTS.auth.refresh,
        {
          method: 'POST',
          body: {
            refreshToken,
            deviceId: input?.deviceId,
          },
          auth: 'none',
          skipAuthRefresh: true,
        },
      );
      await client.setAuthTokens(response);
      return response;
    },

    async logout(input?: Partial<RefreshTokenDto>) {
      const refreshToken = input?.refreshToken ?? (await client.getRefreshToken());

      if (!refreshToken) {
        await client.clearAuthTokens();
        return {
          loggedOut: true,
          alreadyRevoked: true,
        } satisfies AdminLogoutResponseDto;
      }

      const response = await client.request<AdminLogoutResponseDto, RefreshTokenDto>(
        API_ENDPOINTS.auth.logout,
        {
          method: 'POST',
          body: {
            refreshToken,
            deviceId: input?.deviceId,
          },
          auth: 'none',
          skipAuthRefresh: true,
        },
      );
      await client.clearAuthTokens();
      return response;
    },

    listUserSessions(userId: string) {
      return client.request<ReadonlyArray<RefreshSessionDto>>(
        pathWithParams(API_ENDPOINTS.auth.userSessions, { userId }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    revokeUserSessions(userId: string, deviceId?: string) {
      return client.request<AdminRevokeSessionsResponseDto>(
        pathWithParams(API_ENDPOINTS.auth.revokeUserSessions, { userId }),
        {
          method: 'POST',
          query: {
            deviceId,
          },
        },
      );
    },

    requestOtp(input: AdminOtpRequestDto) {
      return client.request<AdminOtpRequestResponseDto, AdminOtpRequestDto>(
        API_ENDPOINTS.auth.otpRequest,
        {
          method: 'POST',
          body: input,
          auth: 'none',
        },
      );
    },

    verifyOtp(input: AdminOtpVerifyDto) {
      return client.request<AdminOtpVerifyResponseDto, AdminOtpVerifyDto>(
        API_ENDPOINTS.auth.otpVerify,
        {
          method: 'POST',
          body: input,
          auth: 'none',
        },
      );
    },
  } as const;
}

export function createAdminModerationApi(client = defaultAdminApiClient) {
  return {
    analyze(input: AdminModerationTextInputDto) {
      return client.request<AdminModerationAssessmentDto, AdminModerationTextInputDto>(
        API_ENDPOINTS.moderation.analyze,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    medicalMisinformation(input: AdminModerationTextInputDto) {
      return client.request<AdminModerationAssessmentDto, AdminModerationTextInputDto>(
        API_ENDPOINTS.moderation.medicalMisinformation,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    healthcareMarketplace(input: AdminModerationTextInputDto) {
      return client.request<AdminModerationAssessmentDto, AdminModerationTextInputDto>(
        API_ENDPOINTS.moderation.healthcareMarketplace,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    submitCreatorUploadMetadata(input: CreatorUploadMetadataInputDto) {
      return client.request<
        CreatorUploadModerationSubmissionDto,
        CreatorUploadMetadataInputDto
      >(API_ENDPOINTS.moderation.creatorUploadSubmissions, {
        method: 'POST',
        body: input,
      });
    },

    listCases(query: AdminModerationCaseListQuery = {}) {
      return client.request<ReadonlyArray<AdminModerationCaseDto>>(
        API_ENDPOINTS.moderation.cases,
        {
          method: 'GET',
          query,
          retry: true,
        },
      );
    },

    transitionCase(id: string, input: AdminModerationCaseTransitionDto) {
      return client.request<AdminModerationCaseDto, AdminModerationCaseTransitionDto>(
        pathWithParams(API_ENDPOINTS.moderation.caseStatus, { id }),
        {
          method: 'POST',
          body: input,
        },
      );
    },
  } as const;
}

export function createAdminVerificationApi(client = defaultAdminApiClient) {
  return {
    submit(input: AdminVerificationSubmissionDto) {
      return client.request<AdminVerificationRecordDto, AdminVerificationSubmissionDto>(
        API_ENDPOINTS.verification.submit,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    submitRequest(input: AdminVerificationSubmissionDto) {
      return client.request<AdminVerificationRecordDto, AdminVerificationSubmissionDto>(
        API_ENDPOINTS.verification.requests,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    mine() {
      return client.request<ReadonlyArray<AdminVerificationRecordDto>>(
        API_ENDPOINTS.verification.mine,
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    list(query: AdminVerificationListQuery = {}) {
      return client.request<ReadonlyArray<AdminVerificationRecordDto>>(
        API_ENDPOINTS.verification.list,
        {
          method: 'GET',
          query,
          retry: true,
        },
      );
    },

    expiring(query: AdminVerificationExpiringQuery = {}) {
      return client.request<ReadonlyArray<AdminVerificationRecordDto>>(
        API_ENDPOINTS.verification.expiring,
        {
          method: 'GET',
          query,
          retry: true,
        },
      );
    },

    get(id: string) {
      return client.request<AdminVerificationRecordDto | undefined>(
        pathWithParams(API_ENDPOINTS.verification.detail, { id }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    allowedTransitions(status: VerificationStatus) {
      return client.request<ReadonlyArray<VerificationStatus>>(
        pathWithParams(API_ENDPOINTS.verification.transitions, { status }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    subjectTrust(subjectType: string, subjectId: string) {
      return client.request<AdminVerificationSubjectTrustDto>(
        pathWithParams(API_ENDPOINTS.verification.subjectTrust, {
          subjectType,
          subjectId,
        }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    createCredentialUploadIntent(input: AdminCredentialUploadIntentInputDto) {
      return client.request<AdminCredentialUploadIntentDto, AdminCredentialUploadIntentInputDto>(
        API_ENDPOINTS.verification.credentialUploadIntents,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    updateCredentialDocumentStatus(
      id: string,
      input: AdminCredentialDocumentStatusInputDto,
    ) {
      return client.request<unknown, AdminCredentialDocumentStatusInputDto>(
        pathWithParams('/verification/credentials/documents/:id/status', { id }),
        {
          method: 'POST',
          body: input,
        },
      );
    },

    beginReview(id: string, input: VerificationTransitionDto = {}) {
      return transitionVerification(client, API_ENDPOINTS.verification.review, id, input);
    },

    approve(id: string, input: VerificationTransitionDto = {}) {
      return transitionVerification(client, API_ENDPOINTS.verification.approve, id, input);
    },

    reject(id: string, input: VerificationTransitionDto = {}) {
      return transitionVerification(client, API_ENDPOINTS.verification.reject, id, input);
    },

    suspend(id: string, input: VerificationTransitionDto = {}) {
      return transitionVerification(client, API_ENDPOINTS.verification.suspend, id, input);
    },

    revoke(id: string, input: VerificationTransitionDto = {}) {
      return transitionVerification(client, API_ENDPOINTS.verification.revoke, id, input);
    },

    expire(id: string, input: VerificationTransitionDto = {}) {
      return transitionVerification(client, API_ENDPOINTS.verification.expire, id, input);
    },

    resubmit(id: string, evidence?: VerificationEvidenceDto) {
      return client.request<AdminVerificationRecordDto, { evidence?: VerificationEvidenceDto }>(
        pathWithParams(API_ENDPOINTS.verification.resubmit, { id }),
        {
          method: 'POST',
          body: {
            evidence,
          },
        },
      );
    },

    verifyProfessionalLicense(input: ProfessionalLicenseVerificationDto) {
      return client.request<
        { readonly verified: boolean; readonly id?: string; readonly status?: string; readonly subjectId?: string },
        ProfessionalLicenseVerificationDto
      >(API_ENDPOINTS.verification.professionalLicense, {
        method: 'POST',
        body: input,
      });
    },

    verifyHospitalRegistration(input: HospitalRegistrationVerificationDto) {
      return client.request<
        { readonly verified: boolean; readonly id?: string; readonly status?: string; readonly subjectId?: string },
        HospitalRegistrationVerificationDto
      >(API_ENDPOINTS.verification.hospitalRegistration, {
        method: 'POST',
        body: input,
      });
    },
  } as const;
}

export function createAdminProtectedTransactionsApi(client = defaultAdminApiClient) {
  return {
    quote(input: ProtectedCheckoutInputDto) {
      return client.request<ProtectedTransactionQuoteDto, ProtectedCheckoutInputDto>(
        API_ENDPOINTS.protectedTransactions.quote,
        {
          method: 'POST',
          body: input,
          auth: 'optional',
        },
      );
    },

    checkout(input: ProtectedCheckoutInputDto) {
      return client.request<AdminProtectedCheckoutResponseDto, ProtectedCheckoutInputDto>(
        API_ENDPOINTS.protectedTransactions.checkout,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    list(query: AdminProtectedTransactionListQuery = {}) {
      return client.request<ReadonlyArray<ProtectedTransactionDto>>(
        API_ENDPOINTS.protectedTransactions.list,
        {
          method: 'GET',
          query,
          retry: true,
        },
      );
    },

    get(id: string) {
      return client.request<ProtectedTransactionDto | undefined>(
        pathWithParams(API_ENDPOINTS.protectedTransactions.detail, { id }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    listFeeTiers() {
      return client.request<ReadonlyArray<EscrowFeeTierDto>>(
        API_ENDPOINTS.protectedTransactions.feeTiers,
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    configureFeeTiers(input: AdminConfigureFeeTiersDto) {
      return client.request<ReadonlyArray<EscrowFeeTierDto>, AdminConfigureFeeTiersDto>(
        API_ENDPOINTS.protectedTransactions.feeTiers,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    listPolicies() {
      return client.request<ReadonlyArray<TransactionProtectionPolicyDto>>(
        API_ENDPOINTS.protectedTransactions.policies,
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    upsertPolicy(input: AdminTransactionProtectionPolicyInputDto) {
      return client.request<
        TransactionProtectionPolicyDto,
        AdminTransactionProtectionPolicyInputDto
      >(API_ENDPOINTS.protectedTransactions.policies, {
        method: 'POST',
        body: input,
      });
    },

    runTimeouts(input: AdminRunTimeoutsInputDto = {}) {
      return client.request<AdminRunTimeoutsResponseDto, AdminRunTimeoutsInputDto>(
        API_ENDPOINTS.protectedTransactions.runTimeouts,
        {
          method: 'POST',
          body: input,
          timeoutMs: 30000,
        },
      );
    },

    createReconciliationReport(input: AdminReconciliationReportInputDto = {}) {
      return client.request<AdminReconciliationReportDto, AdminReconciliationReportInputDto>(
        API_ENDPOINTS.protectedTransactions.reconciliation,
        {
          method: 'POST',
          body: input,
          timeoutMs: 30000,
        },
      );
    },

    listReconciliationReports() {
      return client.request<ReadonlyArray<AdminReconciliationReportDto>>(
        API_ENDPOINTS.protectedTransactions.reconciliation,
        {
          method: 'GET',
          retry: true,
          timeoutMs: 30000,
        },
      );
    },

    getReconciliationReport(reportId: string) {
      return client.request<AdminReconciliationReportDto | undefined>(
        pathWithParams(escrowReconciliationReportPath, { reportId }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    listDisputes(status?: EscrowDisputeStatus) {
      return client.request<ReadonlyArray<EscrowDisputeDto>>(
        API_ENDPOINTS.protectedTransactions.disputes,
        {
          method: 'GET',
          query: {
            status,
          },
          retry: true,
        },
      );
    },

    trustSignals(entityType: ProtectedTransactionEntityType, entityId: string) {
      return client.request<ReadonlyArray<TrustSignalSnapshotDto>>(
        API_ENDPOINTS.protectedTransactions.trustSignals,
        {
          method: 'GET',
          query: {
            entityType,
            entityId,
          },
          retry: true,
        },
      );
    },

    createReleaseChallenge(id: string, input: AdminCreateReleaseChallengeDto = {}) {
      return client.request<EscrowReleaseChallengeDto, AdminCreateReleaseChallengeDto>(
        pathWithParams(API_ENDPOINTS.protectedTransactions.releaseChallenges, { id }),
        {
          method: 'POST',
          body: input,
        },
      );
    },

    release(id: string, input: AdminReleaseProtectedTransactionDto = {}, pin?: string) {
      return client.request<EscrowReleaseAttemptDto, AdminReleaseProtectedTransactionDto>(
        pathWithParams(API_ENDPOINTS.protectedTransactions.release, { id }),
        {
          method: 'POST',
          body: input,
          ...(pin
            ? {
                headers: {
                  'x-lifenest-pin': pin,
                },
              }
            : {}),
        },
      );
    },

    openDispute(id: string, input: AdminOpenEscrowDisputeDto) {
      return client.request<EscrowDisputeDto, AdminOpenEscrowDisputeDto>(
        pathWithParams(API_ENDPOINTS.protectedTransactions.transactionDisputes, { id }),
        {
          method: 'POST',
          body: input,
        },
      );
    },

    createDisputeEvidenceUploadIntent(
      disputeId: string,
      input: AdminCreateDisputeEvidenceDto,
    ) {
      return client.request<
        AdminDisputeEvidenceUploadResponseDto,
        AdminCreateDisputeEvidenceDto
      >(pathWithParams(API_ENDPOINTS.protectedTransactions.disputeEvidence, { disputeId }), {
        method: 'POST',
        body: input,
      });
    },

    transitionDispute(disputeId: string, input: AdminTransitionEscrowDisputeDto) {
      return client.request<
        AdminTransitionEscrowDisputeResponseDto,
        AdminTransitionEscrowDisputeDto
      >(pathWithParams(API_ENDPOINTS.protectedTransactions.disputeTransition, { disputeId }), {
        method: 'POST',
        body: input,
      });
    },
  } as const;
}

export function createAdminHospitalsApi(client = defaultAdminApiClient) {
  return {
    list(query: AdminHospitalListQuery = {}) {
      return client.request<ReadonlyArray<HospitalDirectoryDto>>(API_ENDPOINTS.medical.hospitals, {
        method: 'GET',
        query,
        retry: true,
      });
    },

    get(id: string) {
      return client.request<HospitalDirectoryDto | undefined>(
        pathWithParams(API_ENDPOINTS.medical.hospital, { id }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    beginReview(id: string) {
      return client.request<HospitalDirectoryDto>(
        pathWithParams(API_ENDPOINTS.medical.hospitalReview, { id }),
        {
          method: 'POST',
        },
      );
    },

    approve(id: string) {
      return client.request<HospitalDirectoryDto>(
        pathWithParams(API_ENDPOINTS.medical.hospitalApprove, { id }),
        {
          method: 'POST',
        },
      );
    },

    reject(id: string) {
      return client.request<HospitalDirectoryDto>(
        pathWithParams(API_ENDPOINTS.medical.hospitalReject, { id }),
        {
          method: 'POST',
        },
      );
    },

    suspend(id: string) {
      return client.request<HospitalDirectoryDto>(
        pathWithParams(API_ENDPOINTS.medical.hospitalSuspend, { id }),
        {
          method: 'POST',
        },
      );
    },
  } as const;
}

export interface LabApprovalRecord {
  id: string;
  name?: string;
  address?: string;
  tests?: readonly string[];
  verificationStatus?: string;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type LabReviewAction = 'review' | 'approve' | 'reject' | 'suspend';

export interface PharmacyVerificationRecord {
  id: string;
  pharmacyId?: string;
  submittedBy?: string;
  status?: string;
  verificationStatus?: string;
  premisesLicense?: string;
  superintendentPharmacistLicense?: string;
  nafdacRegistrationNumbers?: readonly string[];
  jurisdiction?: string;
  fulfillmentStatus?: string;
  appealState?: string;
  approvedAt?: string;
  expiresAt?: string;
  suspendedAt?: string;
  suspensionReason?: string;
  revokedAt?: string;
  revocationReason?: string;
  invalidatedAt?: string;
  reviewHistory?: readonly { status?: string }[];
  discoveryEligible?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type PharmacyReviewAction =
  | 'review'
  | 'approve'
  | 'reject'
  | 'suspend'
  | 'revoke'
  | 'expire'
  | 'resubmit';

export function createAdminLaboratoriesApi(client = defaultAdminApiClient) {
  return {
    list(query: { status?: string } = {}) {
      return client.request<ReadonlyArray<LabApprovalRecord>>(API_ENDPOINTS.medical.laboratories, {
        method: 'GET',
        query,
        retry: true,
      });
    },
    beginReview(id: string) {
      return client.request<LabApprovalRecord>(pathWithParams(API_ENDPOINTS.medical.laboratoryReview, { id }), {
        method: 'POST',
      });
    },
    approve(id: string) {
      return client.request<LabApprovalRecord>(pathWithParams(API_ENDPOINTS.medical.laboratoryApprove, { id }), {
        method: 'POST',
      });
    },
    reject(id: string) {
      return client.request<LabApprovalRecord>(pathWithParams(API_ENDPOINTS.medical.laboratoryReject, { id }), {
        method: 'POST',
      });
    },
    suspend(id: string) {
      return client.request<LabApprovalRecord>(pathWithParams(API_ENDPOINTS.medical.laboratorySuspend, { id }), {
        method: 'POST',
      });
    },
    get(id: string) {
      return client.request<LabApprovalRecord | undefined>(
        pathWithParams(API_ENDPOINTS.medical.laboratory, { id }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },
  } as const;
}

export function createAdminPharmaciesApi(client = defaultAdminApiClient) {
  return {
    list(query: { status?: string } = {}) {
      return client.request<ReadonlyArray<PharmacyVerificationRecord>>(API_ENDPOINTS.medical.pharmacyVerifications, {
        method: 'GET',
        query,
        retry: true,
      });
    },
    beginReview(id: string) {
      return client.request<PharmacyVerificationRecord>(pathWithParams(API_ENDPOINTS.medical.pharmacyReview, { id }), {
        method: 'POST',
        body: {},
      });
    },
    approve(id: string) {
      return client.request<PharmacyVerificationRecord>(pathWithParams(API_ENDPOINTS.medical.pharmacyApprove, { id }), {
        method: 'POST',
        body: {},
      });
    },
    reject(id: string) {
      return client.request<PharmacyVerificationRecord>(pathWithParams(API_ENDPOINTS.medical.pharmacyReject, { id }), {
        method: 'POST',
        body: {},
      });
    },
    suspend(id: string) {
      return client.request<PharmacyVerificationRecord>(pathWithParams(API_ENDPOINTS.medical.pharmacySuspend, { id }), {
        method: 'POST',
        body: {},
      });
    },
    revoke(id: string) {
      return client.request<PharmacyVerificationRecord>(pathWithParams(API_ENDPOINTS.medical.pharmacyRevoke, { id }), {
        method: 'POST',
        body: {},
      });
    },
    expire(id: string) {
      return client.request<PharmacyVerificationRecord>(pathWithParams(API_ENDPOINTS.medical.pharmacyExpire, { id }), {
        method: 'POST',
        body: {},
      });
    },
    resubmit(id: string) {
      return client.request<PharmacyVerificationRecord>(
        pathWithParams(API_ENDPOINTS.medical.pharmacyResubmit, { id }),
        {
          method: 'POST',
          body: {},
        },
      );
    },
    get(id: string) {
      return client.request<PharmacyVerificationRecord | undefined>(
        pathWithParams(API_ENDPOINTS.medical.pharmacyVerification, { id }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },
  } as const;
}

export interface AuditEventRecord {
  id: string;
  actorId?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  createdAt?: string;
}

export function createAdminAuditApi(client = defaultAdminApiClient) {
  return {
    list(query: { actorId?: string; entityType?: string; action?: string; limit?: number } = {}) {
      return client.request<ReadonlyArray<AuditEventRecord>>(API_ENDPOINTS.audit.list, {
        method: 'GET',
        query,
        retry: true,
      });
    },
    listByActor(actorId: string, limit?: number) {
      return client.request<ReadonlyArray<AuditEventRecord>>(
        pathWithParams(API_ENDPOINTS.audit.actor, { actorId }),
        {
          method: 'GET',
          query: limit ? { limit } : {},
          retry: true,
        },
      );
    },
  } as const;
}

export interface ProfessionalApprovalRecord {
  readonly id: string;
  readonly userId?: string;
  readonly displayName?: string;
  readonly role?: string;
  readonly specialties?: ReadonlyArray<string>;
  readonly languages?: ReadonlyArray<string>;
  readonly district?: string;
  readonly verificationStatus?: string;
  readonly licenseNumber?: string;
  readonly rating?: number;
  readonly consultationFee?: number;
  readonly currency?: string;
  readonly reviewNote?: string;
  readonly updatedAt?: string;
  readonly createdAt?: string;
}

export function createAdminProfessionalsApi(client = defaultAdminApiClient) {
  return {
    list(query: { status?: string } = {}) {
      return client.request<ReadonlyArray<ProfessionalApprovalRecord>>(
        API_ENDPOINTS.medical.professionals,
        {
          method: 'GET',
          query,
          retry: true,
        },
      );
    },
    get(id: string) {
      return client.request<ProfessionalApprovalRecord | undefined>(
        pathWithParams(API_ENDPOINTS.medical.professional, { id }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },
    beginReview(id: string, note?: string) {
      return client.request<ProfessionalApprovalRecord>(
        pathWithParams(API_ENDPOINTS.medical.professionalReview, { id }),
        {
          method: 'POST',
          body: note ? { note } : {},
        },
      );
    },
    approve(id: string, note?: string) {
      return client.request<ProfessionalApprovalRecord>(
        pathWithParams(API_ENDPOINTS.medical.professionalApprove, { id }),
        {
          method: 'POST',
          body: note ? { note } : {},
        },
      );
    },
    reject(id: string, note?: string) {
      return client.request<ProfessionalApprovalRecord>(
        pathWithParams(API_ENDPOINTS.medical.professionalReject, { id }),
        {
          method: 'POST',
          body: note ? { note } : {},
        },
      );
    },
    suspend(id: string, note?: string) {
      return client.request<ProfessionalApprovalRecord>(
        pathWithParams(API_ENDPOINTS.medical.professionalSuspend, { id }),
        {
          method: 'POST',
          body: note ? { note } : {},
        },
      );
    },
    resubmit(id: string, note?: string) {
      return client.request<ProfessionalApprovalRecord>(
        pathWithParams(API_ENDPOINTS.medical.professionalResubmit, { id }),
        {
          method: 'POST',
          body: note ? { note } : {},
        },
      );
    },
  } as const;
}

export interface SecuritySignalSnapshotRecord {
  readonly subjectId: string;
  readonly signals: ReadonlyArray<string>;
  readonly signalCount: number;
}

export interface SecuritySubjectAssessmentRecord {
  readonly suspicious: boolean;
  readonly subjectId: string;
  readonly signals: ReadonlyArray<string>;
  readonly severity: 'low' | 'medium' | 'high' | string;
}

export interface SecurityRateLimitBucketRecord {
  readonly key: string;
  readonly count: number;
  readonly resetAt: string;
  readonly expired: boolean;
  readonly retryAfterMs: number;
}

export function createAdminSecurityApi(client = defaultAdminApiClient) {
  return {
    listSignals(subjectId?: string) {
      return client.request<ReadonlyArray<SecuritySignalSnapshotRecord>>(
        API_ENDPOINTS.security.signals,
        {
          method: 'GET',
          query: subjectId ? { subjectId } : {},
          retry: true,
        },
      );
    },
    getSubjectSignals(subjectId: string) {
      return client.request<SecuritySubjectAssessmentRecord>(
        pathWithParams(API_ENDPOINTS.security.signal, { subjectId }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },
    listRateLimits(key?: string) {
      return client.request<ReadonlyArray<SecurityRateLimitBucketRecord>>(
        API_ENDPOINTS.security.rateLimits,
        {
          method: 'GET',
          query: key ? { key } : {},
          retry: true,
        },
      );
    },
  } as const;
}

export interface ObservabilityIncidentSnapshotRecord {
  readonly kind: string;
  readonly checkedAt?: string;
  readonly status: 'pass' | 'fail' | 'unavailable' | string;
  readonly severity: 'low' | 'medium' | 'high' | 'critical' | string;
  readonly summary?: Record<string, unknown>;
  readonly evidence?: ReadonlyArray<Record<string, unknown>>;
  readonly runbook?: string;
}

export interface ObservabilityCoverageRecord {
  readonly generatedAt?: string;
  readonly scope?: string;
  readonly correlationIds?: ReadonlyArray<string>;
  readonly propagation?: Record<string, string>;
  readonly runtimeLogs?: ReadonlyArray<string>;
  readonly incidentSnapshots?: ReadonlyArray<string>;
}

export function createAdminObservabilityApi(client = defaultAdminApiClient) {
  return {
    getCoverage() {
      return client.request<ObservabilityCoverageRecord>('/ops/observability/coverage', {
        method: 'GET',
        retry: true,
      });
    },
    getMetrics() {
      return client.request<Record<string, unknown>>('/ops/observability/metrics', {
        method: 'GET',
        retry: true,
      });
    },
    listIncidents() {
      return client.request<
        | ReadonlyArray<ObservabilityIncidentSnapshotRecord>
        | { readonly snapshots?: ReadonlyArray<ObservabilityIncidentSnapshotRecord>; readonly incidents?: ReadonlyArray<ObservabilityIncidentSnapshotRecord> }
      >('/ops/observability/incidents', {
        method: 'GET',
        retry: true,
      });
    },
    getIncident(kind: string) {
      return client.request<
        | ObservabilityIncidentSnapshotRecord
        | ReadonlyArray<ObservabilityIncidentSnapshotRecord>
      >(`/ops/observability/incidents/${encodeURIComponent(kind)}`, {
        method: 'GET',
        retry: true,
      });
    },
  } as const;
}

export function createAdminAnalyticsApi(client = defaultAdminApiClient) {
  return {
    getPipeline(district?: string) {
      return client.request<Record<string, unknown>>('/analytics/pipeline', {
        method: 'GET',
        query: district ? { district } : {},
        retry: true,
      });
    },
    getReport(query: { district?: string; creatorId?: string; since?: string; until?: string } = {}) {
      return client.request<Record<string, unknown>>('/analytics/report', {
        method: 'GET',
        query,
        retry: true,
      });
    },
    getRetention(district?: string) {
      return client.request<Record<string, unknown>>('/analytics/retention', {
        method: 'GET',
        query: district ? { district } : {},
        retry: true,
      });
    },
  } as const;
}

export type AdminSearchEntityType =
  | 'room'
  | 'professional'
  | 'storefront'
  | 'hospital'
  | 'laboratory'
  | 'support_group';

export interface AdminSearchDocumentInput {
  readonly id: string;
  readonly type: AdminSearchEntityType;
  readonly title: string;
  readonly district?: string;
  readonly verified: boolean;
  readonly moderationSafe: boolean;
  readonly approved?: boolean;
  readonly approvalStatus?: 'approved' | 'pending' | 'rejected';
  readonly tags: readonly string[];
}

export function createAdminSearchApi(client = defaultAdminApiClient) {
  return {
    listEntities() {
      return client.request<ReadonlyArray<string>>('/search/entities', {
        method: 'GET',
        retry: true,
      });
    },
    getIndexingPolicy() {
      return client.request<Record<string, unknown>>('/search/indexing-policy', {
        method: 'GET',
        retry: true,
      });
    },
    query(params: { q?: string; district?: string; type?: string; limit?: number } = {}) {
      return client.request<Record<string, unknown>>('/search', {
        method: 'GET',
        query: params,
        retry: true,
      });
    },
    indexDocument(input: AdminSearchDocumentInput) {
      return client.request<{
        readonly indexed: boolean;
        readonly reason?: string;
        readonly rejectionReasons?: ReadonlyArray<string>;
        readonly document?: Record<string, unknown>;
      }>('/search/index', {
        method: 'POST',
        body: input,
      });
    },
  } as const;
}

export interface AdminStorefrontRecord {
  readonly id: string;
  readonly name?: string;
  readonly type?: string;
  readonly district?: string;
  readonly ownerId?: string;
  readonly verified?: boolean;
  readonly createdAt?: string;
  readonly updatedAt?: string;
}

export interface AdminStorefrontProductRecord {
  readonly id: string;
  readonly storefrontId: string;
  readonly name?: string;
  readonly category?: string;
  readonly price?: number;
  readonly currency?: string;
  readonly stock?: number;
  readonly approvalStatus?: string;
  readonly approvedForSale?: boolean;
  readonly active?: boolean;
  readonly requiresPrescription?: boolean;
  readonly rejectionReason?: string;
  readonly updatedAt?: string;
}

export function createAdminStorefrontsApi(client = defaultAdminApiClient) {
  return {
    list(district?: string) {
      return client.request<ReadonlyArray<AdminStorefrontRecord>>(API_ENDPOINTS.storefronts.list, {
        method: 'GET',
        query: district ? { district } : {},
        retry: true,
      });
    },
    get(id: string) {
      return client.request<AdminStorefrontRecord>(
        pathWithParams(API_ENDPOINTS.storefronts.detail, { id }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },
    listCatalog(id: string, query: { includeUnapproved?: boolean; includeInactive?: boolean } = {}) {
      return client.request<ReadonlyArray<AdminStorefrontProductRecord>>(
        pathWithParams(API_ENDPOINTS.storefronts.products, { id }),
        {
          method: 'GET',
          query: {
            ...(query.includeUnapproved ? { includeUnapproved: 'true' } : {}),
            ...(query.includeInactive ? { includeInactive: 'true' } : {}),
          },
          retry: true,
        },
      );
    },
    updateProductApproval(
      id: string,
      productId: string,
      input: { status: 'approved' | 'rejected' | 'pending_review'; reviewerId?: string; rejectionReason?: string },
    ) {
      return client.request<AdminStorefrontProductRecord>(
        pathWithParams(API_ENDPOINTS.storefronts.productApproval, { id, productId }),
        {
          method: 'PATCH',
          body: input,
        },
      );
    },
  } as const;
}

export function createAdminFinanceApi(client = defaultAdminApiClient) {
  return {
    ledgerIntegrity() {
      return client.request<AdminWalletLedgerIntegrityDto>(API_ENDPOINTS.wallets.ledgerIntegrity, {
        method: 'GET',
        retry: true,
      });
    },

    ledgerReconciliation(query: AdminWalletLedgerReconciliationQuery = {}) {
      return client.request<AdminWalletLedgerReconciliationDto>(
        API_ENDPOINTS.wallets.ledgerReconciliation,
        {
          method: 'GET',
          query,
          retry: true,
        },
      );
    },

    getWalletAccount(accountId: string, accountType?: string) {
      return client.request<AdminWalletAccountDto>(
        pathWithParams(API_ENDPOINTS.wallets.account, { accountId }),
        {
          method: 'GET',
          query: accountType ? { accountType } : {},
          retry: true,
        },
      );
    },

    listWalletLedger(accountId: string) {
      return client.request<ReadonlyArray<AdminWalletLedgerEntryDto>>(
        pathWithParams(API_ENDPOINTS.wallets.ledger, { accountId }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    listPaymentTransactions(query: AdminPaymentTransactionListQuery = {}) {
      return client.request<ReadonlyArray<PaymentTransactionDto>>(
        API_ENDPOINTS.payments.transactions,
        {
          method: 'GET',
          query,
          retry: true,
        },
      );
    },

    listWebhookReceipts(query: { provider?: string } = {}) {
      return client.request<ReadonlyArray<AdminWebhookReceiptDto>>(
        API_ENDPOINTS.payments.webhookReceipts,
        {
          method: 'GET',
          query,
          retry: true,
        },
      );
    },

    getWebhookReceiptSummary(query: { provider?: string } = {}) {
      return client.request<AdminWebhookReceiptSummaryDto>(
        API_ENDPOINTS.payments.webhookReceiptSummary,
        {
          method: 'GET',
          query,
          retry: true,
        },
      );
    },

    getWebhookIdempotencyStatus(provider: string, eventId: string) {
      return client.request<AdminWebhookIdempotencyStatusDto>(
        pathWithParams(API_ENDPOINTS.payments.webhookReceiptIdempotency, {
          provider,
          eventId,
        }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    settlePayment(input: AdminWalletSettlementInputDto) {
      return client.request<AdminWalletSettlementResultDto, AdminWalletSettlementInputDto>(
        API_ENDPOINTS.wallets.settlements,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    settleSubscription(input: AdminWalletSettlementInputDto) {
      return client.request<AdminWalletSettlementResultDto, AdminWalletSettlementInputDto>(
        API_ENDPOINTS.wallets.subscriptionSettlements,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    settleRoomRental(input: AdminWalletSettlementInputDto) {
      return client.request<AdminWalletSettlementResultDto, AdminWalletSettlementInputDto>(
        API_ENDPOINTS.wallets.roomRentalSettlements,
        {
          method: 'POST',
          body: input,
        },
      );
    },

    creditWallet(accountId: string, input: AdminWalletCreditInputDto) {
      return client.request<AdminWalletLedgerEntryDto, AdminWalletCreditInputDto>(
        pathWithParams(API_ENDPOINTS.wallets.credits, { accountId }),
        {
          method: 'POST',
          body: input,
        },
      );
    },

    listPayouts(query: AdminWalletPayoutListQuery = {}) {
      return client.request<ReadonlyArray<AdminWalletPayoutDto>>(API_ENDPOINTS.wallets.payouts, {
        method: 'GET',
        query,
        retry: true,
      });
    },

    getPayout(payoutId: string) {
      return client.request<AdminWalletPayoutDto | undefined>(
        pathWithParams(API_ENDPOINTS.wallets.payout, { payoutId }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    transitionPayout(payoutId: string, input: AdminWalletPayoutTransitionInputDto) {
      return client.request<AdminWalletPayoutDto, AdminWalletPayoutTransitionInputDto>(
        pathWithParams(API_ENDPOINTS.wallets.payoutTransitions, { payoutId }),
        {
          method: 'POST',
          body: input,
        },
      );
    },

    listPaymentReconciliationReports() {
      return client.request<ReadonlyArray<PaymentReconciliationReportDto>>(
        API_ENDPOINTS.payments.reconciliationReports,
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    getPaymentReconciliationReport(reportId: string) {
      return client.request<PaymentReconciliationReportDto | undefined>(
        pathWithParams(API_ENDPOINTS.payments.reconciliationReport, { reportId }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    createPaymentReconciliationReport(input: PaymentReconciliationInputDto = {}) {
      return client.request<PaymentReconciliationReportDto, PaymentReconciliationInputDto>(
        API_ENDPOINTS.payments.reconciliationReports,
        {
          method: 'POST',
          body: input,
          timeoutMs: 30000,
        },
      );
    },

    listUnresolvedRefunds() {
      return client.request<UnresolvedRefundsResponseDto>(API_ENDPOINTS.payments.refundsUnresolved, {
        method: 'GET',
        retry: true,
      });
    },

    listRefunds(query: {
      paymentReference?: string;
      provider?: string;
      status?: string;
    } = {}) {
      return client.request<ReadonlyArray<PaymentRefundDto>>(API_ENDPOINTS.payments.refunds, {
        method: 'GET',
        query,
        retry: true,
      });
    },

    getRefund(refundReference: string) {
      return client.request<PaymentRefundDto | undefined>(
        pathWithParams(API_ENDPOINTS.payments.refundDetail, { refundReference }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    getRefundAccounting(paymentReference: string) {
      return client.request<PaymentRefundAccountingDto | undefined>(
        pathWithParams(API_ENDPOINTS.payments.refundAccounting, { paymentReference }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    initiateRefund(input: InitiateRefundDto) {
      return client.request<PaymentRefundDto, InitiateRefundDto>(API_ENDPOINTS.payments.refunds, {
        method: 'POST',
        body: input,
      });
    },

    reconcileRefund(refundReference: string, input: ReconcileRefundInputDto = {}) {
      return client.request<PaymentRefundDto, ReconcileRefundInputDto>(
        pathWithParams(API_ENDPOINTS.payments.refundReconcile, { refundReference }),
        {
          method: 'POST',
          body: input,
        },
      );
    },
  } as const;
}

export function createAdminRoomsApi(client = defaultAdminApiClient) {
  return {
    listActiveRooms(query: AdminActiveEntityQuery = {}) {
      return client.request<ReadonlyArray<ActiveEntityDto>>(API_ENDPOINTS.analytics.activeRooms, {
        method: 'GET',
        query,
        retry: true,
      });
    },

    listActiveReplays(query: AdminActiveEntityQuery = {}) {
      return client.request<ReadonlyArray<ActiveEntityDto>>(API_ENDPOINTS.analytics.activeReplays, {
        method: 'GET',
        query,
        retry: true,
      });
    },

    roomAnalytics(roomId: string) {
      return client.request<RoomAnalyticsDto>(
        pathWithParams(API_ENDPOINTS.analytics.room, { roomId }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    listRooms() {
      return client.request<ReadonlyArray<RoomDto>>(API_ENDPOINTS.rooms.list, {
        method: 'GET',
        retry: true,
      });
    },

    getRoom(id: string) {
      return client.request<RoomDto | undefined>(pathWithParams(API_ENDPOINTS.rooms.detail, { id }), {
        method: 'GET',
        retry: true,
      });
    },

    listReplays(query: AdminReplayListQuery = {}) {
      return client.request<ReadonlyArray<ReplayDto>>(API_ENDPOINTS.replays.list, {
        method: 'GET',
        query,
        retry: true,
      });
    },

    listRoomReplays(id: string) {
      return client.request<ReadonlyArray<ReplayDto>>(pathWithParams(API_ENDPOINTS.rooms.replays, { id }), {
        method: 'GET',
        retry: true,
      });
    },

    processRoomReplay(id: string, replayId: string) {
      return client.request<ReplayDto>(
        pathWithParams(API_ENDPOINTS.rooms.processReplay, { id, replayId }),
        {
          method: 'POST',
        },
      );
    },

    archiveRoomReplay(id: string, replayId: string) {
      return client.request<ReplayDto>(
        pathWithParams(API_ENDPOINTS.rooms.archiveReplay, { id, replayId }),
        {
          method: 'POST',
        },
      );
    },

    processReplay(id: string) {
      return client.request<ReplayDto>(pathWithParams(API_ENDPOINTS.replays.process, { id }), {
        method: 'POST',
      });
    },

    archiveReplay(id: string) {
      return client.request<ReplayDto>(pathWithParams(API_ENDPOINTS.replays.archive, { id }), {
        method: 'POST',
      });
    },
  } as const;
}

export function createAdminEscalationsApi(client = defaultAdminApiClient) {
  return {
    listModerationCases(query: AdminModerationCaseListQuery = {}) {
      return client.request<ReadonlyArray<AdminModerationCaseDto>>(API_ENDPOINTS.moderation.cases, {
        method: 'GET',
        query,
        retry: true,
      });
    },

    listVisitSessions(query: AdminVisitSafetySessionListQuery = {}) {
      return client.request<ReadonlyArray<VisitSafetySessionDto>>(API_ENDPOINTS.visitSafety.sessions, {
        method: 'GET',
        query,
        retry: true,
      });
    },

    listVisitLogs(query: AdminVisitSafetyLogQuery = {}) {
      return client.request<ReadonlyArray<VisitSafetyLogDto>>(API_ENDPOINTS.visitSafety.logs, {
        method: 'GET',
        query,
        retry: true,
      });
    },

    addVisitAdminNote(id: string, input: AdminVisitSafetyNoteInputDto) {
      return client.request<AdminVisitSafetyNoteResultDto, AdminVisitSafetyNoteInputDto>(
        pathWithParams(API_ENDPOINTS.visitSafety.adminNotes, { id }),
        {
          method: 'POST',
          body: input,
        },
      );
    },

    runNoCheckoutDetection(input: { now?: string } = {}) {
      return client.request<{
        readonly checkedAt: string;
        readonly flagged: ReadonlyArray<VisitSafetySessionDto>;
      }>(API_ENDPOINTS.visitSafety.noCheckoutDetection, {
        method: 'POST',
        body: input,
      });
    },
  } as const;
}

export function createAdminReportsApi(client = defaultAdminApiClient) {
  return {
    listModerationCases(query: AdminModerationCaseListQuery = {}) {
      return client.request<ReadonlyArray<AdminModerationCaseDto>>(API_ENDPOINTS.moderation.cases, {
        method: 'GET',
        query,
        retry: true,
      });
    },

    listRoomReports(id: string) {
      return client.request<ReadonlyArray<HealthcareRoomModerationReportDto>>(
        pathWithParams(roomReportsPath, { id }),
        {
          method: 'GET',
          retry: true,
        },
      );
    },

    listPaymentReconciliationReports() {
      return createAdminFinanceApi(client).listPaymentReconciliationReports();
    },

    getPaymentReconciliationReport(reportId: string) {
      return createAdminFinanceApi(client).getPaymentReconciliationReport(reportId);
    },

    createPaymentReconciliationReport(input: PaymentReconciliationInputDto = {}) {
      return createAdminFinanceApi(client).createPaymentReconciliationReport(input);
    },

    listEscrowReconciliationReports() {
      return createAdminProtectedTransactionsApi(client).listReconciliationReports();
    },

    getEscrowReconciliationReport(reportId: string) {
      return createAdminProtectedTransactionsApi(client).getReconciliationReport(reportId);
    },

    createEscrowReconciliationReport(input: AdminReconciliationReportInputDto = {}) {
      return createAdminProtectedTransactionsApi(client).createReconciliationReport(input);
    },
  } as const;
}

export function requireAdminApiList<T>(value: unknown, label: string): T[] {
  if (!Array.isArray(value)) {
    throw new AdminApiError({
      kind: 'parse',
      message: `${label} response was not a list.`,
      details: value,
      retryable: false,
    });
  }

  return value as T[];
}

export function getStoredAdminAuthTokens(): AdminAuthTokens | undefined {
  const accessToken = readStorage(ADMIN_AUTH_STORAGE_KEYS.accessToken);

  if (!accessToken) {
    return undefined;
  }

  return {
    accessToken,
    refreshToken: readStorage(ADMIN_AUTH_STORAGE_KEYS.refreshToken) ?? undefined,
  };
}

export function setStoredAdminAuth(response: AdminAuthResponseDto): void {
  void browserAdminAuthProvider.onTokensChanged?.(
    {
      accessToken: response.accessToken,
      refreshToken: response.refreshToken,
    },
    response,
  );
}

export function clearStoredAdminAuth(): void {
  removeStorage(ADMIN_AUTH_STORAGE_KEYS.accessToken);
  removeStorage(ADMIN_AUTH_STORAGE_KEYS.refreshToken);
  removeStorage(ADMIN_AUTH_STORAGE_KEYS.user);
  removeStorage(ADMIN_AUTH_STORAGE_KEYS.session);
}

export async function adminApiRequest<T>(
  path: string,
  {
    method = 'GET',
    body,
    token,
    timeoutMs = DEFAULT_ADMIN_API_TIMEOUT_MS,
    retries = 1,
    query,
  }: AdminRequestOptions = {},
): Promise<T> {
  return defaultAdminApiClient.request<T>(path, {
    method,
    body,
    query,
    timeoutMs,
    retry: retries > 0 ? { attempts: retries + 1 } : false,
    auth: token ? 'optional' : 'none',
    headers: token
      ? {
          Authorization: `Bearer ${token}`,
        }
      : undefined,
  });
}

export function loginAdmin(email: string, password: string, deviceId: string) {
  return adminApiRequest<AdminAuthResponse>(API_ENDPOINTS.auth.login, {
    method: 'POST',
    body: { email, password, deviceId },
    retries: 0,
  });
}

export function refreshAdminSession(refreshToken: string, deviceId?: string) {
  return adminApiRequest<AdminAuthResponse>(API_ENDPOINTS.auth.refresh, {
    method: 'POST',
    body: { refreshToken, deviceId },
    retries: 0,
  });
}

export function logoutAdmin(refreshToken: string) {
  return adminApiRequest<{ loggedOut: boolean }>(API_ENDPOINTS.auth.logout, {
    method: 'POST',
    body: { refreshToken },
    retries: 0,
  });
}

export function fetchModerationCases(token: string, status?: ModerationCaseStatus) {
  return adminApiRequest<ModerationCaseDto[]>(API_ENDPOINTS.moderation.cases, {
    token,
    query: { status },
  });
}

export function updateModerationCaseStatus(
  token: string,
  id: string,
  status: ModerationCaseStatus,
  note?: string,
) {
  return adminApiRequest<ModerationCaseDto>(
    pathWithParams(API_ENDPOINTS.moderation.caseStatus, { id }),
    {
      method: 'POST',
      token,
      body: { status, note },
      retries: 0,
    },
  );
}

export function performModerationCaseAction(
  token: string,
  id: string,
  action: ModerationCaseAction,
  note?: string,
) {
  const actionPath = API_ENDPOINTS.moderation.caseAction;

  if (actionPath) {
    return adminApiRequest<ModerationCaseDto>(pathWithParams(actionPath, { id }), {
      method: 'POST',
      token,
      body: { action, note },
      retries: 0,
    });
  }

  return updateModerationCaseStatus(token, id, moderationStatusForAction(action), note);
}

export function fetchVerificationRecords(token: string, status?: string) {
  return adminApiRequest<AdminVerificationRecordDto[]>(API_ENDPOINTS.verification.list, {
    token,
    query: { status },
  });
}

export function fetchProtectedTransactions(token: string, status?: string) {
  return adminApiRequest<ProtectedTransactionDto[]>(
    API_ENDPOINTS.protectedTransactions.list,
    {
      token,
      query: { status },
    },
  );
}

export function fetchEscrowDisputes(token: string, status?: string) {
  return adminApiRequest<EscrowDisputeDto[]>(API_ENDPOINTS.protectedTransactions.disputes, {
    token,
    query: { status },
  });
}

export function createEscrowReconciliationReport(token: string) {
  return adminApiRequest<EscrowReconciliationReportDto>(
    API_ENDPOINTS.protectedTransactions.reconciliation,
    {
      method: 'POST',
      token,
      body: {},
      retries: 0,
    },
  );
}

export function pathWithParams(template: string, params: AdminApiPathParams): string {
  return template.replace(/:([A-Za-z0-9_]+)/g, (match, key: string) => {
    const value = params[key];

    if (value === undefined || value === null) {
      throw new AdminApiError({
        kind: 'unknown',
        message: `Missing API path parameter "${key}" for ${template}.`,
        retryable: false,
      });
    }

    return encodeURIComponent(String(value));
  });
}

export function buildAdminApiUrl(
  baseUrl: string,
  path: string,
  query?: AdminQueryParams,
): string {
  const isAbsolute = /^https?:\/\//i.test(path);
  const normalizedPath = isAbsolute ? path : `${trimTrailingSlash(baseUrl)}/${trimLeadingSlash(path)}`;
  const queryString = serializeAdminApiQuery(query);

  if (!queryString) {
    return normalizedPath;
  }

  return `${normalizedPath}${normalizedPath.includes('?') ? '&' : '?'}${queryString}`;
}

export function serializeAdminApiQuery(query?: AdminQueryParams): string {
  if (!query) {
    return '';
  }

  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }

    if (Array.isArray(value)) {
      for (const item of value) {
        params.append(key, String(item));
      }
      continue;
    }

    params.set(key, String(value));
  }

  return params.toString();
}

export function isAdminApiError(error: unknown): error is AdminApiError {
  return error instanceof AdminApiError;
}

export function toAdminApiError(error: unknown): AdminApiError {
  if (error instanceof AdminApiError) {
    return error;
  }

  if (isAdminApiErrorShape(error)) {
    return new AdminApiError(error);
  }

  if (error instanceof Error) {
    return new AdminApiError({
      kind: 'unknown',
      message: error.message,
      details: error,
      retryable: false,
    });
  }

  return new AdminApiError({
    kind: 'unknown',
    message: 'Unknown admin API failure.',
    details: error,
    retryable: false,
  });
}

export function isRetryableAdminApiError(error: AdminApiErrorShape): boolean {
  if (error.retryable) {
    return true;
  }

  if (error.kind === 'network' || error.kind === 'timeout') {
    return true;
  }

  return Boolean(
    error.statusCode &&
      (error.statusCode === 408 ||
        error.statusCode === 425 ||
        error.statusCode === 429 ||
        error.statusCode >= 500),
  );
}

export async function withAdminApiRetry<T>(
  operation: () => Promise<T>,
  options: AdminApiRetryOptions = {},
): Promise<T> {
  const attempts = Math.max(1, options.attempts ?? 2);
  const delayMs = Math.max(0, options.delayMs ?? 300);
  const maxDelayMs = Math.max(delayMs, options.maxDelayMs ?? 3000);
  const backoffFactor = Math.max(1, options.backoffFactor ?? 2);
  let lastError: AdminApiError | undefined;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      const apiError = toAdminApiError(error);
      lastError = apiError;
      const canRetry = options.retryOn
        ? options.retryOn(apiError.toJSON(), attempt)
        : isRetryableAdminApiError(apiError);

      if (!canRetry || attempt >= attempts) {
        throw apiError;
      }

      const nextDelay = Math.min(delayMs * backoffFactor ** (attempt - 1), maxDelayMs);
      await sleep(nextDelay);
    }
  }

  throw lastError;
}

export function adminApiIdle<TData>(data?: TData): AdminApiLoadable<TData> {
  return {
    status: 'idle',
    data,
  };
}

export function adminApiLoading<TData>(data?: TData): AdminApiLoadable<TData> {
  return {
    status: 'loading',
    data,
  };
}

export function adminApiSuccess<TData>(data: TData): AdminApiLoadable<TData> {
  return {
    status: 'success',
    data,
    updatedAt: new Date().toISOString(),
  };
}

export function adminApiFailure<TData>(
  error: unknown,
  data?: TData,
): AdminApiLoadable<TData> {
  return {
    status: 'error',
    data,
    error: toAdminApiError(error).toJSON(),
    updatedAt: new Date().toISOString(),
  };
}

export async function loadAdminApiResource<TData>(
  loader: () => Promise<TData>,
  previousData?: TData,
): Promise<AdminApiLoadable<TData>> {
  try {
    return adminApiSuccess(await loader());
  } catch (error) {
    return adminApiFailure(error, previousData);
  }
}

function transitionVerification(
  client: AdminApiClient,
  template: string,
  id: string,
  input: VerificationTransitionDto,
) {
  return client.request<AdminVerificationRecordDto, VerificationTransitionDto>(
    pathWithParams(template, { id }),
    {
      method: 'POST',
      body: {
        note: input.note,
        evidence: input.evidence,
      },
    },
  );
}

function moderationStatusForAction(action: ModerationCaseAction): ModerationCaseStatus {
  switch (action) {
    case 'approve':
    case 'resolve':
    case 'unlock':
      return 'resolved';
    case 'reject':
      return 'dismissed';
    case 'escalate':
      return 'escalated';
    case 'lock':
      return 'in_review';
    default:
      return 'in_review';
  }
}

function methodForBody(body: unknown): AdminHttpMethod {
  return body === undefined ? 'GET' : 'POST';
}

function mergeHeaders(target: Headers, source?: HeadersInit): void {
  if (!source) {
    return;
  }

  new Headers(source).forEach((value, key) => {
    target.set(key, value);
  });
}

function serializeAdminApiBody(body: unknown, headers: Headers): BodyInit | undefined {
  if (body === undefined) {
    return undefined;
  }

  if (isBodyInit(body)) {
    return body;
  }

  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  return JSON.stringify(body);
}

function isBodyInit(value: unknown): value is BodyInit {
  return (
    typeof value === 'string' ||
    value instanceof ArrayBuffer ||
    (typeof Blob !== 'undefined' && value instanceof Blob) ||
    (typeof FormData !== 'undefined' && value instanceof FormData) ||
    (typeof URLSearchParams !== 'undefined' && value instanceof URLSearchParams)
  );
}

async function parseAdminApiResponse<TResponse>(
  response: Response,
  responseType: AdminResponseType,
): Promise<TResponse> {
  if (!response.ok) {
    throw await normalizeHttpFailure(response);
  }

  if (response.status === 204 || responseType === 'void') {
    return undefined as TResponse;
  }

  if (responseType === 'blob') {
    return (await response.blob()) as TResponse;
  }

  if (responseType === 'arrayBuffer') {
    return (await response.arrayBuffer()) as TResponse;
  }

  const text = await response.text();

  if (responseType === 'text') {
    return text as TResponse;
  }

  if (!text) {
    return undefined as TResponse;
  }

  try {
    return JSON.parse(text) as TResponse;
  } catch (error) {
    throw new AdminApiError({
      kind: 'parse',
      statusCode: response.status,
      message: 'Admin API response could not be parsed as JSON.',
      details: {
        error,
        body: text,
      },
      retryable: false,
    });
  }
}

async function normalizeHttpFailure(response: Response): Promise<AdminApiError> {
  const text = await response.text().catch(() => '');
  const payload = parseBackendErrorPayload(text);
  const message = messageFromBackendError(payload, response.statusText);

  return new AdminApiError({
    kind: 'http',
    message,
    statusCode: payload?.statusCode ?? response.status,
    requestId: payload?.requestId ?? response.headers.get('x-request-id') ?? undefined,
    path: payload?.path,
    method: payload?.method,
    timestamp: payload?.timestamp,
    details: payload?.error ?? text,
    retryable:
      response.status === 408 ||
      response.status === 425 ||
      response.status === 429 ||
      response.status >= 500,
  });
}

function normalizeFetchFailure(error: unknown, timedOut: boolean): AdminApiError {
  if (timedOut) {
    return new AdminApiError({
      kind: 'timeout',
      message: 'Admin API request timed out.',
      details: error,
      retryable: true,
    });
  }

  if (isAbortError(error)) {
    return new AdminApiError({
      kind: 'abort',
      message: 'Admin API request was cancelled.',
      details: error,
      retryable: false,
    });
  }

  if (error instanceof TypeError) {
    return new AdminApiError({
      kind: 'network',
      message: error.message || 'Admin API network request failed.',
      details: error,
      retryable: true,
    });
  }

  return toAdminApiError(error);
}

function parseBackendErrorPayload(text: string): AdminBackendErrorPayload | undefined {
  if (!text) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(text);
    return isObject(parsed) ? (parsed as AdminBackendErrorPayload) : undefined;
  } catch {
    return undefined;
  }
}

function messageFromBackendError(
  payload: AdminBackendErrorPayload | undefined,
  fallback: string,
): string {
  const error = payload?.error;

  if (typeof error === 'string') {
    return error;
  }

  if (isObject(error)) {
    const message = error.message;

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    if (typeof message === 'string') {
      return message;
    }

    if (typeof error.error === 'string') {
      return error.error;
    }
  }

  return fallback || 'Admin API request failed.';
}

function createTimeoutSignal(signal: AbortSignal | undefined, timeoutMs: number) {
  const controller = new AbortController();
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const abortFromParent = () => controller.abort();

  if (signal?.aborted) {
    controller.abort();
  } else if (signal) {
    signal.addEventListener('abort', abortFromParent, { once: true });
  }

  if (timeoutMs > 0) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    dispose: () => {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }

      signal?.removeEventListener('abort', abortFromParent);
    },
  };
}

function isAbortError(error: unknown): boolean {
  return isObject(error) && error.name === 'AbortError';
}

function isAdminApiErrorShape(error: unknown): error is Omit<AdminApiErrorShape, 'name'> {
  return isObject(error) && typeof error.message === 'string' && typeof error.kind === 'string';
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function trimLeadingSlash(value: string): string {
  return value.replace(/^\/+/, '');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function readStorage(key: string): string | null {
  if (typeof window === 'undefined') {
    return null;
  }

  return window.localStorage.getItem(key);
}

function writeStorage(key: string, value: string): void {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(key, value);
}

function removeStorage(key: string): void {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.removeItem(key);
}
