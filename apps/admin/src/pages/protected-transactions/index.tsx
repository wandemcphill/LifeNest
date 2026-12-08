import { useCallback, useEffect, useState } from 'react';
import {
  AdminApiError,
  adminApiForToken,
  fetchEscrowDisputes,
  fetchProtectedTransactions,
} from '../../lib/admin-api';
import type { AdminCreateDisputeEvidenceDto, EscrowDisputeStatus } from '../../types/admin-api';
import { listEscrowReconciliationReports } from '../../modules/finance/platform-revenue';
import { useAdminAuth } from '../../modules/auth/admin-auth';
import {
  protectedTransactionFailureDetail,
  protectedTransactionFailureKind,
  protectedTransactionFailureMessage,
} from '../../modules/trust/protected-transaction-read-state';
import {
  ProtectedTransactionMonitor,
  emptyProtectedTransactionMonitorData,
  mapTrustCoreProtectedTransactionReads,
  type ProtectedTransactionLoadState,
  type ProtectedTransactionMonitorData,
  type TrustCoreReadSource,
} from '../../modules/trust/protected-transaction-monitor';

interface ProtectedTransactionsPageReadState {
  status: ProtectedTransactionLoadState;
  data: ProtectedTransactionMonitorData;
  loadedAt?: string;
  message?: string;
  sources: TrustCoreReadSource[];
  usingFallback?: boolean;
  signInRequired?: boolean;
}

export default function ProtectedTransactionsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [readState, setReadState] = useState<ProtectedTransactionsPageReadState>({
    status: 'loading',
    data: emptyProtectedTransactionMonitorData,
    sources: [],
    message: 'Loading protected transaction operations...',
  });
  const [timeoutNotice, setTimeoutNotice] = useState<string>();

  const load = useCallback(async () => {
    setReadState((current) => ({
      ...current,
      status: 'loading',
      data: emptyProtectedTransactionMonitorData,
      message: 'Loading protected transaction operations...',
      usingFallback: false,
      signInRequired: false,
      sources: [],
    }));

    try {
      const [transactions, disputes] = await Promise.all([
        authorizedRequest((token) => fetchProtectedTransactions(token)),
        authorizedRequest((token) => fetchEscrowDisputes(token)),
      ]);
      let reports: Awaited<ReturnType<typeof listEscrowReconciliationReports>> = [];
      let reconciliationState: 'live' | 'error' = 'live';
      let reconciliationDetail = 'No stored reconciliation reports.';
      try {
        reports = await authorizedRequest((token) => listEscrowReconciliationReports(token));
        reconciliationDetail = reports.length === 0
          ? 'No stored reconciliation reports.'
          : `${reports.length} stored reports. A row appears only when the report includes both a ledger amount and a gateway amount.`;
      } catch (caught) {
        reconciliationState = 'error';
        reconciliationDetail = caught instanceof Error
          ? caught.message
          : 'Stored reconciliation reports could not be loaded.';
      }
      const data = mapTrustCoreProtectedTransactionReads({
        transactions,
        disputes,
        reconciliation: {
          records: reports.flatMap((report) => report.records ?? []),
        },
      });
      const loadedAt = new Date().toISOString();

      setReadState({
        status: hasMonitorRows(data) ? 'ready' : 'empty',
        data,
        loadedAt,
        sources: [
          {
            name: 'Protected transaction reads',
            state: 'live',
            detail: `${transactions.length} escrow rows`,
          },
          {
            name: 'Dispute visibility',
            state: 'live',
            detail: `${disputes.length} dispute rows`,
          },
          {
            name: 'Reconciliation visibility',
            state: reconciliationState,
            detail: reconciliationDetail,
          },
        ],
      });
    } catch (caught) {
      const rawMessage =
        caught instanceof AdminApiError || caught instanceof Error
          ? caught.message
          : 'Unable to load protected transaction data.';
      const kind = protectedTransactionFailureKind({
        status: caught instanceof AdminApiError ? caught.status : undefined,
        message: rawMessage,
      });

      setReadState({
        status: 'error',
        data: emptyProtectedTransactionMonitorData,
        loadedAt: new Date().toISOString(),
        message: protectedTransactionFailureMessage(kind),
        usingFallback: false,
        signInRequired: kind === 'sign-in',
        sources: [
          {
            name: 'Protected transaction reads',
            state: 'error',
            detail: protectedTransactionFailureDetail(kind),
          },
        ],
      });
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  async function transitionDispute(disputeId: string, status: EscrowDisputeStatus) {
    await authorizedRequest((token) =>
      adminApiForToken(token).protectedTransactions.transitionDispute(disputeId, { status }),
    );
    await load();
  }

  async function releaseEscrow(escrowId: string, pin: string) {
    await authorizedRequest((token) =>
      adminApiForToken(token).protectedTransactions.release(
        escrowId,
        { method: 'admin_override' },
        pin,
      ),
    );
    await load();
  }

  async function createEvidence(disputeId: string, input: AdminCreateDisputeEvidenceDto) {
    await authorizedRequest((token) =>
      adminApiForToken(token).protectedTransactions.createDisputeEvidenceUploadIntent(
        disputeId,
        input,
      ),
    );
    await load();
  }

  async function runTimeouts() {
    const result = await authorizedRequest((token) =>
      adminApiForToken(token).protectedTransactions.runTimeouts({}),
    );
    setTimeoutNotice(
      `Timeouts checked at ${result.checkedAt}: ${result.expired.length} expired, ${result.autoReleased.length} auto-released.`,
    );
    await load();
  }

  return (
    <ProtectedTransactionMonitor
      data={readState.data}
      loadState={readState.status}
      loadMessage={readState.message}
      loadedAt={readState.loadedAt}
      sources={readState.sources}
      usingFallback={false}
      signInRequired={readState.signInRequired}
      onRetry={load}
      onDisputeTransition={transitionDispute}
      onRelease={releaseEscrow}
      onCreateEvidence={createEvidence}
      onRunTimeouts={runTimeouts}
      timeoutNotice={timeoutNotice}
    />
  );
}

function hasMonitorRows(data: ProtectedTransactionMonitorData) {
  return Object.values(data).some((rows) => rows.length > 0);
}
