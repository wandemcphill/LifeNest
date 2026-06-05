import { useCallback, useEffect, useState } from 'react';
import {
  AdminApiError,
  fetchEscrowDisputes,
  fetchProtectedTransactions,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';
import {
  ProtectedTransactionMonitor,
  defaultProtectedTransactionMonitorData,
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
      const [transactions, disputes] = await Promise.all([
        authorizedRequest((token) => fetchProtectedTransactions(token)),
        authorizedRequest((token) => fetchEscrowDisputes(token)),
      ]);
      const data = mapTrustCoreProtectedTransactionReads({ transactions, disputes });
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
            state: 'derived',
            detail: 'Derived from live escrow rows; protected reconciliation has no read endpoint yet.',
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
        data: isPermissionFailure ? emptyProtectedTransactionMonitorData : defaultProtectedTransactionMonitorData,
        loadedAt: new Date().toISOString(),
        message,
        usingFallback: !isPermissionFailure,
        sources: [
          {
            name: 'Protected transaction reads',
            state: isPermissionFailure ? 'error' : 'fallback',
            detail: isPermissionFailure
              ? 'Live reads blocked by admin authentication or permissions.'
              : 'Showing redacted fallback snapshot because live reads failed.',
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
