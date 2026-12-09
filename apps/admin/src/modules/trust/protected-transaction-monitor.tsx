import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { resolveAdminApiBaseUrl } from '../../lib/admin-runtime-config';
import type {
  AdminCreateDisputeEvidenceDto,
  EscrowDisputeStatus,
  EscrowFeeTierDto,
  ProtectedTransactionEntityType,
  TransactionProtectionPolicyDto,
  TrustSignalSnapshotDto,
} from '../../types/admin-api';
import {
  protectedTransactionFailureDetail,
  protectedTransactionFailureKind,
  protectedTransactionFailureMessage,
} from './protected-transaction-read-state';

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
  riskScore: number | null;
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
  signInRequired?: boolean;
  onRetry?: () => void;
}

interface ProtectedTransactionMonitorReadState extends ProtectedTransactionLiveReadResult {
  state: ProtectedTransactionLoadState;
  message?: string;
  usingFallback?: boolean;
  signInRequired?: boolean;
}

type TrustCoreApiRecord = Record<string, unknown>;

type TrustCoreEndpointResult =
  | { ok: true; payload: unknown; status: number }
  | { ok: false; status?: number; message: string; unsupported?: boolean };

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
    reconciliationRows: reconciliationRowsFromRead,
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
  const reconciliationRows = reconciliationRowsFromRead;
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
    riskScore: riskScoreForTransaction(transaction),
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
    recommendedActions: storedDisputeActions(dispute),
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
  return arrayFromPayload(payload, ['reconciliationRows', 'records', 'items', 'data']).flatMap((row) => {
    const escrowId = stringValue(row.escrowId) || stringValue(row.id) || 'unknown_escrow';
    const transaction = transactionById.get(escrowId) || row;
    const gatewayAmount = finiteNumber(row.gatewayAmount ?? row.providerAmount);
    const ledgerAmount = finiteNumber(row.ledgerAmount ?? row.totalPaymentAmount);
    if (gatewayAmount === undefined || ledgerAmount === undefined) {
      return [];
    }
    const variance = finiteNumber(row.variance) ?? Math.abs(ledgerAmount - gatewayAmount);

    return [{
      id: stringValue(row.reconciliationId ?? row.id) || `recon_${escrowId}`,
      escrowId,
      ledgerAmount,
      gatewayAmount,
      platformFee: numberValue(row.platformFee ?? row.escrowFeeAmount),
      variance,
      status: reconciliationStatusFromValue(row.reconciliationStatus ?? row.status) || 'manual_review',
      lastMatchedAt: formatDateTime(stringValue(row.lastMatchedAt ?? row.generatedAt ?? row.updatedAt)) || 'Not matched',
      note: safeOperationalText(
        stringValue(row.note),
        reconciliationNoteFor(transaction, variance),
        isSensitiveTransaction(transaction),
      ),
    }];
  });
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

function riskScoreForTransaction(transaction: TrustCoreApiRecord) {
  const metadataScore = metadataNumber(transaction.metadata, 'riskScore');
  if (metadataScore === undefined) {
    return null;
  }

  return Math.max(0, Math.min(100, Math.round(metadataScore)));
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

function storedDisputeActions(dispute: TrustCoreApiRecord) {
  const provided = dispute.recommendedActions;
  if (!Array.isArray(provided)) {
    return [];
  }

  return provided
    .filter((action): action is string => typeof action === 'string' && action.trim().length > 0)
    .map((action) => action.trim());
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
    usingFallback: false,
    signInRequired: state.signInRequired,
  };
}

function stringValue(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function finiteNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value * 100) / 100;
  }
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Math.round(Number(value) * 100) / 100;
  }
  return undefined;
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

const TERMINAL_ESCROW_STATUSES = new Set<EscrowMonitorStatus>([
  'released',
  'refunded',
  'cancelled',
  'expired',
]);

