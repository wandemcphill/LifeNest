import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { resolveAdminApiBaseUrl } from '../../lib/admin-runtime-config';

export type EscrowMonitorStatus =
  | 'quoted'
  | 'awaiting_payment'
  | 'funded_held'
  | 'accepted'
  | 'in_progress'
  | 'completion_submitted'
  | 'release_pending'
  | 'released'
  | 'disputed'
  | 'refunded'
  | 'cancelled'
  | 'manual_review'
  | 'expired'
  | 'auto_release_pending';

export type EvidenceHookStatus =
  | 'awaiting_evidence'
  | 'ready_for_review'
  | 'verified'
  | 'needs_redaction';

export type ReconciliationStatus = 'matched' | 'fee_variance' | 'gateway_pending' | 'manual_review';

export type VisibilityState = 'standard' | 'limited' | 'staff_only' | 'release_locked';

export interface EscrowMonitorRow {
  id: string;
  buyerId: string;
  providerId: string;
  entityType: string;
  amount: number;
  fee: number;
  status: EscrowMonitorStatus;
  visibility: VisibilityState;
  ageHours: number;
  riskScore: number;
  buyerVisibleStage: string;
  providerVisibleStage: string;
  payoutHoldReason?: string;
  autoReleaseAt?: string;
}

export interface EvidenceArtifact {
  label: string;
  type: string;
  visibility: 'buyer' | 'provider' | 'staff_only';
  redaction: string;
}

export interface EvidenceReviewHook {
  id: string;
  disputeId: string;
  escrowId: string;
  requestedFrom: string;
  dueInHours: number;
  status: EvidenceHookStatus;
  reviewerCue: string;
  artifacts: EvidenceArtifact[];
}

export interface EscrowDisputeQueueRow {
  id: string;
  escrowId: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: string;
  reason: string;
  assignee: string;
  openedHoursAgo: number;
  recommendedActions: string[];
}

export interface EscrowReconciliationRow {
  id: string;
  escrowId: string;
  ledgerAmount: number;
  gatewayAmount: number;
  platformFee: number;
  variance: number;
  status: ReconciliationStatus;
  lastMatchedAt: string;
  note: string;
}

export interface SafetyTimelineEvent {
  time: string;
  label: string;
  detail: string;
}

export interface VisitSafetyLogRow {
  id: string;
  sessionId: string;
  participantId: string;
  providerId: string;
  status: string;
  startedAt: string;
  durationMinutes?: number;
  emergencyContactMasked: string;
  locationSummary: {
    checkIn: string;
    checkOut: string;
    redactionReason: string;
  };
  flags: string[];
  timeline: SafetyTimelineEvent[];
}

export interface ProtectedTransactionVisibilityRow {
  id: string;
  transactionId: string;
  surface: string;
  buyerVisibility: string;
  providerVisibility: string;
  adminVisibility: string;
  state: VisibilityState;
  reason: string;
}

export interface ProtectedTransactionMonitorData {
  escrowRows: EscrowMonitorRow[];
  evidenceHooks: EvidenceReviewHook[];
  disputeRows: EscrowDisputeQueueRow[];
  reconciliationRows: EscrowReconciliationRow[];
  visibilityRows: ProtectedTransactionVisibilityRow[];
  safetyLogs: VisitSafetyLogRow[];
}

export interface ProtectedTransactionAdminAction {
  action: string;
  targetId: string;
  targetType:
    | 'escrow'
    | 'evidence'
    | 'dispute'
    | 'reconciliation'
    | 'visibility'
    | 'visit_safety';
}

export type ProtectedTransactionLoadState = 'loading' | 'ready' | 'empty' | 'error';

export type TrustCoreReadSourceState = 'live' | 'derived' | 'fallback' | 'unsupported' | 'error';

export interface TrustCoreReadSource {
  name: string;
  state: TrustCoreReadSourceState;
  detail: string;
}

export interface ProtectedTransactionLiveReadResult {
  data: ProtectedTransactionMonitorData;
  loadedAt: string;
  sources: TrustCoreReadSource[];
}

export interface ProtectedTransactionMonitorStateProps {
  loadState?: ProtectedTransactionLoadState;
  loadMessage?: string;
  loadedAt?: string;
  sources?: TrustCoreReadSource[];
  usingFallback?: boolean;
  onRetry?: () => void;
}

interface ProtectedTransactionMonitorReadState extends ProtectedTransactionLiveReadResult {
  state: ProtectedTransactionLoadState;
  message?: string;
  usingFallback?: boolean;
}

type TrustCoreApiRecord = Record<string, unknown>;

type TrustCoreEndpointResult =
  | { ok: true; payload: unknown; status: number }
  | { ok: false; status?: number; message: string; unsupported?: boolean };

export const escrowMonitorRows: EscrowMonitorRow[] = [
  {
    id: 'escrow_home_visit_1024',
    buyerId: 'buyer_214',
    providerId: 'nurse_88',
    entityType: 'healthcare_booking',
    amount: 45000,
    fee: 500,
    status: 'funded_held',
    visibility: 'standard',
    ageHours: 18,
    riskScore: 22,
    buyerVisibleStage: 'Visit checked in - funds held',
    providerVisibleStage: 'Payout available after checkout review',
    autoReleaseAt: '2026-05-30 10:00 UTC',
  },
  {
    id: 'escrow_order_783',
    buyerId: 'buyer_601',
    providerId: 'store_32',
    entityType: 'storefront_order',
    amount: 172000,
    fee: 1000,
    status: 'release_pending',
    visibility: 'limited',
    ageHours: 41,
    riskScore: 36,
    buyerVisibleStage: 'Delivery confirmed - refund window open',
    providerVisibleStage: 'Release pending buyer window',
  },
  {
    id: 'escrow_consult_511',
    buyerId: 'buyer_910',
    providerId: 'doctor_42',
    entityType: 'consultation',
    amount: 30000,
    fee: 500,
    status: 'disputed',
    visibility: 'release_locked',
    ageHours: 12,
    riskScore: 78,
    buyerVisibleStage: 'Dispute open - evidence requested',
    providerVisibleStage: 'Dispute open - payout locked',
    payoutHoldReason: 'Completion evidence conflicts with booked service window.',
  },
  {
    id: 'escrow_visit_1188',
    buyerId: 'buyer_402',
    providerId: 'physio_11',
    entityType: 'home_visit',
    amount: 85000,
    fee: 750,
    status: 'manual_review',
    visibility: 'staff_only',
    ageHours: 7,
    riskScore: 91,
    buyerVisibleStage: 'Safety review in progress',
    providerVisibleStage: 'Admin review in progress',
    payoutHoldReason: 'Visit duration and safety log need manual review.',
  },
];

export const evidenceReviewHooks: EvidenceReviewHook[] = [
  {
    id: 'evidence_hook_204',
    disputeId: 'disp_104',
    escrowId: 'escrow_consult_511',
    requestedFrom: 'provider',
    dueInHours: 18,
    status: 'ready_for_review',
    reviewerCue: 'Compare consult note timestamp against booked service window before release.',
    artifacts: [
      {
        label: 'Consult completion note',
        type: 'PDF',
        visibility: 'staff_only',
        redaction: 'Patient name and diagnosis hidden from payout reviewer.',
      },
      {
        label: 'Call duration receipt',
        type: 'system_log',
        visibility: 'buyer',
        redaction: 'Phone suffix masked.',
      },
    ],
  },
  {
    id: 'evidence_hook_219',
    disputeId: 'disp_117',
    escrowId: 'escrow_order_640',
    requestedFrom: 'buyer',
    dueInHours: 9,
    status: 'awaiting_evidence',
    reviewerCue: 'Hold release until missing item photo or carrier exception is attached.',
    artifacts: [
      {
        label: 'Delivery photo',
        type: 'image',
        visibility: 'staff_only',
        redaction: 'Door number and street view blurred.',
      },
    ],
  },
  {
    id: 'evidence_hook_233',
    disputeId: 'disp_128',
    escrowId: 'escrow_visit_1188',
    requestedFrom: 'system',
    dueInHours: 2,
    status: 'needs_redaction',
    reviewerCue: 'Safety location proof is available, but exact coordinates must remain hidden.',
    artifacts: [
      {
        label: 'Check-in location proof',
        type: 'safety_log',
        visibility: 'staff_only',
        redaction: 'Coordinates reduced to city area and confidence band.',
      },
    ],
  },
];

export const escrowDisputeQueueRows: EscrowDisputeQueueRow[] = [
  {
    id: 'disp_104',
    escrowId: 'escrow_consult_511',
    severity: 'high',
    status: 'evidence_ready',
    reason: 'Completion evidence does not match booked service window.',
    assignee: 'trust_ops_ade',
    openedHoursAgo: 12,
    recommendedActions: ['Verify evidence', 'Keep payout locked', 'Request buyer response'],
  },
  {
    id: 'disp_117',
    escrowId: 'escrow_order_640',
    severity: 'medium',
    status: 'buyer_evidence_due',
    reason: 'Buyer reports missing item after delivery confirmation.',
    assignee: 'trust_ops_mina',
    openedHoursAgo: 29,
    recommendedActions: ['Request photo proof', 'Pause auto-release', 'Check carrier note'],
  },
  {
    id: 'disp_128',
    escrowId: 'escrow_visit_1188',
    severity: 'critical',
    status: 'safety_review',
    reason: 'Home visit payout is blocked by a safety log anomaly.',
    assignee: 'trust_lead',
    openedHoursAgo: 7,
    recommendedActions: ['Review safety log', 'Keep staff-only visibility', 'Escalate to ops lead'],
  },
];

