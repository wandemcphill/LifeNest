import { resolveAdminApiBaseUrl } from '../../lib/admin-runtime-config';

export type ModerationCaseStatus =
  | 'open'
  | 'in_review'
  | 'escalated'
  | 'crisis_escalated'
  | 'medical_escalated'
  | 'resolved'
  | 'dismissed';

export type ModerationCaseAction = 'approve' | 'reject' | 'escalate' | 'resolve' | 'lock' | 'unlock';

export type ModerationSeverity = 'low' | 'medium' | 'high' | 'critical';

export type ModerationEscalationStatus =
  | 'none'
  | 'moderator_review'
  | 'medical_safety_review'
  | 'crisis_response'
  | 'emergency_care';

export type ModerationSignalRecord = {
  code: string;
  severity: ModerationSeverity;
  matchedTerms: string[];
  message: string;
};

export type ModerationCaseRecord = {
  id: string;
  type: string;
  status: ModerationCaseStatus;
  version?: number;
  idempotencyKey?: string;
  lastActionKey?: string;
  source: string;
  severity: ModerationSeverity;
  content: string;
  signals: ModerationSignalRecord[];
  escalationRequired: boolean;
  escalationStatus: ModerationEscalationStatus;
  humanReviewRequired: boolean;
  safeResponseRequired: boolean;
  amplificationLocked?: boolean;
  report?: {
    reason: string;
    reporterId?: string;
    targetId?: string;
    targetType: string;
    receivedAt: string;
  };
  supportGroupSafety?: {
    supportGroupId?: string;
    crisisDetected: boolean;
    harmfulMedicalAdviceDetected: boolean;
    misinformationDetected: boolean;
    identityExposureRisk: boolean;
    allowedToPost: boolean;
    reviewReasons: string[];
  };
  medicalGuardrail?: {
    highRiskMedicalOutput: boolean;
    emergencyDetected: boolean;
    misinformationDetected: boolean;
    amplificationAllowed: boolean;
    reviewReasons: string[];
    misinformationReview?: {
      detected: boolean;
      riskLevel: 'none' | 'medium' | 'high';
      reviewRequired: boolean;
      amplificationAllowed: boolean;
    };
  };
  lastAction?: {
    action: string;
    actorId?: string;
    actorRole?: string;
    at: string;
    note?: string;
  };
  createdAt: string;
  updatedAt: string;
  history: Array<{
    status: ModerationCaseStatus;
    at: string;
    note?: string;
    action?: string;
    actorId?: string;
    actorRole?: string;
    amplificationLocked?: boolean;
  }>;
};

type FetchModerationCasesOptions = {
  status?: ModerationCaseStatus;
  signal?: AbortSignal;
  accessToken?: string;
};

type ApplyModerationCaseActionOptions = {
  accessToken?: string;
  expectedVersion?: number;
  idempotencyKey?: string;
};

export class ModerationApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ModerationApiError';
    this.status = status;
  }
}

const actionStatusFallback: Record<ModerationCaseAction, ModerationCaseStatus> = {
  approve: 'resolved',
  reject: 'dismissed',
  escalate: 'escalated',
  resolve: 'resolved',
  lock: 'in_review',
  unlock: 'in_review',
};

export async function fetchModerationCases(options: FetchModerationCasesOptions = {}) {
  const query = options.status ? `?status=${encodeURIComponent(options.status)}` : '';

  return moderationRequest<ModerationCaseRecord[]>(`/moderation/cases${query}`, {
    signal: options.signal,
    accessToken: options.accessToken,
  });
}

export async function applyModerationCaseAction(
  id: string,
  action: ModerationCaseAction,
  options: ApplyModerationCaseActionOptions = {},
) {
  try {
    return await moderationRequest<ModerationCaseRecord>(
      `/moderation/cases/${encodeURIComponent(id)}/actions`,
      {
        method: 'POST',
        accessToken: options.accessToken,
        body: JSON.stringify({
          action,
          note: noteForAction(action),
          expectedVersion: options.expectedVersion,
          idempotencyKey: options.idempotencyKey,
        }),
      },
    );
  } catch (error) {
    if (error instanceof ModerationApiError && [404, 405].includes(error.status)) {
      if (action === 'lock' || action === 'unlock') {
        throw error;
      }

      return transitionModerationCase(id, actionStatusFallback[action], noteForAction(action), options);
    }

    throw error;
  }
}

async function transitionModerationCase(
  id: string,
  status: ModerationCaseStatus,
  note: string,
  options: ApplyModerationCaseActionOptions = {},
) {
  return moderationRequest<ModerationCaseRecord>(
    `/moderation/cases/${encodeURIComponent(id)}/status`,
    {
      method: 'POST',
      accessToken: options.accessToken,
      body: JSON.stringify({
        status,
        note,
        expectedVersion: options.expectedVersion,
        idempotencyKey: options.idempotencyKey,
      }),
    },
  );
}

async function moderationRequest<T>(path: string, init: RequestInit & { accessToken?: string } = {}) {
  const response = await fetch(`${adminApiBaseUrl()}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.accessToken ? { Authorization: `Bearer ${init.accessToken}` } : {}),
      ...init.headers,
    },
  });

  if (!response.ok) {
    throw new ModerationApiError(await responseErrorMessage(response), response.status);
  }

  return (await response.json()) as T;
}

async function responseErrorMessage(response: Response) {
  const fallback = `Moderation request failed with status ${response.status}.`;

  try {
    const payload = (await response.json()) as {
      message?: unknown;
      error?: unknown;
    };
    const message = payload?.message ?? payload?.error;

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    if (typeof message === 'string' && message.trim()) {
      return message;
    }
  } catch {
    return fallback;
  }

  return fallback;
}

function adminApiBaseUrl() {
  return resolveAdminApiBaseUrl();
}

function noteForAction(action: ModerationCaseAction) {
  switch (action) {
    case 'approve':
      return 'approved_from_admin_moderation_queue';
    case 'reject':
      return 'rejected_from_admin_moderation_queue';
    case 'escalate':
      return 'escalated_from_admin_moderation_queue';
    case 'resolve':
      return 'resolved_from_admin_moderation_queue';
    case 'lock':
      return 'amplification_locked_from_admin_moderation_queue';
    case 'unlock':
      return 'amplification_unlocked_from_admin_moderation_queue';
  }
}
