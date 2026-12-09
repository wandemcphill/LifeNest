import { useCallback, useEffect, useState } from 'react';
import {
  AdminApiError,
  adminApiForToken,
  fetchEscrowDisputes,
  fetchProtectedTransactions,
} from '../../lib/admin-api';
import type {
  AdminCreateDisputeEvidenceDto,
  EscrowDisputeStatus,
  EscrowFeeTierDto,
  ProtectedTransactionDto,
  ProtectedTransactionEntityType,
  ProtectedTransactionQuoteDto,
  TransactionProtectionPolicyDto,
  TrustSignalSnapshotDto,
} from '../../types/admin-api';
import { listEscrowReconciliationReports } from '../../modules/finance/platform-revenue';
import { useAdminAuth } from '../../modules/auth/admin-auth';
import {
  AdminAlert,
  AdminButton,
  AdminConfirmDialog,
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminTabs,
  adminInputStyle,
  formatAmount,
  formatWhen,
  messageFromUnknown,
  textOrMissing,
} from '../../modules/ui/admin-console';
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
  const [feeTiers, setFeeTiers] = useState<ReadonlyArray<EscrowFeeTierDto>>();
  const [feeTiersError, setFeeTiersError] = useState<string>();
  const [policies, setPolicies] = useState<ReadonlyArray<TransactionProtectionPolicyDto>>();
  const [policiesError, setPoliciesError] = useState<string>();
  const [trustSignalsByEscrowId, setTrustSignalsByEscrowId] = useState<
    Record<string, ReadonlyArray<TrustSignalSnapshotDto>>
  >({});
  const [trustSignalErrors, setTrustSignalErrors] = useState<Record<string, string>>({});
  const [escrowLookupId, setEscrowLookupId] = useState('');
  const [escrowDetail, setEscrowDetail] = useState<ProtectedTransactionDto>();
  const [escrowDetailError, setEscrowDetailError] = useState<string>();
  const [activeTab, setActiveTab] = useState<'monitor' | 'tools'>('monitor');
  const [escrowDetailBusy, setEscrowDetailBusy] = useState(false);
  const [quoteAmount, setQuoteAmount] = useState('');
  const [quoteCurrency, setQuoteCurrency] = useState('NGN');
  const [quotePreference, setQuotePreference] = useState<'direct' | 'escrow'>('escrow');
  const [quoteRecipientId, setQuoteRecipientId] = useState('');
  const [quoteEntityType, setQuoteEntityType] = useState('');
  const [quoteEntityId, setQuoteEntityId] = useState('');
  const [quoteResult, setQuoteResult] = useState<ProtectedTransactionQuoteDto>();
  const [quoteError, setQuoteError] = useState<string>();
  const [confirmState, setConfirmState] = useState<{
    title: string;
    detail: string;
    confirmLabel: string;
    destructive?: boolean;
    resolve: (confirmed: boolean) => void;
  }>();

  function requestConfirmation(options: {
    title: string;
    detail: string;
    confirmLabel: string;
    destructive?: boolean;
  }): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      setConfirmState({ ...options, resolve });
    });
  }
  const [quoteBusy, setQuoteBusy] = useState(false);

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
    setFeeTiers(undefined);
    setFeeTiersError(undefined);
    setPolicies(undefined);
    setPoliciesError(undefined);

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

      let nextFeeTiers: ReadonlyArray<EscrowFeeTierDto> = [];
      let nextFeeTiersError: string | undefined;
      let nextPolicies: ReadonlyArray<TransactionProtectionPolicyDto> = [];
      let nextPoliciesError: string | undefined;
      try {
        nextFeeTiers = await authorizedRequest((token) =>
          adminApiForToken(token).protectedTransactions.listFeeTiers(),
        );
      } catch (caught) {
        nextFeeTiersError =
          caught instanceof Error ? caught.message : 'Fee tiers could not be loaded.';
      }
      try {
        nextPolicies = await authorizedRequest((token) =>
          adminApiForToken(token).protectedTransactions.listPolicies(),
        );
      } catch (caught) {
        nextPoliciesError =
          caught instanceof Error ? caught.message : 'Protection policies could not be loaded.';
      }
      setFeeTiers(nextFeeTiers);
      setFeeTiersError(nextFeeTiersError);
      setPolicies(nextPolicies);
      setPoliciesError(nextPoliciesError);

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
          {
            name: 'Fee tier reads',
            state: nextFeeTiersError ? 'error' : 'live',
            detail: nextFeeTiersError || `${nextFeeTiers.length} fee tiers`,
          },
          {
            name: 'Policy reads',
            state: nextPoliciesError ? 'error' : 'live',
            detail: nextPoliciesError || `${nextPolicies.length} policies`,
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
    const confirmed = await requestConfirmation({
      title: `Transition dispute to "${status}"?`,
      detail: `Dispute ${disputeId} will be updated to status "${status}". Confirm supporting evidence and resolution terms before applying.`,
      confirmLabel: `Set ${status}`,
      destructive: status.includes('refund') || status.includes('closed') || status.includes('resolved'),
    });
    if (!confirmed) return;
    await authorizedRequest((token) =>
      adminApiForToken(token).protectedTransactions.transitionDispute(disputeId, { status }),
    );
    await load();
  }

  async function releaseEscrow(escrowId: string, pin: string) {
    const confirmed = await requestConfirmation({
      title: 'Release escrow via admin override?',
      detail: `Escrow ${escrowId} will be released immediately via admin_override using the supplied operator PIN. This transfers protected funds to the recipient.`,
      confirmLabel: 'Release escrow',
      destructive: true,
    });
    if (!confirmed) return;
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
    const confirmed = await requestConfirmation({
      title: 'Run escrow timeout sweep?',
      detail: 'This evaluates all open protected transactions for deadline expiry and eligible auto-releases.',
      confirmLabel: 'Run timeout sweep',
      destructive: true,
    });
    if (!confirmed) return;
    const result = await authorizedRequest((token) =>
      adminApiForToken(token).protectedTransactions.runTimeouts({}),
    );
    setTimeoutNotice(
      `Timeouts checked at ${result.checkedAt}: ${result.expired.length} expired, ${result.autoReleased.length} auto-released.`,
    );
    await load();
  }

  async function configureFeeTier(tier: EscrowFeeTierDto) {
    const confirmed = await requestConfirmation({
      title: 'Replace stored escrow fee tiers?',
      detail: 'Submitting replaces the entire configured fee tier table with the entered tier definition. Verify rate, bounds, and currency before continuing.',
      confirmLabel: 'Replace fee tiers',
      destructive: true,
    });
    if (!confirmed) return;
    const returned = await authorizedRequest((token) =>
      adminApiForToken(token).protectedTransactions.configureFeeTiers({ tiers: [tier] }),
    );
    setFeeTiers(returned);
    setFeeTiersError(undefined);
  }

  async function savePolicy(policy: TransactionProtectionPolicyDto) {
    const returned = await authorizedRequest((token) =>
      adminApiForToken(token).protectedTransactions.upsertPolicy(policy),
    );
    setPolicies((current) => {
      const rest = (current ?? []).filter(
        (item) => !(item.scope === returned.scope && item.scopeId === returned.scopeId),
      );
      return [...rest, returned];
    });
    setPoliciesError(undefined);
  }

  async function loadTrustSignals(
    escrowId: string,
    entityType: ProtectedTransactionEntityType,
  ) {
    setTrustSignalErrors((current) => {
      const next = { ...current };
      delete next[escrowId];
      return next;
    });
    try {
      const signals = await authorizedRequest((token) =>
        adminApiForToken(token).protectedTransactions.trustSignals(entityType, escrowId),
      );
      setTrustSignalsByEscrowId((current) => ({ ...current, [escrowId]: signals }));
    } catch (caught) {
      setTrustSignalErrors((current) => ({
        ...current,
        [escrowId]:
          caught instanceof Error ? caught.message : 'Trust signals could not be loaded.',
      }));
    }
  }

  async function lookupEscrowDetail() {
    const id = escrowLookupId.trim();
    if (!id) {
      setEscrowDetailError('Enter an escrow id or payment reference.');
      return;
    }

    setEscrowDetailBusy(true);
    setEscrowDetailError(undefined);
    setEscrowDetail(undefined);
    try {
      const detail = await authorizedRequest((token) =>
        adminApiForToken(token).protectedTransactions.get(id),
      );
      if (!detail?.id) {
        throw new Error('Escrow detail was not found.');
      }
      setEscrowDetail(detail);
    } catch (caught) {
      setEscrowDetailError(
        messageFromUnknown(caught, 'Escrow detail could not be loaded.'),
      );
    } finally {
      setEscrowDetailBusy(false);
    }
  }

  async function runQuotePreview() {
    const amount = Number(quoteAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setQuoteError('Enter a positive amount for the quote preview.');
      return;
    }

    setQuoteBusy(true);
    setQuoteError(undefined);
    setQuoteResult(undefined);
    try {
      const quote = await authorizedRequest((token) =>
        adminApiForToken(token).protectedTransactions.quote({
          amount,
          currency: quoteCurrency.trim() || 'NGN',
          protectionPreference: quotePreference,
          recipientId: quoteRecipientId.trim() || undefined,
          entityType: (quoteEntityType.trim() || undefined) as
            | ProtectedTransactionEntityType
            | undefined,
          entityId: quoteEntityId.trim() || undefined,
        }),
      );
      if (quote == null || typeof quote.amount !== 'number') {
        throw new Error('Quote preview response did not include an amount.');
      }
      setQuoteResult(quote);
    } catch (caught) {
      setQuoteError(messageFromUnknown(caught, 'Quote preview could not be loaded.'));
    } finally {
      setQuoteBusy(false);
    }
  }

  return (
    <AdminPage
      title="Protected Transactions & TrustCore"
      description="Monitor live escrow holds, manage dispute evidence and transitions, run timeout sweeps, and configure fee tiers and protection policies."
    >
      <AdminTabs
        active={activeTab}
        onChange={setActiveTab}
        tabs={[
          { id: 'monitor', label: 'Escrow, Disputes & Policies' },
          { id: 'tools', label: 'Quote Preview & Escrow Lookup' },
        ]}
      />

      {activeTab === 'monitor' ? (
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
          feeTiers={feeTiers}
          feeTiersError={feeTiersError}
          onConfigureFeeTiers={configureFeeTier}
          policies={policies}
          policiesError={policiesError}
          onUpsertPolicy={savePolicy}
          onLoadTrustSignals={loadTrustSignals}
          trustSignalsByEscrowId={trustSignalsByEscrowId}
          trustSignalErrors={trustSignalErrors}
        />
      ) : (
        <>
          <AdminPanel
            title="Escrow quote preview"
            meta="Dry-run fee and protection mode preview (does not lock pricing or create an escrow)."
          >
            <div className="ln-form-grid">
              <AdminField label="Amount">
                <input
                  value={quoteAmount}
                  onChange={(event) => setQuoteAmount(event.target.value)}
                  style={adminInputStyle}
                  inputMode="decimal"
                />
              </AdminField>
              <AdminField label="Currency">
                <input
                  value={quoteCurrency}
                  onChange={(event) => setQuoteCurrency(event.target.value)}
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminField label="Protection preference">
                <select
                  value={quotePreference}
                  onChange={(event) =>
                    setQuotePreference(event.target.value === 'direct' ? 'direct' : 'escrow')
                  }
                  style={adminInputStyle}
                >
                  <option value="escrow">escrow</option>
                  <option value="direct">direct</option>
                </select>
              </AdminField>
              <AdminField label="Recipient ID (optional)">
                <input
                  value={quoteRecipientId}
                  onChange={(event) => setQuoteRecipientId(event.target.value)}
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminField label="Entity type (optional)">
                <input
                  value={quoteEntityType}
                  onChange={(event) => setQuoteEntityType(event.target.value)}
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminField label="Entity ID (optional)">
                <input
                  value={quoteEntityId}
                  onChange={(event) => setQuoteEntityId(event.target.value)}
                  style={adminInputStyle}
                />
              </AdminField>
              <div>
                <AdminButton variant="primary" disabled={quoteBusy} onClick={() => void runQuotePreview()}>
                  {quoteBusy ? 'Quoting...' : 'Preview quote'}
                </AdminButton>
              </div>
            </div>
            {quoteError ? <AdminAlert tone="error" message={quoteError} /> : null}
            {quoteResult ? (
              <div style={{ marginTop: 16 }}>
                <AdminFacts
                  items={[
                    {
                      label: 'Amount',
                      value: formatAmount(quoteResult.amount, quoteResult.currency),
                      mono: true,
                    },
                    { label: 'Protection mode', value: textOrMissing(quoteResult.protectionMode) },
                    { label: 'Use escrow', value: quoteResult.useEscrow ? 'Yes' : 'No' },
                    {
                      label: 'Escrow fee',
                      value: formatAmount(quoteResult.escrowFeeAmount, quoteResult.currency),
                      mono: true,
                    },
                    {
                      label: 'Total payment',
                      value: formatAmount(quoteResult.totalPaymentAmount, quoteResult.currency),
                      mono: true,
                    },
                    {
                      label: 'Trust signals',
                      value: quoteResult.trustSignals?.length
                        ? quoteResult.trustSignals.join(', ')
                        : 'None returned',
                    },
                  ]}
                />
              </div>
            ) : null}
          </AdminPanel>

          <AdminPanel title="Escrow detail lookup" meta="Inspect an escrow record by ID or payment reference.">
            <div className="ln-form-grid">
              <AdminField label="Escrow ID or payment reference">
                <input
                  value={escrowLookupId}
                  onChange={(event) => setEscrowLookupId(event.target.value)}
                  style={adminInputStyle}
                  placeholder="escrow ID or reference"
                />
              </AdminField>
              <div>
                <AdminButton variant="primary" disabled={escrowDetailBusy} onClick={() => void lookupEscrowDetail()}>
                  {escrowDetailBusy ? 'Loading...' : 'Load escrow'}
                </AdminButton>
              </div>
            </div>
            {escrowDetailError ? <AdminAlert tone="error" message={escrowDetailError} /> : null}
            {escrowDetail ? (
              <div style={{ marginTop: 16 }}>
                <AdminFacts
                  items={[
                    { label: 'ID', value: textOrMissing(escrowDetail.id), mono: true },
                    {
                      label: 'Protected reference',
                      value: textOrMissing(escrowDetail.protectedReference),
                      mono: true,
                    },
                    { label: 'Status', value: textOrMissing(escrowDetail.status) },
                    {
                      label: 'Protection mode',
                      value: textOrMissing(escrowDetail.protectionMode),
                    },
                    {
                      label: 'Principal',
                      value: formatAmount(escrowDetail.principalAmount, escrowDetail.currency),
                      mono: true,
                    },
                    {
                      label: 'Total payment',
                      value: formatAmount(escrowDetail.totalPaymentAmount, escrowDetail.currency),
                      mono: true,
                    },
                    { label: 'Buyer', value: textOrMissing(escrowDetail.buyerId), mono: true },
                    { label: 'Recipient', value: textOrMissing(escrowDetail.recipientId), mono: true },
                    {
                      label: 'Entity',
                      value: `${textOrMissing(escrowDetail.entityType)} · ${textOrMissing(escrowDetail.entityId)}`,
                    },
                    {
                      label: 'Payment reference',
                      value: textOrMissing(escrowDetail.paymentReference),
                      mono: true,
                    },
                    { label: 'Created', value: formatWhen(escrowDetail.createdAt) },
                    { label: 'Updated', value: formatWhen(escrowDetail.updatedAt) },
                  ]}
                />
              </div>
            ) : null}
          </AdminPanel>
        </>
      )}

      <AdminConfirmDialog
        open={Boolean(confirmState)}
        title={confirmState?.title ?? ''}
        detail={confirmState?.detail ?? ''}
        confirmLabel={confirmState?.confirmLabel ?? 'Confirm'}
        destructive={confirmState?.destructive}
        onCancel={() => {
          const resolve = confirmState?.resolve;
          setConfirmState(undefined);
          resolve?.(false);
        }}
        onConfirm={() => {
          const resolve = confirmState?.resolve;
          setConfirmState(undefined);
          resolve?.(true);
        }}
      />
    </AdminPage>
  );
}

function hasMonitorRows(data: ProtectedTransactionMonitorData) {
  return Object.values(data).some((rows) => rows.length > 0);
}