export const escrowReconciliationRows: EscrowReconciliationRow[] = [
  {
    id: 'recon_901',
    escrowId: 'escrow_home_visit_1024',
    ledgerAmount: 45500,
    gatewayAmount: 45500,
    platformFee: 500,
    variance: 0,
    status: 'matched',
    lastMatchedAt: '2026-05-28 08:30 UTC',
    note: 'Wallet hold and escrow ledger agree.',
  },
  {
    id: 'recon_902',
    escrowId: 'escrow_order_783',
    ledgerAmount: 173000,
    gatewayAmount: 172000,
    platformFee: 1000,
    variance: 1000,
    status: 'fee_variance',
    lastMatchedAt: '2026-05-28 08:18 UTC',
    note: 'Fee entry posted to ledger but not yet settled by gateway batch.',
  },
  {
    id: 'recon_903',
    escrowId: 'escrow_visit_1188',
    ledgerAmount: 85750,
    gatewayAmount: 0,
    platformFee: 750,
    variance: 85750,
    status: 'gateway_pending',
    lastMatchedAt: '2026-05-28 07:52 UTC',
    note: 'Gateway hold is pending while safety review keeps release locked.',
  },
];

export const visitSafetyLogRows: VisitSafetyLogRow[] = [
  {
    id: 'visit_1',
    sessionId: 'visit_safety_883',
    participantId: 'patient_19',
    providerId: 'nurse_88',
    status: 'checked_in',
    startedAt: '2026-05-28 07:40 UTC',
    durationMinutes: 64,
    emergencyContactMasked: '+234 *** *** 1432',
    locationSummary: {
      checkIn: 'Ikoyi, Lagos - exact address redacted',
      checkOut: 'Pending checkout',
      redactionReason: 'Patient home address and coordinates are hidden from this queue.',
    },
    flags: [],
    timeline: [
      {
        time: '07:40',
        label: 'Check-in',
        detail: 'Provider arrived inside approved area confidence band.',
      },
      {
        time: '08:32',
        label: 'Heartbeat',
        detail: 'Safety heartbeat received from provider device.',
      },
    ],
  },
  {
    id: 'visit_2',
    sessionId: 'visit_safety_884',
    participantId: 'patient_31',
    providerId: 'carer_25',
    status: 'no_checkout',
    startedAt: '2026-05-27 21:10 UTC',
    durationMinutes: 390,
    emergencyContactMasked: '+234 *** *** 9091',
    locationSummary: {
      checkIn: 'Surulere, Lagos - street and coordinates redacted',
      checkOut: 'No checkout captured',
      redactionReason: 'Only city area is shown until a safety reviewer opens the full record.',
    },
    flags: ['no_checkout_detected'],
    timeline: [
      {
        time: '21:10',
        label: 'Check-in',
        detail: 'Visit began within approved care radius.',
      },
      {
        time: '03:40',
        label: 'No checkout',
        detail: 'Expected checkout exceeded by 180 minutes.',
      },
    ],
  },
  {
    id: 'visit_3',
    sessionId: 'visit_safety_885',
    participantId: 'patient_55',
    providerId: 'physio_11',
    status: 'suspicious',
    startedAt: '2026-05-28 06:55 UTC',
    durationMinutes: 2,
    emergencyContactMasked: '+234 *** *** 6504',
    locationSummary: {
      checkIn: 'Lekki Phase 1, Lagos - coordinates redacted',
      checkOut: 'Lekki Phase 1, Lagos - coordinates redacted',
      redactionReason: 'Coordinates reduced to neighborhood label for admin queue display.',
    },
    flags: ['duration_too_short', 'location_confidence_low'],
    timeline: [
      {
        time: '06:55',
        label: 'Check-in',
        detail: 'Location confidence was below visit threshold.',
      },
      {
        time: '06:57',
        label: 'Checkout',
        detail: 'Visit ended after 2 minutes; payout requires review.',
      },
    ],
  },
];

export const protectedTransactionVisibilityRows: ProtectedTransactionVisibilityRow[] = [
  {
    id: 'visibility_1',
    transactionId: 'escrow_home_visit_1024',
    surface: 'Buyer and provider order timeline',
    buyerVisibility: 'Funding, visit check-in, and release timer visible',
    providerVisibility: 'Funding confirmation and payout timer visible',
    adminVisibility: 'Full escrow, fee, and safety status visible',
    state: 'standard',
    reason: 'No active dispute or safety lock.',
  },
  {
    id: 'visibility_2',
    transactionId: 'escrow_consult_511',
    surface: 'Dispute center',
    buyerVisibility: 'Dispute status and evidence request visible',
    providerVisibility: 'Payout locked and evidence request visible',
    adminVisibility: 'Evidence artifacts and ledger status visible',
    state: 'release_locked',
    reason: 'Payout is blocked until evidence review is complete.',
  },
  {
    id: 'visibility_3',
    transactionId: 'escrow_visit_1188',
    surface: 'Safety-sensitive visit detail',
    buyerVisibility: 'Generic review notice visible',
    providerVisibility: 'Generic review notice visible',
    adminVisibility: 'Redacted safety log and reconciliation status visible',
    state: 'staff_only',
    reason: 'Location proof is restricted to staff review.',
  },
];

export const defaultProtectedTransactionMonitorData: ProtectedTransactionMonitorData = {
  escrowRows: escrowMonitorRows,
  evidenceHooks: evidenceReviewHooks,
  disputeRows: escrowDisputeQueueRows,
  reconciliationRows: escrowReconciliationRows,
  visibilityRows: protectedTransactionVisibilityRows,
  safetyLogs: visitSafetyLogRows,
};

export const emptyProtectedTransactionMonitorData: ProtectedTransactionMonitorData = {
  escrowRows: [],
  evidenceHooks: [],
  disputeRows: [],
  reconciliationRows: [],
  visibilityRows: [],
  safetyLogs: [],
};

const TRUSTCORE_API_ENDPOINTS = {
  transactions: '/protected-transactions',
  disputes: '/protected-transactions/disputes',
  reconciliation: '/protected-transactions/reconciliation-reports',
  visitSafetySessions: '/visit-safety/sessions',
  visitSafetyLogs: '/visit-safety/logs',
} as const;

const AUTH_TOKEN_STORAGE_KEYS = [
  'lifenest.accessToken',
  'lifenest.admin.accessToken',
  'adminAccessToken',
  'accessToken',
  'token',
] as const;

const ESCROW_STATUSES: readonly EscrowMonitorStatus[] = [
  'quoted',
  'awaiting_payment',
  'funded_held',
  'accepted',
  'in_progress',
  'completion_submitted',
  'release_pending',
  'released',
  'disputed',
  'refunded',
  'cancelled',
  'manual_review',
  'expired',
  'auto_release_pending',
];

const RECONCILIATION_STATUSES: readonly ReconciliationStatus[] = [
  'matched',
  'fee_variance',
  'gateway_pending',
  'manual_review',
];

const ACTIVE_DISPUTE_STATUSES = new Set(['open', 'evidence_requested', 'under_review', 'escalated']);
const SENSITIVE_ENTITY_TYPES = new Set(['consultation', 'healthcare_booking', 'provider_service', 'lab_test_order']);

export function mapTrustCoreProtectedTransactionReads({
  transactions = [],
  disputes = [],
  reconciliation,
  visitSafetySessions = [],
  visitSafetyLogs = [],
}: {
  transactions?: ReadonlyArray<unknown>;
  disputes?: ReadonlyArray<unknown>;
  reconciliation?: unknown;
  visitSafetySessions?: ReadonlyArray<unknown>;
  visitSafetyLogs?: ReadonlyArray<unknown>;
}): ProtectedTransactionMonitorData {
  const transactionRecords = transactions.filter(isRecord);
  const disputeRecords = disputes.filter(isRecord);
  const visitSessionRecords = visitSafetySessions.filter(isRecord);
  const visitLogRecords = visitSafetyLogs.filter(isRecord);
  const transactionById = transactionRecordMap(transactionRecords);
  const activeDisputeByEscrow = activeDisputeMap(disputeRecords);
  const escrowRows = transactionRecords.map((transaction) =>
    mapEscrowMonitorRow(transaction, activeDisputeByEscrow.get(stringValue(transaction.id))),
  );
  const reconciliationRowsFromRead = mapReconciliationPayload(reconciliation, transactionById);

  return {
    escrowRows,
    evidenceHooks: disputeRecords
      .filter((dispute) => ACTIVE_DISPUTE_STATUSES.has(stringValue(dispute.status) || 'open'))
      .map((dispute) => mapEvidenceHook(dispute, transactionById)),
    disputeRows: disputeRecords.map((dispute) => mapDisputeRow(dispute, transactionById)),
    reconciliationRows:
      reconciliationRowsFromRead.length > 0
        ? reconciliationRowsFromRead
        : transactionRecords.map((transaction) => mapDerivedReconciliationRow(transaction)),
    visibilityRows: escrowRows.map((row) => mapVisibilityRow(row, activeDisputeByEscrow.get(row.id))),
    safetyLogs: mapVisitSafetyRows(visitSessionRecords, visitLogRecords),
  };
}