export function ProtectedTransactionMonitor({
  data,
  loadState,
  loadMessage,
  loadedAt,
  sources,
  usingFallback,
  signInRequired,
  onRetry,
  onAction,
  onDisputeTransition,
  onRelease,
  onCreateEvidence,
  onRunTimeouts,
  timeoutNotice,
  feeTiers,
  feeTiersError,
  onConfigureFeeTiers,
  policies,
  policiesError,
  onUpsertPolicy,
  onLoadTrustSignals,
  trustSignalsByEscrowId,
  trustSignalErrors,
}: {
  data?: ProtectedTransactionMonitorData;
  onAction?: (action: ProtectedTransactionAdminAction) => void;
  onDisputeTransition?: (disputeId: string, status: EscrowDisputeStatus) => Promise<void>;
  onRelease?: (escrowId: string, pin: string) => Promise<void>;
  onCreateEvidence?: (disputeId: string, input: AdminCreateDisputeEvidenceDto) => Promise<void>;
  onRunTimeouts?: () => Promise<void>;
  timeoutNotice?: string;
  feeTiers?: ReadonlyArray<EscrowFeeTierDto>;
  feeTiersError?: string;
  onConfigureFeeTiers?: (tier: EscrowFeeTierDto) => Promise<void>;
  policies?: ReadonlyArray<TransactionProtectionPolicyDto>;
  policiesError?: string;
  onUpsertPolicy?: (policy: TransactionProtectionPolicyDto) => Promise<void>;
  onLoadTrustSignals?: (
    escrowId: string,
    entityType: ProtectedTransactionEntityType,
  ) => Promise<void>;
  trustSignalsByEscrowId?: Record<string, ReadonlyArray<TrustSignalSnapshotDto>>;
  trustSignalErrors?: Record<string, string>;
} & ProtectedTransactionMonitorStateProps) {
  const [lastAction, setLastAction] = useState<ProtectedTransactionAdminAction | undefined>();
  const [timeoutBusy, setTimeoutBusy] = useState(false);
  const [timeoutError, setTimeoutError] = useState<string>();
  const [signalBusyId, setSignalBusyId] = useState<string>();
  const [readState, setReadState] = useState<ProtectedTransactionMonitorReadState>(
    data
      ? readStateFromExternalData(data, {
          loadState,
          loadMessage,
          loadedAt,
          sources,
          usingFallback,
          signInRequired,
        })
      : {
          state: 'loading',
          data: emptyProtectedTransactionMonitorData,
          loadedAt: '',
          sources: [],
          usingFallback: false,
          signInRequired: false,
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
        signInRequired: false,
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
        const rawMessage = error instanceof Error ? error.message : 'Live TrustCore read failed.';
        const kind = protectedTransactionFailureKind({ message: rawMessage });

        setReadState({
          state: 'error',
          data: emptyProtectedTransactionMonitorData,
          loadedAt: new Date().toISOString(),
          usingFallback: false,
          signInRequired: kind === 'sign-in',
          message: protectedTransactionFailureMessage(kind),
          sources: [
            {
              name: 'Protected transaction reads',
              state: 'error',
              detail: protectedTransactionFailureDetail(kind),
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
        readStateFromExternalData(data, {
          loadState,
          loadMessage,
          loadedAt,
          sources,
          usingFallback,
          signInRequired,
        }),
      );
      return;
    }

    const controller = new AbortController();
    void loadLiveData(controller.signal);

    return () => controller.abort();
  }, [data, loadLiveData, loadMessage, loadState, loadedAt, signInRequired, sources, usingFallback]);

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
        {onRunTimeouts ? (
          <div style={{ display: 'grid', gap: 8, minWidth: 220 }}>
            <button
              type="button"
              style={buttonStyle}
              disabled={timeoutBusy}
              onClick={() => {
                setTimeoutBusy(true);
                setTimeoutError(undefined);
                void onRunTimeouts()
                  .catch((caught) => {
                    setTimeoutError(
                      caught instanceof Error ? caught.message : 'Timeout run failed.',
                    );
                  })
                  .finally(() => setTimeoutBusy(false));
              }}
            >
              {timeoutBusy ? 'Running timeouts...' : 'Run escrow timeouts'}
            </button>
            {timeoutNotice ? (
              <div style={{ color: '#425047', fontSize: 13 }}>{timeoutNotice}</div>
            ) : null}
            {timeoutError ? (
              <div style={{ color: '#991B1B', fontSize: 13 }}>{timeoutError}</div>
            ) : null}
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
                detail={emptyDetailFor(readState, 'protected transactions')}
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
                  <InfoBlock label="Risk score" value={row.riskScore === null ? 'Not scored' : `${row.riskScore}/100`} />
                  <InfoBlock label="Auto-release" value={row.autoReleaseAt ?? 'Manual release gate'} />
                </div>
                <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
                  <InlineNote label="Buyer view" value={row.buyerVisibleStage} />
                  <InlineNote label="Provider view" value={row.providerVisibleStage} />
                  {row.payoutHoldReason ? <InlineNote label="Hold reason" value={row.payoutHoldReason} /> : null}
                </div>
                {onLoadTrustSignals ? (
                  <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
                    <button
                      type="button"
                      style={buttonStyle}
                      disabled={signalBusyId === row.id}
                      onClick={() => {
                        setSignalBusyId(row.id);
                        void onLoadTrustSignals(
                          row.id,
                          row.entityType as ProtectedTransactionEntityType,
                        ).finally(() => setSignalBusyId(undefined));
                      }}
                    >
                      {signalBusyId === row.id ? 'Loading signals...' : 'Load trust signals'}
                    </button>
                    {trustSignalErrors?.[row.id] ? (
                      <p style={{ margin: 0, color: '#991B1B' }}>{trustSignalErrors[row.id]}</p>
                    ) : null}
                    {trustSignalsByEscrowId?.[row.id] ? (
                      trustSignalsByEscrowId[row.id].length === 0 ? (
                        <p style={{ margin: 0, color: '#5D665F', fontSize: 13 }}>
                          No trust signals returned for this escrow.
                        </p>
                      ) : (
                        trustSignalsByEscrowId[row.id].map((signal) => (
                          <div key={signal.id} style={subtleBlockStyle}>
                            <strong style={{ color: '#253028', fontSize: 13 }}>{signal.signal}</strong>
                            <div style={{ marginTop: 4, color: '#5D665F', fontSize: 13 }}>
                              {signal.active ? 'active' : 'inactive'} · {signal.entityType}/
                              {signal.entityId} · {formatDateTime(signal.createdAt) ?? signal.createdAt}
                            </div>
                          </div>
                        ))
                      )
                    ) : null}
                  </div>
                ) : null}
                {onRelease && !TERMINAL_ESCROW_STATUSES.has(row.status) ? (
                  <EscrowReleaseControl escrowId={row.id} onRelease={onRelease} />
                ) : null}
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
                detail={emptyDetailFor(readState, 'evidence requests')}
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
                detail={emptyDetailFor(readState, 'active disputes')}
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
                {onDisputeTransition ? (
                  <DisputeStatusControl
                    disputeId={row.id}
                    currentStatus={row.status}
                    onTransition={onDisputeTransition}
                  />
                ) : null}
                {onCreateEvidence ? (
                  <DisputeEvidenceControl disputeId={row.id} onCreateEvidence={onCreateEvidence} />
                ) : null}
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
                detail={emptyDetailFor(readState, 'reconciliation checks')}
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
                detail={emptyDetailFor(readState, 'visibility reviews')}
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

      <section
        style={{
          marginTop: 16,
          display: 'grid',
          gap: 16,
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))',
          alignItems: 'start',
        }}
      >
        <Panel title="Fee tiers">
          <div style={{ display: 'grid', gap: 10 }}>
            {feeTiersError ? (
              <EmptyState title="Fee tiers unavailable" detail={feeTiersError} />
            ) : feeTiers === undefined ? (
              <EmptyState title="Fee tiers not loaded" detail="Waiting for fee-tier reads." />
            ) : feeTiers.length === 0 ? (
              <EmptyState title="No fee tiers" detail="GET /protected-transactions/fee-tiers returned an empty list." />
            ) : (
              feeTiers.map((tier, index) => (
                <article key={tier.id || `tier-${index}`} style={itemCardStyle}>
                  <strong style={{ color: '#17211B' }}>{tier.id || `tier-${index + 1}`}</strong>
                  <div style={detailGridStyle}>
                    <InfoBlock label="Min amount" value={money(tier.minAmount)} />
                    <InfoBlock
                      label="Max amount"
                      value={tier.maxAmount === undefined ? 'Open' : money(tier.maxAmount)}
                    />
                    <InfoBlock label="Fee" value={money(tier.feeAmount)} />
                    <InfoBlock label="Currency" value={tier.currency || 'Not provided'} />
                    <InfoBlock
                      label="Active"
                      value={tier.active === undefined ? 'Not provided' : String(tier.active)}
                    />
                  </div>
                </article>
              ))
            )}
          </div>
          <FeeTierWriteForm onSubmit={onConfigureFeeTiers} />
        </Panel>

        <Panel title="Protection policies">
          <div style={{ display: 'grid', gap: 10 }}>
            {policiesError ? (
              <EmptyState title="Policies unavailable" detail={policiesError} />
            ) : policies === undefined ? (
              <EmptyState title="Policies not loaded" detail="Waiting for policy reads." />
            ) : policies.length === 0 ? (
              <EmptyState
                title="No policies"
                detail="GET /protected-transactions/policies returned an empty list."
              />
            ) : (
              policies.map((policy) => (
                <article key={`${policy.scope}:${policy.scopeId}:${policy.mode}`} style={itemCardStyle}>
                  <strong style={{ color: '#17211B' }}>
                    {policy.scope} / {policy.scopeId}
                  </strong>
                  <p style={bodyTextStyle}>Mode: {policy.mode}</p>
                  {policy.metadata ? (
                    <InlineNote
                      label="Metadata keys"
                      value={Object.keys(policy.metadata).join(', ') || 'none'}
                    />
                  ) : (
                    <InlineNote label="Metadata" value="Not provided" />
                  )}
                </article>
              ))
            )}
          </div>
          <PolicyWriteForm onSubmit={onUpsertPolicy} />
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
                detail={emptyDetailFor(readState, 'visit safety sessions')}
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

  const tone =
    readState.state === 'error'
      ? { background: '#FFF1F1', border: '#E6B8B8', color: '#7F1D1D' }
      : readState.state === 'loading'
        ? { background: '#EEF4FB', border: '#C7D8EA', color: '#1E4B7A' }
        : { background: '#FFF8E6', border: '#E5D6A7', color: '#5F4700' };
  const message =
    readState.state === 'loading'
      ? 'Loading live TrustCore protected transaction reads...'
      : readState.state === 'empty'
        ? 'Live TrustCore reads returned no protected transaction activity.'
        : readState.state === 'error'
          ? readState.message ||
            (readState.signInRequired
              ? 'Sign in to view protected transactions.'
              : 'Protected transactions are unavailable.')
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
          {readState.message && readState.message !== message ? (
            <div style={{ marginTop: 4, fontSize: 13, lineHeight: 1.45 }}>{readState.message}</div>
          ) : null}
          {readState.loadedAt ? (
            <div style={{ marginTop: 4, fontSize: 12, lineHeight: 1.45 }}>
              Last checked {formatDateTime(readState.loadedAt)}
            </div>
          ) : null}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {readState.signInRequired && readState.state === 'error' ? (
            <Link href="/auth/login" style={{ ...buttonStyle, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>
              Sign in
            </Link>
          ) : null}
          {onRetry && readState.state !== 'loading' ? (
            <button type="button" style={buttonStyle} onClick={onRetry}>
              Retry live reads
            </button>
          ) : null}
        </div>
      </div>
      {readState.sources.length > 0 ? (
        <div style={{ marginTop: 10, display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {readState.sources.map((source) => (
            <span key={`${source.name}-${source.state}`} style={sourceChipStyle}>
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

function emptyDetailFor(readState: ProtectedTransactionMonitorReadState, label: string) {
  if (readState.state === 'loading') {
    return `Loading live ${label} from TrustCore.`;
  }
  if (readState.state === 'error' && readState.signInRequired) {
    return `Sign in to load live ${label}.`;
  }
  if (readState.state === 'error') {
    return `Live ${label} are unavailable.`;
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

const DISPUTE_STATUSES: readonly EscrowDisputeStatus[] = [
  'open',
  'evidence_requested',
  'under_review',
  'escalated',
  'resolved_released',
  'resolved_refunded',
  'resolved_split',
  'rejected',
  'cancelled',
];

function DisputeEvidenceControl({
  disputeId,
  onCreateEvidence,
}: {
  disputeId: string;
  onCreateEvidence: (disputeId: string, input: AdminCreateDisputeEvidenceDto) => Promise<void>;
}) {
  const [sha256, setSha256] = useState('');
  const [evidenceType, setEvidenceType] = useState('document');
  const [mimeType, setMimeType] = useState('application/pdf');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  async function apply() {
    const hash = sha256.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(hash)) {
      setError('Enter a 64-character hex SHA-256 of the evidence file.');
      return;
    }
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await onCreateEvidence(disputeId, {
        sha256: hash,
        evidenceType: evidenceType.trim() || 'document',
        mimeType: mimeType.trim() || 'application/pdf',
      });
      setSha256('');
      setNotice('Evidence upload intent created. The file itself was not uploaded by this page.');
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : 'The evidence upload intent could not be created.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
      <label style={{ display: 'grid', gap: 4, color: '#253028', fontSize: 13 }}>
        Evidence SHA-256
        <input
          value={sha256}
          onChange={(event) => setSha256(event.target.value)}
          style={{ minHeight: 34, borderRadius: 6, border: '1px solid #B9C8B8', padding: '0 8px' }}
          placeholder="64-char hex digest"
        />
      </label>
      <label style={{ display: 'grid', gap: 4, color: '#253028', fontSize: 13 }}>
        Evidence type
        <input
          value={evidenceType}
          onChange={(event) => setEvidenceType(event.target.value)}
          style={{ minHeight: 34, borderRadius: 6, border: '1px solid #B9C8B8', padding: '0 8px' }}
        />
      </label>
      <label style={{ display: 'grid', gap: 4, color: '#253028', fontSize: 13 }}>
        MIME type
        <input
          value={mimeType}
          onChange={(event) => setMimeType(event.target.value)}
          style={{ minHeight: 34, borderRadius: 6, border: '1px solid #B9C8B8', padding: '0 8px' }}
        />
      </label>
      <button type="button" disabled={busy} onClick={() => void apply()}>
        {busy ? 'Creating intent...' : 'Create evidence upload intent'}
      </button>
      {notice ? <p style={{ margin: 0, color: '#166534' }}>{notice}</p> : null}
      {error ? <p style={{ margin: 0, color: '#991B1B' }}>{error}</p> : null}
    </div>
  );
}

function EscrowReleaseControl({
  escrowId,
  onRelease,
}: {
  escrowId: string;
  onRelease: (escrowId: string, pin: string) => Promise<void>;
}) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function apply() {
    if (!/^\d{4}$/.test(pin)) {
      setError('Enter the 4-digit security PIN for this admin session.');
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await onRelease(escrowId, pin);
      setPin('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The escrow could not be released.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
      <label style={{ display: 'grid', gap: 4, color: '#253028', fontSize: 13 }}>
        Security PIN
        <input
          type="password"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={4}
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 4))}
          style={{ minHeight: 34, borderRadius: 6, border: '1px solid #B9C8B8', padding: '0 8px' }}
        />
      </label>
      <button type="button" disabled={busy} onClick={() => void apply()}>
        {busy ? 'Releasing...' : 'Release with admin override'}
      </button>
      {error ? <p style={{ margin: 0, color: '#991B1B' }}>{error}</p> : null}
    </div>
  );
}

function DisputeStatusControl({
  disputeId,
  currentStatus,
  onTransition,
}: {
  disputeId: string;
  currentStatus: string;
  onTransition: (disputeId: string, status: EscrowDisputeStatus) => Promise<void>;
}) {
  const [status, setStatus] = useState<EscrowDisputeStatus | ''>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const choices = DISPUTE_STATUSES.filter((item) => item !== currentStatus);

  async function apply() {
    if (!status) {
      setError('Choose a dispute status first.');
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await onTransition(disputeId, status);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The dispute status could not be changed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
      <label style={{ display: 'grid', gap: 4, color: '#253028', fontSize: 13 }}>
        Recorded status
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value as EscrowDisputeStatus | '')}
          style={{ minHeight: 34, borderRadius: 6, border: '1px solid #B9C8B8' }}
        >
          <option value="">Choose a status</option>
          {choices.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </label>
      <button type="button" disabled={busy} onClick={() => void apply()}>
        {busy ? 'Saving...' : 'Apply dispute status'}
      </button>
      {error ? <p style={{ margin: 0, color: '#991B1B' }}>{error}</p> : null}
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

const writeFieldStyle: CSSProperties = {
  display: 'grid',
  gap: 4,
  fontSize: 13,
  color: '#243127',
};

function FeeTierWriteForm({
  onSubmit,
}: {
  onSubmit?: (tier: EscrowFeeTierDto) => Promise<void>;
}) {
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [feeAmount, setFeeAmount] = useState('');
  const [currency, setCurrency] = useState('');
  const [active, setActive] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  async function submit() {
    const minText = minAmount.trim();
    const feeText = feeAmount.trim();
    const currencyText = currency.trim().toUpperCase();
    const min = Number(minText);
    const fee = Number(feeText);
    if (!minText || !Number.isFinite(min) || min < 0) {
      setError('Min amount must be zero or greater.');
      setNotice(undefined);
      return;
    }
    if (!feeText || !Number.isFinite(fee) || fee <= 0) {
      setError('Fee amount must be greater than zero.');
      setNotice(undefined);
      return;
    }
    if (!/^[A-Z]{3}$/.test(currencyText)) {
      setError('Enter a 3-letter currency code.');
      setNotice(undefined);
      return;
    }
    if (active !== 'yes' && active !== 'no') {
      setError('Choose whether this tier is active.');
      setNotice(undefined);
      return;
    }
    let max: number | undefined;
    if (maxAmount.trim()) {
      max = Number(maxAmount);
      if (!Number.isFinite(max) || max < min) {
        setError('Max amount must be a number at least the minimum.');
        setNotice(undefined);
        return;
      }
    }
    if (!onSubmit) {
      setError('Fee tier writes are not connected.');
      setNotice(undefined);
      return;
    }
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await onSubmit({
        minAmount: min,
        ...(max !== undefined ? { maxAmount: max } : {}),
        feeAmount: fee,
        currency: currencyText,
        active: active === 'yes',
      });
      setNotice('Stored fee tiers were replaced with this one tier.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Fee tier could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      style={{ display: 'grid', gap: 8, marginTop: 12 }}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p style={{ margin: 0, color: '#5C6B61', fontSize: 13 }}>
        Submitting replaces every stored fee tier with this one tier. Tiers you do not send are not kept.
      </p>
      <label style={writeFieldStyle}>
        Min amount
        <input value={minAmount} onChange={(event) => setMinAmount(event.target.value)} style={{ padding: 8 }} />
      </label>
      <label style={writeFieldStyle}>
        Max amount (optional)
        <input value={maxAmount} onChange={(event) => setMaxAmount(event.target.value)} style={{ padding: 8 }} />
      </label>
      <label style={writeFieldStyle}>
        Fee amount
        <input value={feeAmount} onChange={(event) => setFeeAmount(event.target.value)} style={{ padding: 8 }} />
      </label>
      <label style={writeFieldStyle}>
        Currency
        <input value={currency} onChange={(event) => setCurrency(event.target.value)} style={{ padding: 8 }} />
      </label>
      <label style={writeFieldStyle}>
        Active
        <select value={active} onChange={(event) => setActive(event.target.value)} style={{ padding: 8 }}>
          <option value="">Choose</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
      </label>
      <button type="submit" disabled={busy} style={{ justifySelf: 'start', padding: '8px 12px' }}>
        {busy ? 'Saving tier…' : 'Replace fee tiers'}
      </button>
      {error ? <p style={{ margin: 0, color: '#991B1B' }}>{error}</p> : null}
      {notice ? <p style={{ margin: 0, color: '#166534' }}>{notice}</p> : null}
    </form>
  );
}

function PolicyWriteForm({
  onSubmit,
}: {
  onSubmit?: (policy: TransactionProtectionPolicyDto) => Promise<void>;
}) {
  const [scope, setScope] = useState<'' | TransactionProtectionPolicyDto['scope']>('');
  const [scopeId, setScopeId] = useState('');
  const [mode, setMode] = useState<'' | TransactionProtectionPolicyDto['mode']>('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  async function submit() {
    const id = scopeId.trim();
    if (scope !== 'platform' && scope !== 'category' && scope !== 'provider' && scope !== 'product') {
      setError('Choose a policy scope.');
      setNotice(undefined);
      return;
    }
    if (!id) {
      setError('Scope id is required.');
      setNotice(undefined);
      return;
    }
    if (mode !== 'direct' && mode !== 'escrow_optional' && mode !== 'escrow_required') {
      setError('Choose a protection mode.');
      setNotice(undefined);
      return;
    }
    if (!onSubmit) {
      setError('Policy writes are not connected.');
      setNotice(undefined);
      return;
    }
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      await onSubmit({ scope, scopeId: id, mode });
      setNotice(`Saved ${scope} / ${id} as ${mode}. Other policies were not changed.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Policy could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      style={{ display: 'grid', gap: 8, marginTop: 12 }}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p style={{ margin: 0, color: '#5C6B61', fontSize: 13 }}>
        Saves this scope and mode only. It does not change other policies and does not invent metadata.
      </p>
      <label style={writeFieldStyle}>
        Scope
        <select
          value={scope}
          onChange={(event) =>
            setScope(event.target.value as '' | TransactionProtectionPolicyDto['scope'])
          }
          style={{ padding: 8 }}
        >
          <option value="">Choose</option>
          <option value="platform">platform</option>
          <option value="category">category</option>
          <option value="provider">provider</option>
          <option value="product">product</option>
        </select>
      </label>
      <label style={writeFieldStyle}>
        Scope id
        <input value={scopeId} onChange={(event) => setScopeId(event.target.value)} style={{ padding: 8 }} />
      </label>
      <label style={writeFieldStyle}>
        Mode
        <select
          value={mode}
          onChange={(event) =>
            setMode(event.target.value as '' | TransactionProtectionPolicyDto['mode'])
          }
          style={{ padding: 8 }}
        >
          <option value="">Choose</option>
          <option value="direct">direct</option>
          <option value="escrow_optional">escrow_optional</option>
          <option value="escrow_required">escrow_required</option>
        </select>
      </label>
      <button type="submit" disabled={busy} style={{ justifySelf: 'start', padding: '8px 12px' }}>
        {busy ? 'Saving policy…' : 'Save policy'}
      </button>
      {error ? <p style={{ margin: 0, color: '#991B1B' }}>{error}</p> : null}
      {notice ? <p style={{ margin: 0, color: '#166534' }}>{notice}</p> : null}
    </form>
  );
}
