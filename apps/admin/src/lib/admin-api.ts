import { API_ENDPOINTS } from '@lifenest/contracts';
import type {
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
  HospitalRegistrationVerificationDto,
  LoginDto,
  ModerationCaseAction,
  ModerationCaseDto,
  ModerationCaseStatus,
  ProfessionalLicenseVerificationDto,
  ProtectedCheckoutInputDto,
  ProtectedTransactionDto,
  ProtectedTransactionEntityType,
  ProtectedTransactionQuoteDto,
  RefreshSessionDto,
  RefreshTokenDto,
  TransactionProtectionPolicyDto,
  TrustSignalSnapshotDto,
  VerificationEvidenceDto,
  VerificationStatus,
  VerificationTransitionDto,
} from '../types/admin-api';
import { resolveAdminApiBaseUrl } from './admin-runtime-config';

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
    moderation: createAdminModerationApi(client),
    verification: createAdminVerificationApi(client),
    protectedTransactions: createAdminProtectedTransactionsApi(client),
  } as const;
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
        AdminVerificationRecordDto & { readonly verified: true },
        ProfessionalLicenseVerificationDto
      >(API_ENDPOINTS.verification.professionalLicense, {
        method: 'POST',
        body: input,
      });
    },

    verifyHospitalRegistration(input: HospitalRegistrationVerificationDto) {
      return client.request<
        AdminVerificationRecordDto & { readonly verified: true },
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

    release(id: string, input: AdminReleaseProtectedTransactionDto = {}) {
      return client.request<EscrowReleaseAttemptDto, AdminReleaseProtectedTransactionDto>(
        pathWithParams(API_ENDPOINTS.protectedTransactions.release, { id }),
        {
          method: 'POST',
          body: input,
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
      input: AdminCreateDisputeEvidenceDto = {},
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

export function approveVerification(token: string, id: string, notes?: string) {
  return adminApiRequest<AdminVerificationRecordDto>(
    pathWithParams(API_ENDPOINTS.verification.approve, { id }),
    { method: 'POST', token, body: notes ? { notes } : {}, retries: 0 },
  );
}

export function rejectVerification(token: string, id: string, notes?: string) {
  return adminApiRequest<AdminVerificationRecordDto>(
    pathWithParams(API_ENDPOINTS.verification.reject, { id }),
    { method: 'POST', token, body: notes ? { notes } : {}, retries: 0 },
  );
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

export function fetchEscrowReconciliationReports(token: string) {
  return adminApiRequest<EscrowReconciliationReportDto[]>(
    API_ENDPOINTS.protectedTransactions.reconciliation,
    {
      token,
    },
  );
}

export function fetchVisitSafetySessions(token: string, status?: string) {
  return adminApiRequest<unknown[]>(API_ENDPOINTS.visitSafety.sessions, {
    token,
    query: { status },
  });
}

export function fetchVisitSafetyLogs(token: string, sessionId?: string) {
  return adminApiRequest<unknown[]>(
    sessionId
      ? pathWithParams(API_ENDPOINTS.visitSafety.sessionLogs, { id: sessionId })
      : API_ENDPOINTS.visitSafety.logs,
    {
      token,
    },
  );
}

export interface TreasurySnapshotDto {
  totalTreasury: number;
  creatorLiabilities: number;
  pendingPayouts: number;
  availableBalance: number;
  withdrawnBalance: number;
  currency: string;
  generatedAt: string;
}

export interface PlatformPayoutDto {
  id: string;
  amount: number;
  currency: string;
  provider: string;
  reference: string;
  status: string;
  sourceAccount?: string;
  initiatedBy?: string;
  providerReference?: string | null;
  destination?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt?: string;
}

export function fetchTreasurySnapshot(token: string, currency = 'NGN') {
  return adminApiRequest<TreasurySnapshotDto>(API_ENDPOINTS.treasury.snapshot, {
    token,
    query: { currency },
  });
}

export function fetchPlatformPayouts(token: string) {
  return adminApiRequest<PlatformPayoutDto[]>(API_ENDPOINTS.payments.platformPayouts, {
    token,
  });
}

export function executePlatformPayout(
  token: string,
  body: {
    amount: number;
    currency: string;
    provider: string;
    reference?: string;
    destination?: Record<string, unknown>;
  },
) {
  return adminApiRequest<{ platformPayout: PlatformPayoutDto }>(
    API_ENDPOINTS.payments.platformPayouts,
    {
      method: 'POST',
      token,
      body,
      retries: 0,
    },
  );
}

export function retryPlatformPayout(token: string, payoutId: string) {
  return adminApiRequest<PlatformPayoutDto>(
    pathWithParams(API_ENDPOINTS.payments.payoutRetry, { payoutId }),
    {
      method: 'POST',
      token,
      body: {},
      retries: 0,
    },
  );
}

export interface CreatorEconomyEventDto {
  creatorId?: string;
  type?: string;
  amount?: number;
  creatorAmount?: number;
  platformAmount?: number;
  metadata?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface CreatorEconomyMetricsDto {
  creatorId?: string;
  subscribers: number;
  roomRentals: number;
  replayPurchases: number;
  tips: number;
  monthlyRevenue: number;
  platformRevenue: number;
  split: string;
  events: CreatorEconomyEventDto[];
}

export function fetchCreatorEconomyMetrics(token: string, creatorId?: string) {
  return adminApiRequest<CreatorEconomyMetricsDto>(API_ENDPOINTS.creatorEconomy.metrics, {
    token,
    query: creatorId ? { creatorId } : undefined,
  });
}

// --- Monetization configuration (revenue levers) ---

export interface PostingFeeMapDto {
  PHOTO: number;
  VIDEO: number;
  FEATURED: number;
}

export function fetchPostingFees(token: string) {
  return adminApiRequest<PostingFeeMapDto>(API_ENDPOINTS.postingFees.list, { token });
}

export function updatePostingFees(token: string, patch: Partial<PostingFeeMapDto>) {
  return adminApiRequest<PostingFeeMapDto>(API_ENDPOINTS.postingFees.update, {
    method: 'POST',
    token,
    body: patch,
    retries: 0,
  });
}

export interface TippingCommissionDto {
  tipCommissionPercent: number;
}

export function fetchTippingCommission(token: string) {
  return adminApiRequest<TippingCommissionDto>(API_ENDPOINTS.tipping.commission, { token });
}

export function updateTippingCommission(token: string, percent: number) {
  return adminApiRequest<TippingCommissionDto>(API_ENDPOINTS.tipping.commission, {
    method: 'POST',
    token,
    body: { percent },
    retries: 0,
  });
}

// Aggregate admin economy settings (single read/write surface). Used here for
// the org-commerce booking commission lever, which has no dedicated endpoint.
export type CommissionPolicyDto =
  | { kind: 'percent'; pct: number }
  | { kind: 'flat'; amount: number }
  | { kind: 'percent_capped'; pct: number; floor: number; cap: number }
  | { kind: 'none' };

export interface EconomySettingsDto {
  tipCommissionPercent: number;
  orgCommerceCommissionPercent: number;
  coinConversionRate: number;
  coinConversionFeePercent: number;
  postingFees: { PHOTO: number; VIDEO: number; FEATURED: number };
  commissionPolicies: Record<string, CommissionPolicyDto>;
  providers: {
    defaultProvider: 'paystack' | 'korapay';
    autoFailover: boolean;
    paystackEnabled: boolean;
    korapayEnabled: boolean;
  };
}

export function fetchEconomySettings(token: string) {
  return adminApiRequest<EconomySettingsDto>(API_ENDPOINTS.adminEconomy.settings, { token });
}

export function updateOrgCommerceCommission(token: string, percent: number) {
  return adminApiRequest<EconomySettingsDto>(API_ENDPOINTS.adminEconomy.settings, {
    method: 'POST',
    token,
    body: { orgCommerceCommissionPercent: percent },
    retries: 0,
  });
}

// Re-price a single commission category (percent categories only from the UI;
// capped/flat/none are shown read-only). Persisted to the shared policy singleton.
export function updateCommissionCategory(token: string, category: string, pct: number) {
  return adminApiRequest<EconomySettingsDto>(API_ENDPOINTS.adminEconomy.settings, {
    method: 'POST',
    token,
    body: { commissionPolicies: { [category]: { kind: 'percent', pct } } },
    retries: 0,
  });
}

export interface CoinConversionConfigDto {
  rate: number;
  feePercent: number;
}

export function fetchCoinConversionConfig(token: string) {
  return adminApiRequest<CoinConversionConfigDto>(API_ENDPOINTS.coins.conversionConfig, {
    token,
  });
}

export function updateCoinConversionConfig(
  token: string,
  patch: Partial<CoinConversionConfigDto>,
) {
  return adminApiRequest<CoinConversionConfigDto>(API_ENDPOINTS.coins.conversionConfig, {
    method: 'POST',
    token,
    body: patch,
    retries: 0,
  });
}

export function fetchEscrowFeeTiers(token: string) {
  return adminApiRequest<EscrowFeeTierDto[]>(
    API_ENDPOINTS.protectedTransactions.feeTiers,
    { token },
  );
}

export function configureEscrowFeeTiers(token: string, tiers: EscrowFeeTierDto[]) {
  return adminApiRequest<EscrowFeeTierDto[]>(
    API_ENDPOINTS.protectedTransactions.feeTiers,
    {
      method: 'POST',
      token,
      body: { tiers },
      retries: 0,
    },
  );
}

// --- Payments operations ---

export interface PaymentProviderConfigDto {
  paystackEnabled: boolean;
  korapayEnabled: boolean;
  defaultProvider: string;
  autoFailover: boolean;
}

export interface PaymentProviderHealthDto {
  provider: string;
  enabled: boolean;
  healthy: boolean;
  [key: string]: unknown;
}

export function fetchPaymentProviderStatus(token: string) {
  return adminApiRequest<PaymentProviderHealthDto[] | Record<string, unknown>>(
    API_ENDPOINTS.payments.providersStatus,
    { token },
  );
}

export function fetchPaymentProviderConfig(token: string) {
  return adminApiRequest<PaymentProviderConfigDto>(API_ENDPOINTS.payments.providersConfig, {
    token,
  });
}

export function updatePaymentProviderConfig(
  token: string,
  patch: Partial<PaymentProviderConfigDto>,
) {
  return adminApiRequest<PaymentProviderConfigDto>(API_ENDPOINTS.payments.providersConfig, {
    method: 'POST',
    token,
    body: patch,
    retries: 0,
  });
}

export interface WebhookReceiptDto {
  key: string;
  provider: string;
  eventId: string;
  processingStatus: string;
  duplicate: boolean;
  receivedCount: number;
  duplicateCount: number;
  signatureVerified: boolean;
  receivedAt: string;
  lastReceivedAt: string;
  transactionReference?: string;
  lastError?: string;
}

export interface WebhookReceiptSummaryDto {
  generatedAt: string;
  provider?: string;
  receiptCount: number;
  duplicateCount: number;
  verifiedSignatureCount: number;
  unverifiedSignatureCount: number;
  retryableCount: number;
  failedCount: number;
  byProvider: Record<string, Record<string, number>>;
}

export function fetchWebhookReceipts(token: string, provider?: string) {
  return adminApiRequest<WebhookReceiptDto[]>(API_ENDPOINTS.payments.webhookReceipts, {
    token,
    query: provider ? { provider } : undefined,
  });
}

export function fetchWebhookReceiptSummary(token: string, provider?: string) {
  return adminApiRequest<WebhookReceiptSummaryDto>(
    API_ENDPOINTS.payments.webhookReceiptSummary,
    { token, query: provider ? { provider } : undefined },
  );
}

export interface ReconciliationReportDto {
  id: string;
  generatedAt: string;
  transactionCount: number;
  providerRecordCount: number;
  totals: { grossAmount: number; platformAmount: number; recipientAmount: number };
  byStatus?: Record<string, number>;
  byProvider?: Record<string, unknown>;
  mismatches?: unknown[];
}

export function fetchReconciliationReports(token: string) {
  return adminApiRequest<ReconciliationReportDto[]>(
    API_ENDPOINTS.payments.reconciliationReports,
    { token },
  );
}

export function createPaymentReconciliationReport(token: string) {
  return adminApiRequest<ReconciliationReportDto>(
    API_ENDPOINTS.payments.reconciliationReports,
    { method: 'POST', token, body: {}, retries: 0, timeoutMs: 30000 },
  );
}

export interface PaymentSplitDto {
  grossAmount: number;
  platformAmount: number;
  recipientAmount: number;
  platformPercentage: number;
  recipientPercentage: number;
}

export function previewPaymentSplit(token: string, amount: number) {
  return adminApiRequest<PaymentSplitDto>(API_ENDPOINTS.payments.splitPreview, {
    method: 'POST',
    token,
    body: { amount },
    retries: 0,
  });
}

// --- Audit log ---

export interface AuditEventDto {
  id: string;
  actorId?: string;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export function fetchAuditEvents(
  token: string,
  filters: { actorId?: string; entityType?: string; action?: string; limit?: number } = {},
) {
  return adminApiRequest<AuditEventDto[]>(API_ENDPOINTS.audit.list, {
    token,
    query: {
      actorId: filters.actorId,
      entityType: filters.entityType,
      action: filters.action,
      limit: filters.limit,
    },
  });
}

// --- Security signals ---

export interface SecuritySignalDto {
  subjectId: string;
  signals: string[];
  signalCount: number;
}

export interface SecurityRateLimitDto {
  key: string;
  count: number;
  resetAt: string;
  expired: boolean;
  retryAfterMs: number;
}

export function fetchSecuritySignals(token: string, subjectId?: string) {
  return adminApiRequest<SecuritySignalDto[]>(API_ENDPOINTS.security.signals, {
    token,
    query: subjectId ? { subjectId } : undefined,
  });
}

export function fetchSecurityRateLimits(token: string, key?: string) {
  return adminApiRequest<SecurityRateLimitDto[]>(API_ENDPOINTS.security.rateLimits, {
    token,
    query: key ? { key } : undefined,
  });
}

// --- Clinical emergency access (break-glass) ---
//
// Grants an operator time-boxed access to a patient's clinical continuity
// timeline outside the normal patient/prescriber relationship — e.g. a
// clinician covering for someone unavailable during an active emergency.
// Every grant is reviewRequired: true and audit-logged (clinical access
// lineage); this is the operator-facing audit trail for that log.

export interface EmergencyClinicalAccessGrantDto {
  id: string;
  actorId: string;
  actorRole?: string;
  patientId?: string;
  consultationId?: string;
  professionalId?: string;
  reason: string;
  grantedById?: string;
  grantedByRole?: string;
  startsAt: string;
  expiresAt: string;
  status: string;
  reviewRequired: boolean;
  reviewedAt?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export function fetchEmergencyClinicalAccessGrants(
  token: string,
  accessReason: string,
  patientId?: string,
) {
  return adminApiRequest<EmergencyClinicalAccessGrantDto[]>(API_ENDPOINTS.consultations.emergencyAccess, {
    token,
    query: patientId ? { accessReason, patientId } : { accessReason },
  });
}

export function grantEmergencyClinicalAccess(
  token: string,
  input: {
    actorId: string;
    actorRole?: string;
    patientId?: string;
    consultationId?: string;
    professionalId?: string;
    reason: string;
  },
) {
  return adminApiRequest<EmergencyClinicalAccessGrantDto>(API_ENDPOINTS.consultations.emergencyAccess, {
    method: 'POST',
    body: { ...input, accessReason: input.reason },
    token,
  });
}

// --- Platform analytics ---

export interface AnalyticsReportDto {
  generatedAt: string;
  totals: { events: number; users: number; creators: number; rooms: number; replays: number };
  engagement: {
    roomJoins: number;
    replayViews: number;
    replayCompletions: number;
    recommendationClicks: number;
    averageWatchTimeMinutes: number;
  };
  retention: { totalUsers: number; returningUsers: number; retentionRate: number; cohorts?: unknown[] };
  pipeline: { totalEvents: number; uniqueUsers: number; eventCounts?: Record<string, number> };
  [key: string]: unknown;
}

export function fetchAnalyticsReport(
  token: string,
  filters: { district?: string; creatorId?: string; since?: string; until?: string } = {},
) {
  return adminApiRequest<AnalyticsReportDto>(API_ENDPOINTS.analytics.report, {
    token,
    query: filters,
  });
}

export function fetchCreatorInsights(token: string, creatorId: string) {
  return adminApiRequest<Record<string, unknown>>(
    pathWithParams(API_ENDPOINTS.analytics.creator, { creatorId }),
    { token },
  );
}

export function fetchRoomAnalytics(token: string, roomId: string) {
  return adminApiRequest<Record<string, unknown>>(
    pathWithParams(API_ENDPOINTS.analytics.room, { roomId }),
    { token },
  );
}

export interface WebhookIdempotencyStatusDto {
  provider: string;
  eventId: string;
  key: string;
  processed: boolean;
  duplicateWouldBeIgnored: boolean;
  receipt?: WebhookReceiptDto;
}

export function fetchWebhookIdempotencyStatus(
  token: string,
  provider: string,
  eventId: string,
) {
  return adminApiRequest<WebhookIdempotencyStatusDto>(
    pathWithParams(API_ENDPOINTS.payments.webhookReceiptIdempotency, { provider, eventId }),
    { token },
  );
}

export interface HospitalRecordDto {
  id: string;
  name: string;
  address?: string;
  services: string[];
  verificationStatus: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export function fetchHospitals(token: string, status?: string) {
  return adminApiRequest<HospitalRecordDto[]>(API_ENDPOINTS.hospitals.list, {
    token,
    query: status ? { status } : undefined,
  });
}

export function registerHospital(
  token: string,
  body: { name: string; address?: string; services?: string[] },
) {
  return adminApiRequest<HospitalRecordDto>(API_ENDPOINTS.hospitals.register, {
    method: 'POST',
    token,
    body,
    retries: 0,
  });
}

export function transitionHospital(
  token: string,
  id: string,
  action: 'review' | 'approve' | 'reject' | 'suspend',
) {
  return adminApiRequest<HospitalRecordDto>(
    pathWithParams(API_ENDPOINTS.hospitals[action], { id }),
    { method: 'POST', token, body: {}, retries: 0 },
  );
}

export interface SupportEscalationDto {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  requesterId?: string | null;
  assignedTo?: string | null;
  detail?: string | null;
  resolutionNote?: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
}

export function fetchSupportEscalations(token: string, status?: string) {
  return adminApiRequest<SupportEscalationDto[]>(API_ENDPOINTS.supportEscalations.list, {
    token,
    query: status ? { status } : undefined,
  });
}

export function assignSupportEscalation(token: string, id: string, staffId?: string) {
  return adminApiRequest<SupportEscalationDto>(
    pathWithParams(API_ENDPOINTS.supportEscalations.assign, { id }),
    { method: 'POST', token, body: staffId ? { staffId } : {}, retries: 0 },
  );
}

export function resolveSupportEscalation(token: string, id: string, resolutionNote?: string) {
  return adminApiRequest<SupportEscalationDto>(
    pathWithParams(API_ENDPOINTS.supportEscalations.resolve, { id }),
    { method: 'POST', token, body: resolutionNote ? { resolutionNote } : {}, retries: 0 },
  );
}

export interface AdminRoomDto {
  id: string;
  title?: string;
  status?: string;
  hostId?: string;
  participantCount?: number;
  [key: string]: unknown;
}

export function fetchRooms(token: string) {
  return adminApiRequest<AdminRoomDto[]>(API_ENDPOINTS.rooms.list, { token });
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