export async function fetchProtectedTransactionMonitorData(
  signal?: AbortSignal,
): Promise<ProtectedTransactionLiveReadResult> {
  const [transactionsRead, disputesRead, reconciliationRead, sessionsRead, logsRead] = await Promise.all([
    readTrustCoreEndpoint(TRUSTCORE_API_ENDPOINTS.transactions, signal),
    readTrustCoreEndpoint(TRUSTCORE_API_ENDPOINTS.disputes, signal),
    readTrustCoreEndpoint(TRUSTCORE_API_ENDPOINTS.reconciliation, signal),
    readTrustCoreEndpoint(TRUSTCORE_API_ENDPOINTS.visitSafetySessions, signal),
    readTrustCoreEndpoint(TRUSTCORE_API_ENDPOINTS.visitSafetyLogs, signal),
  ]);

  if (transactionsRead.ok === false) {
    throw new Error(`Protected transaction read failed: ${transactionsRead.message}`);
  }

  const transactionRecords = arrayFromPayload(transactionsRead.payload, [
    'transactions',
    'escrows',
    'records',
    'items',
    'data',
  ]);
  const disputeRecords = disputesRead.ok
    ? arrayFromPayload(disputesRead.payload, ['disputes', 'records', 'items', 'data'])
    : [];
  const visitSessionRecords = sessionsRead.ok
    ? arrayFromPayload(sessionsRead.payload, ['sessions', 'records', 'items', 'data'])
    : [];
  const visitLogRecords = logsRead.ok
    ? arrayFromPayload(logsRead.payload, ['logs', 'records', 'items', 'data'])
    : [];

  const transactionById = transactionRecordMap(transactionRecords);
  const activeDisputeByEscrow = activeDisputeMap(disputeRecords);

  const escrowRows = transactionRecords.map((transaction) =>
    mapEscrowMonitorRow(transaction, activeDisputeByEscrow.get(stringValue(transaction.id))),
  );
  const disputeRows = disputeRecords.map((dispute) => mapDisputeRow(dispute, transactionById));
  const evidenceHooks = disputeRecords
    .filter((dispute) => ACTIVE_DISPUTE_STATUSES.has(stringValue(dispute.status) || 'open'))
    .map((dispute) => mapEvidenceHook(dispute, transactionById));

  const reconciliationRowsFromRead = reconciliationRead.ok
    ? mapReconciliationPayload(reconciliationRead.payload, transactionById)
    : [];
  const reconciliationRows =
    reconciliationRowsFromRead.length > 0
      ? reconciliationRowsFromRead
      : transactionRecords.map((transaction) => mapDerivedReconciliationRow(transaction));
  const visibilityRows = escrowRows.map((row) => mapVisibilityRow(row, activeDisputeByEscrow.get(row.id)));
  const safetyLogs = mapVisitSafetyRows(visitSessionRecords, visitLogRecords);
  const loadedAt = new Date().toISOString();
  const reconciliationSource = reconciliationSourceFor(reconciliationRead, reconciliationRowsFromRead.length);

  return {
    loadedAt,
    sources: [
      liveSource('Protected transaction reads', transactionsRead, `${transactionRecords.length} escrow rows`),
      liveSource('Dispute visibility', disputesRead, `${disputeRecords.length} dispute rows`),
      reconciliationSource,
      liveSource('Visit safety sessions', sessionsRead, `${visitSessionRecords.length} redacted safety sessions`),
      liveSource('Visit safety logs', logsRead, `${visitLogRecords.length} safety events mapped without coordinates`),
    ],
    data: {
      escrowRows,
      evidenceHooks,
      disputeRows,
      reconciliationRows,
      visibilityRows,
      safetyLogs,
    },
  };
}

function readTrustCoreEndpoint(path: string, signal?: AbortSignal): Promise<TrustCoreEndpointResult> {
  return fetch(`${resolveTrustCoreApiBase()}${path}`, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...adminAuthHeaders(),
    },
    signal,
  })
    .then(async (response) => {
      const text = await response.text();
      const payload = text ? safeJson(text) : undefined;

      if (!response.ok) {
        return {
          ok: false as const,
          status: response.status,
          message: errorMessageFromPayload(payload) || `${response.status} ${response.statusText}`,
          unsupported: response.status === 404 || response.status === 405,
        };
      }

      return { ok: true as const, payload, status: response.status };
    })
    .catch((error: unknown) => {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return { ok: false as const, message: 'Request was cancelled.' };
      }

      return {
        ok: false as const,
        message: error instanceof Error ? error.message : 'Network request failed.',
      };
    });
}

function resolveTrustCoreApiBase() {
  return resolveAdminApiBaseUrl();
}

