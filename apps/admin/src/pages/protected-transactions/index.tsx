import { useCallback, useEffect, useState } from 'react';
import {
  AdminApiError,
  fetchEscrowDisputes,
  fetchEscrowReconciliationReports,
  fetchProtectedTransactions,
  fetchVisitSafetyLogs,
  fetchVisitSafetySessions,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';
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
}

export default function ProtectedTransactionsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [readState, setReadState] = useState<ProtectedTransactionsPageReadState>({
    status: 'loading',
    data: emptyProtectedTransactionMonitorData,
    sources: [],
    message: 'Loading protected transaction operations...',
  });

  const load = useCallback(async () => {
    setReadState((current) => ({
      ...current,
      status: 'loading',
      data: emptyProtectedTransactionMonitorData,
      message: 'Loading protected transaction operations...',
      usingFallback: false,
      sources: [],
    }));

    try {
      const [transactions, disputes, reconciliationRead, visitSafetySessionsRead, visitSafetyLogsRead] = await Promise.all([
        authorizedRequest((token) => fetchProtectedTransactions(token)),
        authorizedRequest((token) => fetchEscrowDisputes(token)),
        readOptionalProtectedSource(
          () => authorizedRequest((token) => fetchEscrowReconciliationReports(token)),
          {
            name: 'Reconciliation visibility',
            liveDetail: (count) => `${count} reconciliation reports`,
            emptyState: 'derived',
            emptyDetail: 'Derived from live escrow rows because no reconciliation reports were returned.',
            unsupportedDetail: 'Protected reconciliation read endpoint is not available in this backend.',
          },
        ),
        readOptionalProtectedSource(
          () => authorizedRequest((token) => fetchVisitSafetySessions(token)),
          {
            name: 'Visit safety sessions',
            liveDetail: (count) => `${count} redacted safety sessions`,
            emptyState: 'live',
            emptyDetail: '0 redacted safety sessions returned for this admin session.',
            unsupportedDetail: 'Visit safety sessions endpoint is not available in this backend.',
          },
        ),
        readOptionalProtectedSource(
          () => authorizedRequest((token) => fetchVisitSafetyLogs(token)),
          {
            name: 'Visit safety logs',
            liveDetail: (count) => `${count} safety log rows`,
            emptyState: 'live',
            emptyDetail: '0 safety log rows returned for this admin session.',
            unsupportedDetail: 'Visit safety logs endpoint is not available in this backend.',
          },
        ),
      ]);
      const data = mapTrustCoreProtectedTransactionReads({
        transactions,
        disputes,
        reconciliation: reconciliationRead.rows,
        visitSafetySessions: visitSafetySessionsRead.rows,
        visitSafetyLogs: visitSafetyLogsRead.rows,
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
            ...reconciliationRead.source,
          },
          {
            ...visitSafetySessionsRead.source,
          },
          {
            ...visitSafetyLogsRead.source,
          },
        ],
      });
    } catch (caught) {
      const message =
        caught instanceof AdminApiError || caught instanceof Error
          ? caught.message
          : 'Unable to load protected transaction data.';
      const isPermissionFailure =
        caught instanceof AdminApiError && (caught.status === 401 || caught.status === 403);

      setReadState({
        status: 'error',
        data: emptyProtectedTransactionMonitorData,
        loadedAt: new Date().toISOString(),
        message,
        usingFallback: false,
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
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ProtectedTransactionMonitor
      data={readState.data}
      loadState={readState.status}
      loadMessage={readState.message}
      loadedAt={readState.loadedAt}
      sources={readState.sources}
      usingFallback={readState.usingFallback}
      onRetry={load}
    />
  );
}

function hasMonitorRows(data: ProtectedTransactionMonitorData) {
  return Object.values(data).some((rows) => rows.length > 0);
}

type OptionalProtectedSourceOptions = {
  name: string;
  liveDetail: (count: number) => string;
  emptyState: TrustCoreReadSource['state'];
  emptyDetail: string;
  unsupportedDetail: string;
};

async function readOptionalProtectedSource<T>(
  request: () => Promise<T[]>,
  options: OptionalProtectedSourceOptions,
): Promise<{ rows: T[]; source: TrustCoreReadSource }> {
  try {
    const rows = await request();

    return {
      rows,
      source: {
        name: options.name,
        state: rows.length > 0 ? 'live' : options.emptyState,
        detail: rows.length > 0 ? options.liveDetail(rows.length) : options.emptyDetail,
      },
    };
  } catch (error) {
    const unsupported = error instanceof AdminApiError && (error.status === 404 || error.status === 405);

    return {
      rows: [],
      source: {
        name: options.name,
        state: unsupported ? 'unsupported' : 'error',
        detail: unsupported ? options.unsupportedDetail : protectedSourceErrorMessage(error),
      },
    };
  }
}

function protectedSourceErrorMessage(error: unknown) {
  if (error instanceof AdminApiError) {
    return error.status ? `${error.status}: ${error.message}` : error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Live optional source read failed.';
}