function adminAuthHeaders(): Record<string, string> {
  const token = readStoredAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function readStoredAuthToken() {
  if (typeof window === 'undefined') {
    return undefined;
  }

  for (const key of AUTH_TOKEN_STORAGE_KEYS) {
    try {
      const token = window.localStorage.getItem(key) || window.sessionStorage.getItem(key);
      if (token) {
        return token;
      }
    } catch {
      return undefined;
    }
  }

  return undefined;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function errorMessageFromPayload(payload: unknown) {
  if (!isRecord(payload)) {
    return undefined;
  }

  const message = payload.message;
  if (Array.isArray(message)) {
    return message.filter((item): item is string => typeof item === 'string').join(', ');
  }

  return stringValue(message) || stringValue(payload.error);
}

function reconciliationSourceFor(
  result: TrustCoreEndpointResult,
  rowCount: number,
): TrustCoreReadSource {
  if (rowCount > 0) {
    return {
      name: 'Reconciliation visibility',
      state: 'live',
      detail: `${rowCount} reconciliation rows`,
    };
  }

  if (result.ok === true) {
    return {
      name: 'Reconciliation visibility',
      state: 'derived',
      detail: 'Derived from live escrow rows; no protected reconciliation rows returned.',
    };
  }

  return {
    name: 'Reconciliation visibility',
    state: result.unsupported ? 'unsupported' : 'error',
    detail: result.unsupported
      ? 'Protected reconciliation read endpoint is not available in this backend.'
      : result.message,
  };
}

function liveSource(
  name: string,
  result: TrustCoreEndpointResult,
  liveDetail: string,
): TrustCoreReadSource {
  if (result.ok === true) {
    return { name, state: 'live', detail: liveDetail };
  }

  return {
    name,
    state: result.unsupported ? 'unsupported' : 'error',
    detail: result.unsupported ? 'Endpoint is not available in this backend.' : result.message,
  };
}

function arrayFromPayload(payload: unknown, keys: string[]): TrustCoreApiRecord[] {
  if (Array.isArray(payload)) {
    return payload.filter(isRecord);
  }

  if (!isRecord(payload)) {
    return [];
  }

  for (const key of keys) {
    const value = payload[key];
    if (Array.isArray(value)) {
      return value.filter(isRecord);
    }
  }

  return [];
}

function transactionRecordMap(records: TrustCoreApiRecord[]) {
  return new Map(
    records
      .map((transaction) => [stringValue(transaction.id), transaction] as const)
      .filter(([id]) => Boolean(id)),
  );
}

function activeDisputeMap(disputes: TrustCoreApiRecord[]) {
  const activeDisputeByEscrow = new Map<string, TrustCoreApiRecord>();
  disputes.forEach((dispute) => {
    const escrowId = stringValue(dispute.escrowId);
    const status = stringValue(dispute.status);
    if (escrowId && (!status || ACTIVE_DISPUTE_STATUSES.has(status))) {
      activeDisputeByEscrow.set(escrowId, dispute);
    }
  });
  return activeDisputeByEscrow;
}

function mapEscrowMonitorRow(
  transaction: TrustCoreApiRecord,
  activeDispute?: TrustCoreApiRecord,
): EscrowMonitorRow {
  const id = stringValue(transaction.id) || stringValue(transaction.protectedReference) || 'unknown_escrow';
  const entityType = stringValue(transaction.entityType) || 'protected_transaction';
  const status = escrowStatusFromValue(transaction.status);
  const amount = numberValue(transaction.principalAmount ?? transaction.amount);
  const fee = numberValue(transaction.escrowFeeAmount ?? transaction.fee);
  const visibility = visibilityForTransaction(transaction, activeDispute);

  return {
    id,
    buyerId: stringValue(transaction.buyerId) || 'unknown_buyer',
    providerId: stringValue(transaction.recipientId ?? transaction.providerId) || 'unknown_provider',
    entityType,
    amount,
    fee,
    status,
    visibility,
    ageHours: hoursAgo(stringValue(transaction.createdAt)),
    riskScore: riskScoreForTransaction(transaction, activeDispute),
    buyerVisibleStage: stageForActor(status, visibility, 'buyer', Boolean(activeDispute)),
    providerVisibleStage: stageForActor(status, visibility, 'provider', Boolean(activeDispute)),
    payoutHoldReason: holdReasonForTransaction(transaction, activeDispute),
    autoReleaseAt: formatDateTime(stringValue(transaction.autoReleaseAt)),
  };
}

function mapDisputeRow(
  dispute: TrustCoreApiRecord,
  transactionById: Map<string, TrustCoreApiRecord>,
): EscrowDisputeQueueRow {
  const escrowId = stringValue(dispute.escrowId) || 'unknown_escrow';
  const transaction = transactionById.get(escrowId);
  const severity = severityFromValue(dispute.severity);
  const status = stringValue(dispute.status) || 'open';

  return {
    id: stringValue(dispute.id) || `dispute_${escrowId}`,
    escrowId,
    severity,
    status,
    reason: safeOperationalText(
      stringValue(dispute.reason),
      'Dispute details are restricted to the redacted TrustCore case record.',
      isSensitiveTransaction(transaction),
    ),
    assignee: metadataString(dispute.metadata, 'assignee') || 'unassigned',
    openedHoursAgo: hoursAgo(stringValue(dispute.createdAt)),
    recommendedActions: recommendedDisputeActions(status, severity, isSensitiveTransaction(transaction)),
  };
}

function mapEvidenceHook(
  dispute: TrustCoreApiRecord,
  transactionById: Map<string, TrustCoreApiRecord>,
): EvidenceReviewHook {
  const escrowId = stringValue(dispute.escrowId) || 'unknown_escrow';
  const transaction = transactionById.get(escrowId);
  const disputeId = stringValue(dispute.id) || `dispute_${escrowId}`;
  const status = stringValue(dispute.status) || 'open';
  const openedHoursAgo = hoursAgo(stringValue(dispute.createdAt));
  const dueInHours = Math.max(0, 24 - openedHoursAgo);

  return {
    id: `evidence_${disputeId}`,
    disputeId,
    escrowId,
    requestedFrom: evidenceRequester(dispute, transaction),
    dueInHours,
    status: evidenceStatusForDispute(status),
    reviewerCue: evidenceReviewerCue(status, isSensitiveTransaction(transaction)),
    artifacts: [
      {
        label: 'Dispute evidence packet',
        type: 'private_upload',
        visibility: 'staff_only',
        redaction:
          'Health details, exact addresses, coordinates, and direct contact data stay hidden from this queue.',
      },
    ],
  };
}

function mapReconciliationPayload(
  payload: unknown,
  transactionById: Map<string, TrustCoreApiRecord>,
): EscrowReconciliationRow[] {
  return arrayFromPayload(payload, ['reconciliationRows', 'records', 'items', 'data']).map((row) => {
    const escrowId = stringValue(row.escrowId) || stringValue(row.id) || 'unknown_escrow';
    const transaction = transactionById.get(escrowId) || row;
    const ledgerAmount = numberValue(
      row.ledgerAmount ?? row.totalPaymentAmount ?? numberValue(row.principalAmount) + numberValue(row.escrowFeeAmount),
    );
    const gatewayAmount = numberValue(
      row.gatewayAmount ?? row.providerAmount ?? (stringValue(transaction.paymentReference) ? ledgerAmount : 0),
    );
    const variance = numberValue(row.variance, Math.abs(ledgerAmount - gatewayAmount));

    return {
      id: stringValue(row.reconciliationId ?? row.id) || `recon_${escrowId}`,
      escrowId,
      ledgerAmount,
      gatewayAmount,
      platformFee: numberValue(row.platformFee ?? row.escrowFeeAmount),
      variance,
      status: reconciliationStatusFromValue(row.reconciliationStatus ?? row.status) ||
        derivedReconciliationStatus(transaction, ledgerAmount, gatewayAmount),
      lastMatchedAt: formatDateTime(stringValue(row.lastMatchedAt ?? row.generatedAt ?? row.updatedAt)) || 'Not matched',
      note: safeOperationalText(
        stringValue(row.note),
        reconciliationNoteFor(transaction, variance),
        isSensitiveTransaction(transaction),
      ),
    };
  });
}

function mapDerivedReconciliationRow(transaction: TrustCoreApiRecord): EscrowReconciliationRow {
  const escrowId = stringValue(transaction.id) || stringValue(transaction.protectedReference) || 'unknown_escrow';
  const ledgerAmount = numberValue(transaction.totalPaymentAmount) ||
    numberValue(transaction.principalAmount) + numberValue(transaction.escrowFeeAmount);
  const gatewayAmount = stringValue(transaction.paymentReference) ? ledgerAmount : 0;
  const variance = Math.abs(ledgerAmount - gatewayAmount);

  return {
    id: `recon_${escrowId}`,
    escrowId,
    ledgerAmount,
    gatewayAmount,
    platformFee: numberValue(transaction.escrowFeeAmount),
    variance,
    status: derivedReconciliationStatus(transaction, ledgerAmount, gatewayAmount),
    lastMatchedAt: formatDateTime(stringValue(transaction.updatedAt)) || 'Not matched',
    note: reconciliationNoteFor(transaction, variance),
  };
}

function mapVisibilityRow(
  row: EscrowMonitorRow,
  activeDispute?: TrustCoreApiRecord,
): ProtectedTransactionVisibilityRow {
  const sensitive = isSensitiveEntityType(row.entityType);

  return {
    id: `visibility_${row.id}`,
    transactionId: row.id,
    surface: sensitive ? 'Healthcare protected transaction timeline' : 'Protected checkout timeline',
    buyerVisibility: activeDispute
      ? 'Dispute status and next evidence step visible; payout details are locked.'
      : stageForActor(row.status, row.visibility, 'buyer', false),
    providerVisibility: activeDispute
      ? 'Payout locked state and evidence step visible; sensitive buyer details remain hidden.'
      : stageForActor(row.status, row.visibility, 'provider', false),
    adminVisibility: sensitive
      ? 'Escrow state, dispute state, and redacted safety indicators visible.'
      : 'Escrow state, dispute state, and reconciliation indicators visible.',
    state: row.visibility,
    reason: activeDispute
      ? 'Active dispute keeps release visibility locked.'
      : row.visibility === 'staff_only'
        ? 'Safety-sensitive transaction is restricted to staff review.'
        : 'No active dispute lock.',
  };
}

function mapVisitSafetyRows(
  sessions: TrustCoreApiRecord[],
  logs: TrustCoreApiRecord[],
): VisitSafetyLogRow[] {
  const logsBySession = new Map<string, TrustCoreApiRecord[]>();
  logs.forEach((log) => {
    const sessionId = stringValue(log.sessionId);
    if (!sessionId) {
      return;
    }
    logsBySession.set(sessionId, [...(logsBySession.get(sessionId) || []), log]);
  });

  return sessions.map((session) => {
    const id = stringValue(session.id) || 'visit_safety_unknown';
    const sessionLogs = logsBySession.get(id) || [];

    return {
      id,
      sessionId: id,
      participantId: stringValue(session.participantId) || 'participant_hidden',
      providerId: stringValue(session.providerId) || 'provider_hidden',
      status: stringValue(session.status) || 'scheduled',
      startedAt:
        formatDateTime(stringValue(session.checkedInAt ?? session.expectedStartedAt ?? session.createdAt)) ||
        'Not started',
      durationMinutes: durationMinutesForSession(session),
      emergencyContactMasked: 'Hidden by safety policy',
      locationSummary: {
        checkIn: stringValue(session.checkedInAt)
          ? 'Checked in inside redacted care area'
          : 'Check-in pending',
        checkOut: stringValue(session.checkedOutAt)
          ? 'Checked out inside redacted care area'
          : 'Checkout pending or unavailable',
        redactionReason:
          'Exact address, GPS coordinates, and emergency contact data are not rendered in this queue.',
      },
      flags: safetyFlagsForSession(session),
      timeline: safetyTimelineForSession(session, sessionLogs),
    };
  });
}

function escrowStatusFromValue(value: unknown): EscrowMonitorStatus {
  const status = stringValue(value);
  return ESCROW_STATUSES.includes(status as EscrowMonitorStatus)
    ? (status as EscrowMonitorStatus)
    : 'manual_review';
}

function reconciliationStatusFromValue(value: unknown): ReconciliationStatus | undefined {
  const status = stringValue(value);
  return RECONCILIATION_STATUSES.includes(status as ReconciliationStatus)
    ? (status as ReconciliationStatus)
    : undefined;
}

function severityFromValue(value: unknown): EscrowDisputeQueueRow['severity'] {
  const severity = stringValue(value);
  return severity === 'low' || severity === 'medium' || severity === 'high' || severity === 'critical'
    ? severity
    : 'medium';
}

function visibilityForTransaction(
  transaction: TrustCoreApiRecord,
  activeDispute?: TrustCoreApiRecord,
): VisibilityState {
  const status = escrowStatusFromValue(transaction.status);
  if (activeDispute || status === 'disputed') {
    return 'release_locked';
  }

  if (isSensitiveTransaction(transaction) && (status === 'manual_review' || status === 'release_pending')) {
    return 'staff_only';
  }

  if (status === 'release_pending' || status === 'auto_release_pending') {
    return 'limited';
  }

  return 'standard';
}

function riskScoreForTransaction(
  transaction: TrustCoreApiRecord,
  activeDispute?: TrustCoreApiRecord,
) {
  const metadataScore = metadataNumber(transaction.metadata, 'riskScore');
  if (metadataScore !== undefined) {
    return Math.max(0, Math.min(100, Math.round(metadataScore)));
  }

  const status = escrowStatusFromValue(transaction.status);
  let score = 18;
  if (status === 'awaiting_payment' || status === 'expired') {
    score += 8;
  }
  if (status === 'release_pending' || status === 'auto_release_pending') {
    score += 18;
  }
  if (status === 'manual_review' || status === 'disputed') {
    score += 38;
  }
  if (activeDispute) {
    score += severityWeight(severityFromValue(activeDispute.severity));
  }
  if (isSensitiveTransaction(transaction)) {
    score += 8;
  }

  return Math.max(0, Math.min(100, score));
}

function stageForActor(
  status: EscrowMonitorStatus,
  visibility: VisibilityState,
  actor: 'buyer' | 'provider',
  hasDispute: boolean,
) {
  if (hasDispute || status === 'disputed') {
    return actor === 'buyer'
      ? 'Dispute open - evidence and release status visible'
      : 'Dispute open - payout locked';
  }

  if (visibility === 'staff_only') {
    return 'Generic safety review notice visible';
  }

  switch (status) {
    case 'awaiting_payment':
      return actor === 'buyer' ? 'Payment pending' : 'Awaiting protected payment';
    case 'funded_held':
    case 'accepted':
    case 'in_progress':
    case 'completion_submitted':
      return actor === 'buyer' ? 'Funds held until completion review' : 'Payout pending completion review';
    case 'release_pending':
    case 'auto_release_pending':
      return actor === 'buyer' ? 'Release pending' : 'Payout release pending';
    case 'released':
      return actor === 'buyer' ? 'Protected transaction released' : 'Payout released';
    case 'refunded':
      return 'Refund completed';
    case 'cancelled':
      return 'Protected transaction cancelled';
    case 'expired':
      return 'Payment window expired';
    default:
      return 'Manual TrustCore review in progress';
  }
}

function holdReasonForTransaction(
  transaction: TrustCoreApiRecord,
  activeDispute?: TrustCoreApiRecord,
) {
  if (activeDispute) {
    return safeOperationalText(
      stringValue(activeDispute.reason),
      'Active dispute keeps payout release locked.',
      isSensitiveTransaction(transaction),
    );
  }

  const status = escrowStatusFromValue(transaction.status);
  if (status === 'manual_review') {
    return 'Manual TrustCore review is required before release.';
  }
  if (status === 'release_pending' || status === 'auto_release_pending') {
    return 'Release is pending reconciliation and release-gate checks.';
  }
  if (status === 'awaiting_payment') {
    return 'Escrow has not been funded yet.';
  }

  return undefined;
}

function recommendedDisputeActions(
  status: string,
  severity: EscrowDisputeQueueRow['severity'],
  sensitive: boolean,
) {
  if (status === 'evidence_requested' || status === 'open') {
    return ['Request evidence', 'Pause auto-release', sensitive ? 'Keep redacted view' : 'Review timeline'];
  }
  if (status === 'under_review') {
    return ['Verify evidence', 'Keep payout locked', 'Prepare resolution'];
  }
  if (severity === 'critical' || status === 'escalated') {
    return ['Escalate to ops lead', 'Keep staff-only visibility', 'Attach redacted safety context'];
  }

  return ['Assign reviewer', 'Keep payout locked', 'Resolve queue item'];
}

function evidenceRequester(dispute: TrustCoreApiRecord, transaction?: TrustCoreApiRecord) {
  const openedBy = stringValue(dispute.openedById);
  if (transaction && openedBy === stringValue(transaction.buyerId)) {
    return 'buyer';
  }
  if (transaction && openedBy === stringValue(transaction.recipientId)) {
    return 'provider';
  }
  return 'system';
}

function evidenceStatusForDispute(status: string): EvidenceHookStatus {
  if (status === 'under_review') {
    return 'ready_for_review';
  }
  if (status === 'escalated') {
    return 'needs_redaction';
  }
  if (status.startsWith('resolved') || status === 'rejected' || status === 'cancelled') {
    return 'verified';
  }
  return 'awaiting_evidence';
}

function evidenceReviewerCue(status: string, sensitive: boolean) {
  if (sensitive) {
    return 'Review only redacted healthcare or safety evidence before changing payout visibility.';
  }
  if (status === 'under_review') {
    return 'Compare evidence against escrow milestones before releasing funds.';
  }
  return 'Wait for evidence or request a safer artifact before release.';
}

function derivedReconciliationStatus(
  transaction: TrustCoreApiRecord,
  ledgerAmount: number,
  gatewayAmount: number,
): ReconciliationStatus {
  const status = escrowStatusFromValue(transaction.status);
  if (status === 'release_pending' || status === 'manual_review' || status === 'disputed') {
    return 'manual_review';
  }
  if (ledgerAmount !== gatewayAmount && gatewayAmount > 0) {
    return 'fee_variance';
  }
  if (ledgerAmount > 0 && gatewayAmount === 0 && status !== 'awaiting_payment' && status !== 'expired') {
    return 'gateway_pending';
  }
  return 'matched';
}

function reconciliationNoteFor(transaction: TrustCoreApiRecord, variance: number) {
  const status = escrowStatusFromValue(transaction.status);
  if (status === 'disputed') {
    return 'Escrow is locked by an active dispute.';
  }
  if (variance > 0) {
    return 'Gateway settlement has not fully matched the escrow ledger row.';
  }
  if (!stringValue(transaction.paymentReference) && status === 'awaiting_payment') {
    return 'Awaiting protected payment funding.';
  }
  return 'Escrow ledger and payment reference are visible for review.';
}

function durationMinutesForSession(session: TrustCoreApiRecord) {
  const durationSeconds = numberValue(session.durationSeconds, NaN);
  if (Number.isFinite(durationSeconds)) {
    return Math.round(durationSeconds / 60);
  }

  const checkedInAt = stringValue(session.checkedInAt);
  if (checkedInAt && !stringValue(session.checkedOutAt)) {
    return Math.max(0, Math.round((Date.now() - Date.parse(checkedInAt)) / 60_000));
  }

  return undefined;
}

function safetyFlagsForSession(session: TrustCoreApiRecord) {
  const reasons = Array.isArray(session.suspiciousReasons)
    ? session.suspiciousReasons.filter((reason): reason is string => typeof reason === 'string')
    : [];
  if (reasons.length > 0) {
    return reasons;
  }
  return session.suspicious === true ? ['suspicious'] : [];
}

function safetyTimelineForSession(
  session: TrustCoreApiRecord,
  logs: TrustCoreApiRecord[],
): SafetyTimelineEvent[] {
  if (!logs.length) {
    return [
      {
        time: shortTime(stringValue(session.updatedAt ?? session.createdAt)),
        label: labelForSafetyStatus(stringValue(session.status)),
        detail: 'Safety session status is visible without exact location data.',
      },
    ];
  }

  return logs.map((log) => {
    const eventType = stringValue(log.eventType) || 'admin_note';
    return {
      time: shortTime(stringValue(log.createdAt)),
      label: labelForSafetyEvent(eventType),
      detail: detailForSafetyEvent(eventType),
    };
  });
}

function labelForSafetyStatus(status: string) {
  if (status === 'checked_in') {
    return 'Checked in';
  }
  if (status === 'checked_out') {
    return 'Checked out';
  }
  if (status === 'no_checkout') {
    return 'No checkout';
  }
  if (status === 'suspicious') {
    return 'Safety review';
  }
  if (status === 'escalated') {
    return 'Escalated';
  }
  return 'Scheduled';
}

function labelForSafetyEvent(eventType: string) {
  switch (eventType) {
    case 'arrival_check_in':
      return 'Check-in';
    case 'gps_ping':
      return 'Heartbeat';
    case 'departure_check_out':
      return 'Checkout';
    case 'suspicious_duration':
      return 'Duration review';
    case 'no_checkout_detected':
      return 'No checkout';
    case 'admin_note':
      return 'Admin note';
    default:
      return 'Scheduled';
  }
}

function detailForSafetyEvent(eventType: string) {
  switch (eventType) {
    case 'arrival_check_in':
      return 'Arrival was recorded; exact address and coordinates are hidden.';
    case 'gps_ping':
      return 'Safety heartbeat received; precise GPS is not rendered in this queue.';
    case 'departure_check_out':
      return 'Checkout was recorded with location details redacted.';
    case 'suspicious_duration':
      return 'Visit duration requires safety review.';
    case 'no_checkout_detected':
      return 'Expected checkout was missed and needs review.';
    case 'admin_note':
      return 'Admin note exists in the restricted safety record.';
    default:
      return 'Safety event recorded with protected location boundaries.';
  }
}

function isSensitiveTransaction(transaction?: TrustCoreApiRecord) {
  return isSensitiveEntityType(stringValue(transaction?.entityType));
}

function isSensitiveEntityType(entityType?: string) {
  return Boolean(entityType && SENSITIVE_ENTITY_TYPES.has(entityType));
}

function safeOperationalText(value: string | undefined, fallback: string, sensitive: boolean) {
  if (!value) {
    return fallback;
  }

  const normalized = value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email hidden]')
    .replace(/\+?\d[\d\s().-]{7,}\d/g, '[phone hidden]')
    .replace(/-?\d{1,3}\.\d{3,}/g, '[coordinate hidden]')
    .trim();

  if (!normalized) {
    return fallback;
  }

  const sensitivePattern =
    /\b(address|coordinate|gps|latitude|longitude|diagnosis|symptom|prescription|medication|patient|lab result|hiv|cancer|pregnan|blood pressure)\b/i;
  if (sensitive && sensitivePattern.test(normalized)) {
    return fallback;
  }

  return normalized.length > 180 ? `${normalized.slice(0, 177)}...` : normalized;
}

function severityWeight(severity: EscrowDisputeQueueRow['severity']) {
  switch (severity) {
    case 'critical':
      return 34;
    case 'high':
      return 24;
    case 'medium':
      return 14;
    default:
      return 6;
  }
}

function hasMonitorRows(data: ProtectedTransactionMonitorData) {
  return Object.values(data).some((rows) => rows.length > 0);
}

function readStateFromExternalData(
  data: ProtectedTransactionMonitorData,
  state: ProtectedTransactionMonitorStateProps,
): ProtectedTransactionMonitorReadState {
  return {
    state: state.loadState ?? (hasMonitorRows(data) ? 'ready' : 'empty'),
    data,
    loadedAt: state.loadedAt ?? '',
    sources: state.sources ?? [],
    message: state.loadMessage,
    usingFallback: state.usingFallback,
  };
}

function stringValue(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function numberValue(value: unknown, fallback = 0) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Math.round(Number(value) * 100) / 100;
  }
  return fallback;
}

function metadataString(metadata: unknown, key: string) {
  return isRecord(metadata) ? stringValue(metadata[key]) : undefined;
}

function metadataNumber(metadata: unknown, key: string) {
  if (!isRecord(metadata)) {
    return undefined;
  }

  const value = numberValue(metadata[key], NaN);
  return Number.isFinite(value) ? value : undefined;
}

function hoursAgo(value?: string) {
  const time = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) {
    return 0;
  }
  return Math.max(0, Math.round((Date.now() - time) / 3_600_000));
}

function formatDateTime(value?: string) {
  const time = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) {
    return undefined;
  }
  return new Intl.DateTimeFormat('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'UTC',
  }).format(new Date(time));
}

function shortTime(value?: string) {
  const time = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) {
    return '--:--';
  }
  return new Intl.DateTimeFormat('en-NG', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
  }).format(new Date(time));
}

function isRecord(value: unknown): value is TrustCoreApiRecord {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function money(value: number) {
  return `NGN ${value.toLocaleString('en-NG')}`;
}

function toneFor(status: string) {
  if (
    status === 'released' ||
    status === 'checked_out' ||
    status === 'matched' ||
    status === 'verified' ||
    status === 'standard'
  ) {
    return { background: '#E8F6EE', color: '#166534', border: '#B9DBC6' };
  }
  if (
    status === 'disputed' ||
    status === 'no_checkout' ||
    status === 'critical' ||
    status === 'release_locked' ||
    status === 'manual_review' ||
    status === 'staff_only'
  ) {
    return { background: '#FCE8E8', color: '#991B1B', border: '#EDB8B8' };
  }
  if (
    status === 'release_pending' ||
    status === 'suspicious' ||
    status === 'fee_variance' ||
    status === 'needs_redaction' ||
    status === 'limited'
  ) {
    return { background: '#FFF5D6', color: '#7A5A00', border: '#E9D28A' };
  }
  return { background: '#EAF0F8', color: '#1E4B7A', border: '#B8CAE0' };
}

export function TrustStatusPill({ label }: { label: string }) {
  const tone = toneFor(label);

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        width: 'fit-content',
        maxWidth: '100%',
        minHeight: 28,
        padding: '4px 9px',
        borderRadius: 6,
        border: `1px solid ${tone.border}`,
        background: tone.background,
        color: tone.color,
        fontSize: 12,
        fontWeight: 700,
        lineHeight: 1.25,
      }}
    >
      {label}
    </span>
  );
}

export function ProtectedTransactionMonitor({
  data,
  loadState,
  loadMessage,
  loadedAt,
  sources,
  usingFallback,
  onRetry,
  onAction,
}: {
  data?: ProtectedTransactionMonitorData;
  onAction?: (action: ProtectedTransactionAdminAction) => void;
} & ProtectedTransactionMonitorStateProps) {
  const [lastAction, setLastAction] = useState<ProtectedTransactionAdminAction | undefined>();
  const [readState, setReadState] = useState<ProtectedTransactionMonitorReadState>(
    data
      ? readStateFromExternalData(data, { loadState, loadMessage, loadedAt, sources, usingFallback })
      : {
          state: 'loading',
          data: emptyProtectedTransactionMonitorData,
          loadedAt: '',
          sources: [],
        },
  );

  const loadLiveData = useCallback(
    async (signal?: AbortSignal) => {
      if (data) {
        return;
      }

      setReadState((current) => ({
        ...current,
        state: 'loading',
        data: emptyProtectedTransactionMonitorData,
        message: 'Loading live TrustCore reads...',
        usingFallback: false,
      }));

      try {
        const result = await fetchProtectedTransactionMonitorData(signal);
        if (signal?.aborted) {
          return;
        }

        setReadState({
          ...result,
          state: hasMonitorRows(result.data) ? 'ready' : 'empty',
        });
      } catch (error) {
        if (signal?.aborted) {
          return;
        }
        const message = error instanceof Error ? error.message : 'Live TrustCore read failed.';
        const isPermissionFailure = /\b(401|403|unauthorized|forbidden)\b/i.test(message);

        setReadState({
          state: 'error',
          data: emptyProtectedTransactionMonitorData,
          loadedAt: new Date().toISOString(),
          usingFallback: false,
          message,
          sources: [
            {
              name: 'Protected transaction reads',
              state: 'error',
              detail: isPermissionFailure
                ? 'Live reads blocked by admin authentication or permissions.'
                : 'Live reads failed; no synthetic protected transaction rows are shown.',
            },
          ],
        });
      }
    },
    [data],
  );

  useEffect(() => {
    if (data) {
      setReadState(
        readStateFromExternalData(data, { loadState, loadMessage, loadedAt, sources, usingFallback }),
      );
      return;
    }

    const controller = new AbortController();
    void loadLiveData(controller.signal);

    return () => controller.abort();
  }, [data, loadLiveData, loadMessage, loadState, loadedAt, sources, usingFallback]);

  const handleAction = (action: ProtectedTransactionAdminAction) => {
    setLastAction(action);
    onAction?.(action);
  };

  const monitorData = data ?? readState.data;
  const held = monitorData.escrowRows
    .filter((row) => row.status !== 'released')
    .reduce((total, row) => total + row.amount + row.fee, 0);
  const activeDisputes = monitorData.disputeRows.length;
  const evidenceDue = monitorData.evidenceHooks.filter((hook) => hook.status !== 'verified').length;
  const reconciliationExceptions = monitorData.reconciliationRows.filter((row) => row.status !== 'matched').length;
  const restrictedVisibility = monitorData.visibilityRows.filter((row) => row.state !== 'standard').length;
  const canAct = Boolean(onAction);

  return (
    <main
      style={{
        minHeight: '100vh',
        padding: 32,
        background: '#F6F7F4',
        color: '#1E2721',
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 20,
          flexWrap: 'wrap',
          marginBottom: 24,
        }}
      >
        <div style={{ minWidth: 0 }}>
          <p
            style={{
              margin: '0 0 8px',
              color: '#657067',
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: 0,
              textTransform: 'uppercase',
            }}
          >
            TrustCore
          </p>
          <h1 style={{ margin: 0, color: '#17211B', fontSize: 34, lineHeight: 1.1 }}>
            Protected Transactions
          </h1>
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(136px, 1fr))',
            gap: 10,
            width: 'min(100%, 760px)',
          }}
        >
          <Metric label="Held" value={money(held)} />
          <Metric label="Disputes" value={activeDisputes.toString()} />
          <Metric label="Evidence due" value={evidenceDue.toString()} />
          <Metric label="Recon exceptions" value={reconciliationExceptions.toString()} />
          <Metric label="Restricted views" value={restrictedVisibility.toString()} />
        </div>
        {lastAction ? (
          <div style={{ color: '#425047', fontSize: 13, fontWeight: 700 }}>
            Last action: {lastAction.action} on {lastAction.targetId}
          </div>
        ) : null}
      </header>

      <LoadStateBanner
        readState={readState}
        onRetry={onRetry ?? (data ? undefined : () => {
          void loadLiveData();
        })}
      />

      <section
        style={{
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))',
          alignItems: 'start',
        }}
      >
        <Panel title="Escrow Monitoring">
          <div style={{ display: 'grid', gap: 10 }}>
            {monitorData.escrowRows.length === 0 ? (
              <EmptyState
                title="No escrow rows"
                detail={emptyDetailFor(readState.state, 'protected transactions')}
              />
            ) : monitorData.escrowRows.map((row) => (
              <article key={row.id} style={itemCardStyle}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ minWidth: 0 }}>
                    <strong style={{ display: 'block', color: '#17211B', fontSize: 15 }}>{row.id}</strong>
                    <div style={{ marginTop: 5, color: '#5E675F', fontSize: 13, lineHeight: 1.45 }}>
                      {row.entityType} - {row.buyerId} - {row.providerId}
                    </div>
                  </div>
                  <StatusStack>
                    <TrustStatusPill label={row.status} />
                    <TrustStatusPill label={row.visibility} />
                  </StatusStack>
                </div>
                <div style={detailGridStyle}>
                  <InfoBlock label="Escrow value" value={`${money(row.amount)} + ${money(row.fee)} fee`} />
                  <InfoBlock label="Age" value={`${row.ageHours}h`} />
                  <InfoBlock label="Risk score" value={`${row.riskScore}/100`} />
                  <InfoBlock label="Auto-release" value={row.autoReleaseAt ?? 'Manual release gate'} />
                </div>
                <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
                  <InlineNote label="Buyer view" value={row.buyerVisibleStage} />
                  <InlineNote label="Provider view" value={row.providerVisibleStage} />
                  {row.payoutHoldReason ? <InlineNote label="Hold reason" value={row.payoutHoldReason} /> : null}
                </div>
                {canAct ? (
                  <ActionRow
                    targetId={row.id}
                    targetType="escrow"
                    actions={['Review escrow', 'Hold release', 'Open ledger']}
                    onAction={handleAction}
                  />
                ) : null}
              </article>
            ))}
          </div>
        </Panel>

        <Panel title="Evidence Review Hooks">
          <div style={{ display: 'grid', gap: 10 }}>
            {monitorData.evidenceHooks.length === 0 ? (
              <EmptyState
                title="No evidence hooks"
                detail={emptyDetailFor(readState.state, 'evidence requests')}
              />
            ) : monitorData.evidenceHooks.map((hook) => (
              <article key={hook.id} style={itemCardStyle}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <strong style={{ display: 'block', color: '#17211B' }}>{hook.id}</strong>
                    <div style={{ marginTop: 5, color: '#5E675F', fontSize: 13 }}>
                      {hook.disputeId} - {hook.escrowId} - requested from {hook.requestedFrom}
                    </div>
                  </div>
                  <TrustStatusPill label={hook.status} />
                </div>
                <p style={bodyTextStyle}>{hook.reviewerCue}</p>
                <div style={{ display: 'grid', gap: 8 }}>
                  {hook.artifacts.map((artifact) => (
                    <div key={`${hook.id}-${artifact.label}`} style={subtleBlockStyle}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                        <strong style={{ color: '#253028', fontSize: 13 }}>{artifact.label}</strong>
                        <span style={{ color: '#68736B', fontSize: 12 }}>{artifact.type}</span>
                      </div>
                      <div style={{ marginTop: 6, color: '#5D665F', fontSize: 13, lineHeight: 1.45 }}>
                        Visibility: {artifact.visibility}. Redaction: {artifact.redaction}
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop: 10, color: '#68736B', fontSize: 13 }}>
                  Evidence due in {hook.dueInHours}h
                </div>
                {canAct ? (
                  <ActionRow
                    targetId={hook.id}
                    targetType="evidence"
                    actions={['Request evidence', 'Mark reviewed', 'Escalate']}
                    onAction={handleAction}
                  />
                ) : null}
              </article>
            ))}
          </div>
        </Panel>
      </section>

      <section
        style={{
          marginTop: 16,
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))',
          alignItems: 'start',
        }}
      >
        <Panel title="Dispute Queue Actions">
          <div style={{ display: 'grid', gap: 10 }}>
            {monitorData.disputeRows.length === 0 ? (
              <EmptyState
                title="No disputes"
                detail={emptyDetailFor(readState.state, 'active disputes')}
              />
            ) : monitorData.disputeRows.map((row) => (
              <article key={row.id} style={itemCardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ color: '#17211B' }}>{row.id}</strong>
                    <div style={{ marginTop: 5, color: '#68736B', fontSize: 13 }}>
                      {row.escrowId} - {row.status} - {row.openedHoursAgo}h open
                    </div>
                  </div>
                  <TrustStatusPill label={row.severity} />
                </div>
                <p style={bodyTextStyle}>{row.reason}</p>
                <InlineNote label="Assignee" value={row.assignee} />
                <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {row.recommendedActions.map((action) => (
                    <span key={`${row.id}-${action}`} style={chipStyle}>
                      {action}
                    </span>
                  ))}
                </div>
                {canAct ? (
                  <ActionRow
                    targetId={row.id}
                    targetType="dispute"
                    actions={['Assign', 'Pause release', 'Resolve queue item']}
                    onAction={handleAction}
                  />
                ) : null}
              </article>
            ))}
          </div>
        </Panel>

        <Panel title="Escrow Reconciliation">
          <div style={{ display: 'grid', gap: 10 }}>
            {monitorData.reconciliationRows.length === 0 ? (
              <EmptyState
                title="No reconciliation rows"
                detail={emptyDetailFor(readState.state, 'reconciliation checks')}
              />
            ) : monitorData.reconciliationRows.map((row) => (
              <article key={row.id} style={itemCardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ color: '#17211B' }}>{row.escrowId}</strong>
                    <div style={{ marginTop: 5, color: '#68736B', fontSize: 13 }}>{row.lastMatchedAt}</div>
                  </div>
                  <TrustStatusPill label={row.status} />
                </div>
                <div style={detailGridStyle}>
                  <InfoBlock label="Ledger" value={money(row.ledgerAmount)} />
                  <InfoBlock label="Gateway" value={money(row.gatewayAmount)} />
                  <InfoBlock label="Fee" value={money(row.platformFee)} />
                  <InfoBlock label="Variance" value={money(row.variance)} />
                </div>
                <p style={bodyTextStyle}>{row.note}</p>
                {canAct ? (
                  <ActionRow
                    targetId={row.id}
                    targetType="reconciliation"
                    actions={['Compare entries', 'Export row', 'Flag finance']}
                    onAction={handleAction}
                  />
                ) : null}
              </article>
            ))}
          </div>
        </Panel>

        <Panel title="Protected Transaction Visibility">
          <div style={{ display: 'grid', gap: 10 }}>
            {monitorData.visibilityRows.length === 0 ? (
              <EmptyState
                title="No visibility rows"
                detail={emptyDetailFor(readState.state, 'visibility reviews')}
              />
            ) : monitorData.visibilityRows.map((row) => (
              <article key={row.id} style={itemCardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ color: '#17211B' }}>{row.transactionId}</strong>
                    <div style={{ marginTop: 5, color: '#68736B', fontSize: 13 }}>{row.surface}</div>
                  </div>
                  <TrustStatusPill label={row.state} />
                </div>
                <div style={{ marginTop: 10, display: 'grid', gap: 8 }}>
                  <InlineNote label="Buyer" value={row.buyerVisibility} />
                  <InlineNote label="Provider" value={row.providerVisibility} />
                  <InlineNote label="Admin" value={row.adminVisibility} />
                </div>
                <p style={bodyTextStyle}>{row.reason}</p>
                {canAct ? (
                  <ActionRow
                    targetId={row.id}
                    targetType="visibility"
                    actions={['Preview buyer view', 'Preview provider view', 'Audit visibility']}
                    onAction={handleAction}
                  />
                ) : null}
              </article>
            ))}
          </div>
        </Panel>
      </section>

      <section style={{ marginTop: 16 }}>
        <Panel title="Safety Log Detail">
          <div
            style={{
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
            }}
          >
            {monitorData.safetyLogs.length === 0 ? (
              <EmptyState
                title="No safety logs"
                detail={emptyDetailFor(readState.state, 'visit safety sessions')}
              />
            ) : monitorData.safetyLogs.map((row) => (
              <article key={row.id} style={itemCardStyle}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <strong style={{ color: '#17211B' }}>{row.sessionId}</strong>
                    <div style={{ marginTop: 5, color: '#68736B', fontSize: 13 }}>
                      {row.participantId} - {row.providerId} - started {row.startedAt}
                    </div>
                  </div>
                  <TrustStatusPill label={row.status} />
                </div>
                <div style={detailGridStyle}>
                  <InfoBlock
                    label="Duration"
                    value={row.durationMinutes ? `${row.durationMinutes} min` : 'In progress'}
                  />
                  <InfoBlock label="Contact" value={row.emergencyContactMasked} />
                  <InfoBlock
                    label="Flags"
                    value={row.flags.length === 0 ? 'Clear' : row.flags.join(', ')}
                  />
                </div>
                <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
                  <InlineNote label="Check-in area" value={row.locationSummary.checkIn} />
                  <InlineNote label="Check-out area" value={row.locationSummary.checkOut} />
                  <InlineNote label="Redaction" value={row.locationSummary.redactionReason} />
                </div>
                <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
                  {row.timeline.map((event) => (
                    <div key={`${row.id}-${event.time}-${event.label}`} style={timelineRowStyle}>
                      <span style={{ color: '#68736B', fontSize: 12, fontWeight: 800 }}>{event.time}</span>
                      <div>
                        <strong style={{ display: 'block', color: '#253028', fontSize: 13 }}>{event.label}</strong>
                        <span style={{ color: '#5D665F', fontSize: 13, lineHeight: 1.45 }}>{event.detail}</span>
                      </div>
                    </div>
                  ))}
                </div>
                {canAct ? (
                  <ActionRow
                    targetId={row.id}
                    targetType="visit_safety"
                    actions={['Open redacted log', 'Escalate safety', 'Attach to dispute']}
                    onAction={handleAction}
                  />
                ) : null}
              </article>
            ))}
          </div>
        </Panel>
      </section>
    </main>
  );
}

function LoadStateBanner({
  readState,
  onRetry,
}: {
  readState: ProtectedTransactionMonitorReadState;
  onRetry?: () => void;
}) {
  if (readState.state === 'ready' && readState.sources.every((source) => source.state === 'live')) {
    return null;
  }

  const hasSourceErrors = readState.sources.some((source) => source.state === 'error');
  const tone =
    readState.state === 'error' || hasSourceErrors
      ? { background: '#FFF1F1', border: '#E6B8B8', color: '#7F1D1D' }
      : readState.state === 'loading'
        ? { background: '#EEF4FB', border: '#C7D8EA', color: '#1E4B7A' }
        : { background: '#FFF8E6', border: '#E5D6A7', color: '#5F4700' };
  const message =
    readState.state === 'error'
      ? 'Live TrustCore read failed. No synthetic protected transaction rows are shown.'
      : hasSourceErrors
        ? 'Live TrustCore reads loaded with source errors.'
        : readState.state === 'loading'
          ? 'Loading live TrustCore protected transaction reads...'
          : readState.state === 'empty'
            ? 'Live TrustCore reads returned no protected transaction activity.'
            : 'Live TrustCore reads loaded with derived or optional-source visibility.';

  return (
    <section
      style={{
        marginBottom: 16,
        padding: 14,
        border: `1px solid ${tone.border}`,
        borderRadius: 8,
        background: tone.background,
        color: tone.color,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div style={{ minWidth: 0 }}>
          <strong style={{ display: 'block', fontSize: 14 }}>{message}</strong>
          {readState.message ? (
            <div style={{ marginTop: 4, fontSize: 13, lineHeight: 1.45 }}>{readState.message}</div>
          ) : null}
          {readState.loadedAt ? (
            <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.45 }}>
              Last checked {formatDateTime(readState.loadedAt)}
            </div>
          ) : null}
        </div>
        {onRetry && readState.state !== 'loading' ? (
          <button type="button" style={buttonStyle} onClick={onRetry}>
            Retry live reads
          </button>
        ) : null}
      </div>
      {readState.sources.length > 0 ? (
        <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {readState.sources.map((source) => (
            <span key={`${source.name}-${source.state}`} style={sourceChipStyleFor(source.state)}>
              {source.name}: {source.state} - {source.detail}
            </span>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div style={emptyStateStyle}>
      <strong style={{ display: 'block', color: '#253028', fontSize: 13 }}>{title}</strong>
      <div style={{ marginTop: 5, color: '#68736B', fontSize: 13, lineHeight: 1.45 }}>{detail}</div>
    </div>
  );
}

function emptyDetailFor(state: ProtectedTransactionLoadState, label: string) {
  if (state === 'loading') {
    return `Loading live ${label} from TrustCore.`;
  }
  if (state === 'error') {
    return `No live ${label} are shown because the read failed.`;
  }
  return `No live ${label} are visible for the current admin session.`;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ minWidth: 0, padding: 14, border: '1px solid #DDE4DA', borderRadius: 8, background: 'white' }}>
      <div style={{ color: '#68736B', fontSize: 12, fontWeight: 700 }}>{label}</div>
      <div style={{ marginTop: 4, color: '#17211B', fontSize: 22, fontWeight: 800, lineHeight: 1.1 }}>{value}</div>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ padding: 18, border: '1px solid #DDE4DA', borderRadius: 8, background: '#FBFCFA' }}>
      <h2 style={{ margin: '0 0 14px', color: '#17211B', fontSize: 18, lineHeight: 1.25 }}>{title}</h2>
      {children}
    </section>
  );
}

function StatusStack({ children }: { children: ReactNode }) {
  return <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>{children}</div>;
}

function InfoBlock({ label, value }: { label: string; value: string }) {
  return (
    <div style={subtleBlockStyle}>
      <div style={{ color: '#68736B', fontSize: 12, fontWeight: 700 }}>{label}</div>
      <div style={{ marginTop: 4, color: '#253028', fontSize: 13, fontWeight: 800, lineHeight: 1.35 }}>{value}</div>
    </div>
  );
}

function InlineNote({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ color: '#4D5A51', fontSize: 13, lineHeight: 1.45 }}>
      <strong style={{ color: '#253028' }}>{label}:</strong> {value}
    </div>
  );
}

function ActionRow({
  actions,
  targetId,
  targetType,
  onAction,
}: {
  actions: string[];
  targetId: string;
  targetType: ProtectedTransactionAdminAction['targetType'];
  onAction: (action: ProtectedTransactionAdminAction) => void;
}) {
  return (
    <div style={{ marginTop: 12, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {actions.map((action) => (
        <button
          key={action}
          type="button"
          style={buttonStyle}
          aria-label={`${action} for ${targetId}`}
          onClick={() => onAction({ action, targetId, targetType })}
        >
          {action}
        </button>
      ))}
    </div>
  );
}

const itemCardStyle: CSSProperties = {
  padding: 14,
  border: '1px solid #DDE4DA',
  borderRadius: 8,
  background: 'white',
  boxShadow: '0 1px 2px rgba(22, 33, 27, 0.04)',
};

const subtleBlockStyle: CSSProperties = {
  minWidth: 0,
  padding: 10,
  border: '1px solid #E4E9E0',
  borderRadius: 8,
  background: '#F8FAF6',
};

const detailGridStyle: CSSProperties = {
  marginTop: 12,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
  gap: 8,
};

const bodyTextStyle: CSSProperties = {
  margin: '10px 0 0',
  color: '#4D5A51',
  fontSize: 13,
  lineHeight: 1.5,
};

const chipStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 28,
  padding: '4px 9px',
  border: '1px solid #DDE4DA',
  borderRadius: 6,
  background: '#F8FAF6',
  color: '#253028',
  fontSize: 12,
  fontWeight: 700,
};

const sourceChipStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  maxWidth: '100%',
  minHeight: 26,
  padding: '4px 8px',
  border: '1px solid rgba(34, 48, 39, 0.14)',
  borderRadius: 6,
  background: 'rgba(255, 255, 255, 0.66)',
  color: '#253028',
  fontSize: 12,
  fontWeight: 700,
  lineHeight: 1.35,
};

function sourceChipStyleFor(state: TrustCoreReadSourceState): CSSProperties {
  if (state === 'error') {
    return {
      ...sourceChipStyle,
      border: '1px solid #E6B8B8',
      background: '#FFF7F7',
      color: '#7F1D1D',
    };
  }

  if (state === 'unsupported' || state === 'derived') {
    return {
      ...sourceChipStyle,
      border: '1px solid #E5D6A7',
      background: '#FFFCF0',
      color: '#5F4700',
    };
  }

  return sourceChipStyle;
}

const buttonStyle: CSSProperties = {
  minHeight: 34,
  padding: '7px 10px',
  border: '1px solid #B9C8B8',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 13,
  fontWeight: 800,
  cursor: 'pointer',
};

const emptyStateStyle: CSSProperties = {
  padding: 14,
  border: '1px dashed #C8D2C6',
  borderRadius: 8,
  background: '#FFFFFF',
};

const timelineRowStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: '48px 1fr',
  gap: 10,
  padding: 10,
  border: '1px solid #E4E9E0',
  borderRadius: 8,
  background: '#F8FAF6',
};
