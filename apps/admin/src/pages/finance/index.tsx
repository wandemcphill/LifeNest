import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { PAYMENT_STATUSES } from '@lifenest/contracts';
import { useAdminAuth, type GuardedAdminPage } from '../../modules/auth/admin-auth';
import { adminApiForToken } from '../../lib/admin-api';
import {
  createPaymentReconciliationReport,
  creditFinanceWallet,
  fetchLedgerIntegrity,
  fetchLedgerReconciliation,
  getFinancePayout,
  getPaymentReconciliationReport,
  getWalletAccount,
  getWebhookIdempotencyStatus,
  getWebhookReceiptSummary,
  listFinancePayouts,
  listPaymentReconciliationReports,
  listPaymentTransactions,
  listWalletLedger,
  listWebhookReceipts,
  payoutTransitionsForStatus,
  settleFinancePayment,
  transitionFinancePayout,
  type LedgerIntegrityRecord,
  type LedgerReconciliationRecord,
} from '../../modules/finance/platform-revenue';
import { ReconciliationDetail } from '../../modules/reports/reconciliation-detail';
import {
  AdminAlert,
  AdminButton,
  AdminConfirmDialog,
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  AdminTabs,
  AdminToolbar,
  adminInputStyle,
  formatAmount,
  formatWhen,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';
import type {
  AdminWalletAccountDto,
  AdminWalletAccountType,
  AdminWalletLedgerEntryDto,
  AdminWalletPayoutDto,
  AdminWalletPayoutStatus,
  AdminWalletSettlementKind,
  AdminWalletSettlementPurpose,
  AdminWalletSettlementResultDto,
  AdminWebhookIdempotencyStatusDto,
  AdminWebhookReceiptDto,
  AdminWebhookReceiptSummaryDto,
  PaymentReconciliationReportDto,
  PaymentRefundAccountingDto,
  PaymentRefundDto,
  PaymentStatus,
  PaymentTransactionDto,
  UnresolvedRefundsResponseDto,
} from '../../types/admin-api';

const accountTypes: readonly AdminWalletAccountType[] = [
  'customer',
  'creator',
  'professional',
  'store',
  'storefront',
  'platform',
];

const settlementPurposes: readonly AdminWalletSettlementPurpose[] = [
  'order',
  'consultation',
  'subscription',
  'room_rental',
  'tip',
  'wallet_topup',
  'other',
];

type SectionResult<T> = { ok: true; data: T } | { ok: false; message: string };

interface FinanceSnapshot {
  payouts: SectionResult<AdminWalletPayoutDto[]>;
  integrity: SectionResult<LedgerIntegrityRecord>;
  reconciliation: SectionResult<LedgerReconciliationRecord>;
  reports: SectionResult<PaymentReconciliationReportDto[]>;
  unresolvedRefunds: SectionResult<UnresolvedRefundsResponseDto>;
  refunds: SectionResult<ReadonlyArray<PaymentRefundDto>>;
  transactions: SectionResult<PaymentTransactionDto[]>;
  webhookReceipts: SectionResult<AdminWebhookReceiptDto[]>;
  webhookSummary: SectionResult<AdminWebhookReceiptSummaryDto>;
}

const FinancePage: GuardedAdminPage = () => {
  const { authorizedRequest } = useAdminAuth();
  const [accountId, setAccountId] = useState('');
  const accountIdRef = useRef(accountId);
  accountIdRef.current = accountId;
  const [snapshot, setSnapshot] = useState<FinanceSnapshot>();
  const [allowNotFoundRetry, setAllowNotFoundRetry] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [busy, setBusy] = useState<string>();
  const [pendingConfirm, setPendingConfirm] = useState<{
    title: string;
    detail: string;
    confirmLabel: string;
    destructive?: boolean;
    run: () => Promise<void>;
  }>();
  const [selectedReportId, setSelectedReportId] = useState<string>();
  const [reportDetail, setReportDetail] = useState<PaymentReconciliationReportDto>();
  const [reportDetailError, setReportDetailError] = useState<string>();
  const [financeTab, setFinanceTab] = useState<'overview' | 'payments' | 'payouts' | 'refunds' | 'treasury'>('overview');
  const [settlement, setSettlement] = useState<AdminWalletSettlementResultDto>();
  const [settlementKind, setSettlementKind] = useState<AdminWalletSettlementKind>('payment');
  const [amount, setAmount] = useState('');
  const [recipientId, setRecipientId] = useState('');
  const [recipientType, setRecipientType] = useState<AdminWalletAccountType>('creator');
  const [reference, setReference] = useState('');
  const [currency, setCurrency] = useState('');
  const [purpose, setPurpose] = useState<'' | AdminWalletSettlementPurpose>('');
  const [subscriptionId, setSubscriptionId] = useState('');
  const [roomRentalId, setRoomRentalId] = useState('');
  const [transitionPayoutId, setTransitionPayoutId] = useState<string>();
  const [nextStatus, setNextStatus] = useState<AdminWalletPayoutStatus | ''>('');
  const [providerReference, setProviderReference] = useState('');
  const [failureReason, setFailureReason] = useState('');
  const [reportFrom, setReportFrom] = useState('');
  const [reportTo, setReportTo] = useState('');
  const [reportStatus, setReportStatus] = useState<'' | PaymentStatus>('');
  const [refundPaymentReference, setRefundPaymentReference] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundKey, setRefundKey] = useState(newRefundIdempotencyKey);
  const [refundResult, setRefundResult] = useState<PaymentRefundDto>();
  const [lookupRefundReference, setLookupRefundReference] = useState('');
  const [lookupAccountingReference, setLookupAccountingReference] = useState('');
  const [refundDetail, setRefundDetail] = useState<PaymentRefundDto>();
  const [refundAccounting, setRefundAccounting] = useState<PaymentRefundAccountingDto>();
  const [lookupPayoutReference, setLookupPayoutReference] = useState('');
  const [payoutDetail, setPayoutDetail] = useState<AdminWalletPayoutDto>();
  const [creditAccountId, setCreditAccountId] = useState('');
  const [creditAmount, setCreditAmount] = useState('');
  const [creditReason, setCreditReason] = useState('manual_credit');
  const [creditReference, setCreditReference] = useState('');
  const [creditEntry, setCreditEntry] = useState<AdminWalletLedgerEntryDto>();
  const [walletLookupId, setWalletLookupId] = useState('');
  const [walletLookupType, setWalletLookupType] = useState<AdminWalletAccountType>('customer');
  const [walletAccount, setWalletAccount] = useState<AdminWalletAccountDto>();
  const [walletLedger, setWalletLedger] = useState<AdminWalletLedgerEntryDto[]>();
  const [webhookProvider, setWebhookProvider] = useState('');
  const [webhookEventId, setWebhookEventId] = useState('');
  const [webhookIdempotency, setWebhookIdempotency] =
    useState<AdminWebhookIdempotencyStatusDto>();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);
    const scopedAccountId = accountIdRef.current.trim() || undefined;

    try {
      const next = await authorizedRequest((token) =>
        loadFinanceSnapshot(token, scopedAccountId),
      );
      setSnapshot(next);
    } catch (error) {
      setSnapshot(undefined);
      setLoadError(messageFromUnknown(error, 'Finance data could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  async function openReport(reportId: string) {
    setSelectedReportId(reportId);
    setReportDetail(undefined);
    setReportDetailError(undefined);
    setBusy(`report:${reportId}`);

    try {
      const detail = await authorizedRequest((token) => getPaymentReconciliationReport(token, reportId));
      setReportDetail(detail);
    } catch (error) {
      setReportDetailError(messageFromUnknown(error, 'Reconciliation report detail could not be loaded.'));
    } finally {
      setBusy(undefined);
    }
  }

  async function onInitiateRefund(event: FormEvent) {
    event.preventDefault();
    const paymentReference = refundPaymentReference.trim();
    if (!paymentReference) {
      setActionError('A payment reference is required before a refund can be requested.');
      return;
    }
    const amountText = refundAmount.trim();
    const amount = amountText ? Number(amountText) : undefined;
    if (amountText && !Number.isFinite(amount)) {
      setActionError('Refund amount must be a number.');
      return;
    }

    setPendingConfirm({
      title: 'Initiate payment refund?',
      detail: `Request a refund for payment reference ${paymentReference}${amount !== undefined ? ` (amount: ${amount})` : ' (full refundable amount)'}. This sends a refund mutation to the payments API.`,
      confirmLabel: 'Initiate refund',
      destructive: true,
      run: async () => {
        setBusy('initiate-refund');
        setActionError(undefined);
        setNotice(undefined);
        try {
          const created = await authorizedRequest((token) =>
            adminApiForToken(token).finance.initiateRefund({
              paymentReference,
              idempotencyKey: refundKey,
              ...(amount !== undefined ? { amount } : {}),
              ...(refundReason.trim() ? { reason: refundReason.trim() } : {}),
            }),
          );
          setRefundResult(created);
          setNotice(`Refund ${created.refundReference} is ${created.status}.`);
          setRefundKey(newRefundIdempotencyKey());
          await load();
        } catch (error) {
          setActionError(messageFromUnknown(error, 'Refund request failed.'));
        } finally {
          setBusy(undefined);
        }
      },
    });
  }

  async function onReconcile(refundReference: string, allowAuthoritativeNotFoundRetry: boolean) {
    setBusy(`reconcile:${refundReference}`);
    setActionError(undefined);
    try {
      await authorizedRequest((token) =>
        adminApiForToken(token).finance.reconcileRefund(refundReference, {
          allowAuthoritativeNotFoundRetry,
        }),
      );
      await load();
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Refund reconcile failed.'));
    } finally {
      setBusy(undefined);
    }
  }

  async function onLookupPayout(event: FormEvent) {
    event.preventDefault();
    const payoutIdOrReference = lookupPayoutReference.trim();
    if (!payoutIdOrReference) {
      setActionError('A payout id or reference is required before lookup.');
      return;
    }

    setBusy('lookup-payout');
    setActionError(undefined);
    setPayoutDetail(undefined);
    try {
      const detail = await authorizedRequest((token) =>
        getFinancePayout(token, payoutIdOrReference),
      );
      setPayoutDetail(detail);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Payout detail could not be loaded.'));
    } finally {
      setBusy(undefined);
    }
  }

  async function onLookupRefund(event: FormEvent) {
    event.preventDefault();
    const refundReference = lookupRefundReference.trim();
    if (!refundReference) {
      setActionError('A refund reference is required before lookup.');
      return;
    }

    setBusy('lookup-refund');
    setActionError(undefined);
    setRefundDetail(undefined);
    try {
      const detail = await authorizedRequest((token) =>
        adminApiForToken(token).finance.getRefund(refundReference),
      );
      if (!detail) {
        setActionError(`No refund was returned for ${refundReference}.`);
        return;
      }
      setRefundDetail(detail);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Refund detail could not be loaded.'));
    } finally {
      setBusy(undefined);
    }
  }

  async function onLookupAccounting(event: FormEvent) {
    event.preventDefault();
    const paymentReference = lookupAccountingReference.trim();
    if (!paymentReference) {
      setActionError('A payment reference is required before accounting lookup.');
      return;
    }

    setBusy('lookup-accounting');
    setActionError(undefined);
    setRefundAccounting(undefined);
    try {
      const accounting = await authorizedRequest((token) =>
        adminApiForToken(token).finance.getRefundAccounting(paymentReference),
      );
      if (!accounting) {
        setActionError(`No refund accounting was returned for ${paymentReference}.`);
        return;
      }
      setRefundAccounting(accounting);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Refund accounting could not be loaded.'));
    } finally {
      setBusy(undefined);
    }
  }

  async function onCreateReport() {
    setBusy('create-report');
    setActionError(undefined);
    setNotice(undefined);

    try {
      const created = await authorizedRequest((token) =>
        createPaymentReconciliationReport(token, {
          ...(reportStatus ? { status: reportStatus } : {}),
          ...(reportFrom.trim() ? { from: reportFrom.trim() } : {}),
          ...(reportTo.trim() ? { to: reportTo.trim() } : {}),
        }),
      );

      if (!created?.id) {
        throw new Error('Reconciliation report response did not include a report id.');
      }

      setNotice(`Payment reconciliation report ${created.id} was created.`);
      setSelectedReportId(created.id);
      setReportDetail(created);
      setReportDetailError(undefined);
      await load();
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Reconciliation report could not be created.'));
    } finally {
      setBusy(undefined);
    }
  }

  async function onSettle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsedAmount = Number(amount);

    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setActionError('Enter a settlement amount greater than zero.');
      return;
    }

    if (!recipientId.trim()) {
      setActionError('Recipient id is required.');
      return;
    }

    setPendingConfirm({
      title: 'Record treasury settlement?',
      detail: `Settle ${parsedAmount} ${currency.trim() || 'NGN'} (${settlementKind}) to ${recipientType} ${recipientId.trim()}. This writes authoritative ledger entries.`,
      confirmLabel: 'Record settlement',
      destructive: true,
      run: async () => {
        setBusy('settle');
        setActionError(undefined);
        setNotice(undefined);
        setSettlement(undefined);

        try {
          const result = await authorizedRequest((token) =>
            settleFinancePayment(token, settlementKind, {
              amount: parsedAmount,
              recipientId: recipientId.trim(),
              recipientType,
              ...(reference.trim() ? { reference: reference.trim() } : {}),
              ...(currency.trim() ? { currency: currency.trim() } : {}),
              ...(purpose ? { purpose } : {}),
              ...(subscriptionId.trim() ? { subscriptionId: subscriptionId.trim() } : {}),
              ...(roomRentalId.trim() ? { roomRentalId: roomRentalId.trim() } : {}),
            }),
          );
          setSettlement(result);
          setNotice(`Settlement ${result.reference} was recorded by the wallet API.`);
        } catch (error) {
          setActionError(messageFromUnknown(error, 'Settlement could not be recorded.'));
        } finally {
          setBusy(undefined);
        }
      },
    });
  }

  async function onCreditWallet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const account = creditAccountId.trim();
    const referenceValue = creditReference.trim();
    const parsedAmount = Number(creditAmount);

    if (!account) {
      setActionError('Account id is required for a manual wallet credit.');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setActionError('Enter a credit amount greater than zero.');
      return;
    }
    if (!referenceValue) {
      setActionError('A reference is required. The wallet API rejects credits without one.');
      return;
    }

    setPendingConfirm({
      title: 'Post manual wallet credit?',
      detail: `Credit ${parsedAmount} to wallet account ${account} with reference "${referenceValue}". This writes an irreversible ledger credit without moving external provider funds.`,
      confirmLabel: 'Post wallet credit',
      destructive: true,
      run: async () => {
        setBusy('credit');
        setActionError(undefined);
        setNotice(undefined);
        setCreditEntry(undefined);

        try {
          const entry = await authorizedRequest((token) =>
            creditFinanceWallet(token, account, {
              amount: parsedAmount,
              reference: referenceValue,
              ...(creditReason.trim() ? { reason: creditReason.trim() } : {}),
            }),
          );
          setCreditEntry(entry);
          setNotice(
            `Admin credit ${entry.id} was recorded on the ledger. No payment provider moved funds.`,
          );
        } catch (error) {
          setActionError(messageFromUnknown(error, 'Wallet credit could not be recorded.'));
        } finally {
          setBusy(undefined);
        }
      },
    });
  }

  async function onTransition(payout: AdminWalletPayoutDto) {
    if (!nextStatus) {
      setActionError('Choose a payout status.');
      return;
    }

    if (nextStatus === 'paid' && !providerReference.trim() && !payout.providerReference) {
      setActionError('Paid payout transitions require a provider reference.');
      return;
    }

    const targetStatus = nextStatus;
    setPendingConfirm({
      title: `Transition payout to "${targetStatus}"?`,
      detail: `Payout ${payout.id} will transition from ${payout.status} to ${targetStatus}. Confirm that ledger and provider settlement references are accurate.`,
      confirmLabel: `Mark ${targetStatus}`,
      destructive: targetStatus === 'failed' || targetStatus === 'cancelled' || targetStatus === 'paid',
      run: async () => {
        setBusy(`payout:${payout.id}`);
        setActionError(undefined);
        setNotice(undefined);

        try {
          const updated = await authorizedRequest((token) =>
            transitionFinancePayout(token, payout.id, {
              status: targetStatus,
              ...(providerReference.trim() ? { providerReference: providerReference.trim() } : {}),
              ...(failureReason.trim() ? { failureReason: failureReason.trim() } : {}),
            }),
          );

          if (!updated?.id) {
            throw new Error('Payout transition response did not include a payout.');
          }

          setSnapshot((current) => {
            if (!current?.payouts.ok) {
              return current;
            }

            return {
              ...current,
              payouts: {
                ok: true,
                data: current.payouts.data.map((item) => (item.id === updated.id ? updated : item)),
              },
            };
          });
          setNotice(`Payout ${updated.id} is now ${updated.status}.`);
          setTransitionPayoutId(undefined);
          setNextStatus('');
          setProviderReference('');
          setFailureReason('');
        } catch (error) {
          setActionError(messageFromUnknown(error, 'Payout transition failed.'));
        } finally {
          setBusy(undefined);
        }
      },
    });
  }

  async function onLookupWallet(event: FormEvent) {
    event.preventDefault();
    const account = walletLookupId.trim();
    if (!account) {
      setActionError('Account id is required to load a wallet and ledger.');
      return;
    }

    setBusy('wallet-lookup');
    setActionError(undefined);
    setNotice(undefined);
    setWalletAccount(undefined);
    setWalletLedger(undefined);

    try {
      const [accountResult, ledgerResult] = await Promise.all([
        authorizedRequest((token) => getWalletAccount(token, account, walletLookupType)),
        authorizedRequest((token) => listWalletLedger(token, account)),
      ]);
      setWalletAccount(accountResult);
      setWalletLedger(ledgerResult);
      setNotice(`Wallet ${accountResult.accountId} and ledger were loaded from the wallet API.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Wallet account or ledger could not be loaded.'));
    } finally {
      setBusy(undefined);
    }
  }

  async function onLookupWebhookIdempotency(event: FormEvent) {
    event.preventDefault();
    const provider = webhookProvider.trim();
    const eventId = webhookEventId.trim();
    if (!provider || !eventId) {
      setActionError('Provider and event id are required for webhook idempotency lookup.');
      return;
    }

    setBusy('webhook-idempotency');
    setActionError(undefined);
    setNotice(undefined);
    setWebhookIdempotency(undefined);

    try {
      const status = await authorizedRequest((token) =>
        getWebhookIdempotencyStatus(token, provider, eventId),
      );
      setWebhookIdempotency(status);
      setNotice(`Webhook idempotency status for ${provider}/${eventId} was loaded.`);
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Webhook idempotency status could not be loaded.'));
    } finally {
      setBusy(undefined);
    }
  }

  const payouts = snapshot?.payouts;
  const integrity = snapshot?.integrity;
  const reconciliation = snapshot?.reconciliation;
  const reports = snapshot?.reports;
  const unresolved = snapshot?.unresolvedRefunds;
  const refunds = snapshot?.refunds;
  const transactions = snapshot?.transactions;
  const webhookReceipts = snapshot?.webhookReceipts;
  const webhookSummary = snapshot?.webhookSummary;

  return (
    <AdminPage
      eyebrow="Wallet operations"
      title="Finance"
      description="Settlements, payout transitions, ledger checks, and payment reconciliation reports are loaded from Nest. This page does not calculate platform revenue."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {loadError ? <AdminAlert tone="error" message={loadError} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {notice ? <AdminAlert tone="success" message={notice} /> : null}

      <AdminTabs
        active={financeTab}
        onChange={setFinanceTab}
        tabs={[
          { id: 'overview', label: 'Ledger & Integrity' },
          { id: 'payments', label: 'Payments & Webhooks', count: transactions?.ok ? transactions.data.length : undefined },
          { id: 'payouts', label: 'Payouts', count: payouts?.ok ? payouts.data.length : undefined },
          { id: 'refunds', label: 'Refunds', count: refunds?.ok ? refunds.data.length : undefined },
          { id: 'treasury', label: 'Settlements & Reports', count: reports?.ok ? reports.data.length : undefined },
        ]}
      />

      {financeTab === 'overview' ? (
        <>
      <AdminPanel title="Account scope">
        <AdminField label="Account id">
          <input
            value={accountId}
            onChange={(event) => setAccountId(event.target.value)}
            placeholder="Leave blank to ask the API for the admin-scoped list"
            style={adminInputStyle}
          />
        </AdminField>
        <div style={{ marginTop: 12 }}>
          <AdminButton disabled={loading} onClick={() => void load()}>
            Apply account filter
          </AdminButton>
        </div>
      </AdminPanel>

      <AdminPanel title="Ledger integrity" meta="GET /wallets/ledger-integrity">
        {loading && !integrity ? <AdminState title="Loading ledger integrity" detail="Waiting for the wallet API." /> : null}
        {integrity && integrity.ok === false ? <AdminAlert tone="error" message={integrity.message} /> : null}
        {integrity?.ok ? (
          <AdminFacts
            items={[
              { label: 'Valid', value: textOrMissing(integrity.data.valid) },
              { label: 'Checked', value: formatWhen(integrity.data.checkedAt) },
              { label: 'Entries', value: textOrMissing(integrity.data.entryCount) },
              {
                label: 'Failures',
                value: Array.isArray(integrity.data.failures)
                  ? String(integrity.data.failures.length)
                  : 'Not provided',
              },
            ]}
          />
        ) : null}
        {integrity?.ok && integrity.data.failures?.length ? (
          <ul style={listStyle}>
            {integrity.data.failures.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
        ) : null}
      </AdminPanel>

      <AdminPanel title="Ledger reconciliation" meta="GET /wallets/ledger-reconciliation">
        {loading && !reconciliation ? (
          <AdminState title="Loading ledger reconciliation" detail="Waiting for the wallet API." />
        ) : null}
        {reconciliation && reconciliation.ok === false ? <AdminAlert tone="error" message={reconciliation.message} /> : null}
        {reconciliation?.ok ? (
          <AdminFacts
            items={[
              { label: 'Valid', value: textOrMissing(reconciliation.data.valid) },
              { label: 'Checked', value: formatWhen(reconciliation.data.checkedAt) },
              { label: 'Entries', value: textOrMissing(reconciliation.data.entryCount) },
              { label: 'Accounts', value: textOrMissing(reconciliation.data.accountCount) },
              { label: 'Mismatched accounts', value: textOrMissing(reconciliation.data.mismatchedAccountCount) },
              { label: 'Failures', value: textOrMissing(reconciliation.data.failureCount) },
            ]}
          />
        ) : null}
        {reconciliation?.ok && reconciliation.data.failures?.length ? (
          <ul style={listStyle}>
            {reconciliation.data.failures.map((failure) => (
              <li key={failure}>{failure}</li>
            ))}
          </ul>
        ) : null}
      </AdminPanel>
        </>
      ) : null}

      {financeTab === 'payments' ? (
        <>
      <AdminPanel title="Payment transactions" meta="GET /payments/transactions">
        {loading && !transactions ? (
          <AdminState title="Loading payment transactions" detail="Waiting for the payments API." />
        ) : null}
        {transactions && transactions.ok === false ? (
          <AdminAlert tone="error" message={transactions.message} />
        ) : null}
        {transactions?.ok && transactions.data.length === 0 ? (
          <AdminState
            title="No payment transactions returned"
            detail="The payments transaction list endpoint returned an empty list."
          />
        ) : null}
        {transactions?.ok
          ? transactions.data.map((transaction) => (
              <div key={transaction.id || transaction.reference} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Id', value: textOrMissing(transaction.id) },
                    { label: 'Reference', value: textOrMissing(transaction.reference) },
                    { label: 'Provider', value: textOrMissing(transaction.provider) },
                    { label: 'Status', value: textOrMissing(transaction.status) },
                    {
                      label: 'Amount',
                      value: formatAmount(transaction.amount, transaction.currency),
                    },
                    { label: 'Purpose', value: textOrMissing(transaction.purpose) },
                    { label: 'Updated', value: formatWhen(transaction.updatedAt) },
                  ]}
                />
              </div>
            ))
          : null}
      </AdminPanel>
        </>
      ) : null}

      {financeTab === 'overview' ? (
      <AdminPanel title="Wallet account and ledger" meta="GET /wallets/:accountId">
        <form onSubmit={(event) => void onLookupWallet(event)} style={formGridStyle}>
          <AdminField label="Account id">
            <input
              value={walletLookupId}
              onChange={(event) => setWalletLookupId(event.target.value)}
              style={adminInputStyle}
            />
          </AdminField>
          <AdminField label="Account type">
            <select
              value={walletLookupType}
              onChange={(event) =>
                setWalletLookupType(event.target.value as AdminWalletAccountType)
              }
              style={adminInputStyle}
            >
              {accountTypes.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </AdminField>
          <AdminButton disabled={busy === 'wallet-lookup'} type="submit">
            {busy === 'wallet-lookup' ? 'Loading…' : 'Load wallet and ledger'}
          </AdminButton>
        </form>
        {walletAccount ? (
          <AdminFacts
            items={[
              { label: 'Account', value: textOrMissing(walletAccount.accountId) },
              { label: 'Type', value: textOrMissing(walletAccount.accountType) },
              {
                label: 'Available',
                value: formatAmount(walletAccount.availableBalance, walletAccount.currency),
              },
              {
                label: 'Pending',
                value: formatAmount(walletAccount.pendingBalance, walletAccount.currency),
              },
            ]}
          />
        ) : null}
        {walletLedger ? (
          walletLedger.length === 0 ? (
            <AdminState title="No ledger entries" detail="The ledger endpoint returned an empty list." />
          ) : (
            walletLedger.map((entry) => (
              <div key={entry.id} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Entry', value: textOrMissing(entry.id) },
                    { label: 'Direction', value: textOrMissing(entry.direction) },
                    { label: 'Amount', value: formatAmount(entry.amount, entry.currency) },
                    { label: 'Reference', value: textOrMissing(entry.reference) },
                    { label: 'Reason', value: textOrMissing(entry.reason) },
                    { label: 'Balance after', value: textOrMissing(entry.balanceAfter) },
                    { label: 'Created', value: formatWhen(entry.createdAt) },
                  ]}
                />
              </div>
            ))
          )
        ) : null}
      </AdminPanel>
      ) : null}

      {financeTab === 'payments' ? (
      <AdminPanel title="Webhook receipts" meta="GET /payments/webhook-receipts">
        {loading && !webhookSummary ? (
          <AdminState title="Loading webhook receipts" detail="Waiting for the payments API." />
        ) : null}
        {webhookSummary && webhookSummary.ok === false ? (
          <AdminAlert tone="error" message={webhookSummary.message} />
        ) : null}
        {webhookSummary?.ok ? (
          <AdminFacts
            items={[
              { label: 'Generated', value: formatWhen(webhookSummary.data.generatedAt) },
              { label: 'Receipts', value: textOrMissing(webhookSummary.data.receiptCount) },
              { label: 'Duplicates', value: textOrMissing(webhookSummary.data.duplicateCount) },
              {
                label: 'Verified signatures',
                value: textOrMissing(webhookSummary.data.verifiedSignatureCount),
              },
              {
                label: 'Unverified signatures',
                value: textOrMissing(webhookSummary.data.unverifiedSignatureCount),
              },
              { label: 'Failed', value: textOrMissing(webhookSummary.data.failedCount) },
            ]}
          />
        ) : null}
        {webhookReceipts && webhookReceipts.ok === false ? (
          <AdminAlert tone="error" message={webhookReceipts.message} />
        ) : null}
        {webhookReceipts?.ok && webhookReceipts.data.length === 0 ? (
          <AdminState
            title="No webhook receipts returned"
            detail="The webhook receipt list endpoint returned an empty list."
          />
        ) : null}
        {webhookReceipts?.ok
          ? webhookReceipts.data.map((receipt) => (
              <div key={receipt.key || `${receipt.provider}-${receipt.eventId}`} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Key', value: textOrMissing(receipt.key) },
                    { label: 'Provider', value: textOrMissing(receipt.provider) },
                    { label: 'Event', value: textOrMissing(receipt.eventId) },
                    { label: 'Status', value: textOrMissing(receipt.processingStatus) },
                    { label: 'Duplicate', value: textOrMissing(receipt.duplicate) },
                    {
                      label: 'Signature verified',
                      value: textOrMissing(receipt.signatureVerified),
                    },
                    { label: 'Received', value: formatWhen(receipt.receivedAt) },
                    {
                      label: 'Transaction reference',
                      value: textOrMissing(receipt.transactionReference),
                    },
                  ]}
                />
              </div>
            ))
          : null}
        <form
          onSubmit={(event) => void onLookupWebhookIdempotency(event)}
          style={{ ...formGridStyle, marginTop: 16 }}
        >
          <AdminField label="Provider">
            <input
              value={webhookProvider}
              onChange={(event) => setWebhookProvider(event.target.value)}
              placeholder="paystack or korapay"
              style={adminInputStyle}
            />
          </AdminField>
          <AdminField label="Event id">
            <input
              value={webhookEventId}
              onChange={(event) => setWebhookEventId(event.target.value)}
              style={adminInputStyle}
            />
          </AdminField>
          <AdminButton disabled={busy === 'webhook-idempotency'} type="submit">
            {busy === 'webhook-idempotency' ? 'Looking up…' : 'Lookup idempotency'}
          </AdminButton>
        </form>
        {webhookIdempotency ? (
          <AdminFacts
            items={[
              { label: 'Provider', value: textOrMissing(webhookIdempotency.provider) },
              { label: 'Event', value: textOrMissing(webhookIdempotency.eventId) },
              { label: 'Key', value: textOrMissing(webhookIdempotency.key) },
              { label: 'Processed', value: textOrMissing(webhookIdempotency.processed) },
              {
                label: 'Duplicate ignored',
                value: textOrMissing(webhookIdempotency.duplicateWouldBeIgnored),
              },
              {
                label: 'Receipt',
                value: webhookIdempotency.receipt?.key
                  ? webhookIdempotency.receipt.key
                  : 'none returned',
              },
            ]}
          />
        ) : null}
      </AdminPanel>
      ) : null}

      {financeTab === 'treasury' ? (
        <>
      <AdminPanel title="Manual wallet credit" meta="POST /wallets/:accountId/credits">
        <p style={{ marginTop: 0, color: '#52525B', fontSize: 13 }}>
          Records an admin ledger credit only. This does not charge a card or call Paystack or Korapay.
        </p>
        <form onSubmit={onCreditWallet} style={{ display: 'grid', gap: 12 }}>
          <AdminField label="Account id">
            <input
              value={creditAccountId}
              onChange={(event) => setCreditAccountId(event.target.value)}
              style={adminInputStyle}
            />
          </AdminField>
          <AdminField label="Amount">
            <input
              value={creditAmount}
              onChange={(event) => setCreditAmount(event.target.value)}
              style={adminInputStyle}
            />
          </AdminField>
          <AdminField label="Reason">
            <input
              value={creditReason}
              onChange={(event) => setCreditReason(event.target.value)}
              style={adminInputStyle}
            />
          </AdminField>
          <AdminField label="Reference">
            <input
              value={creditReference}
              onChange={(event) => setCreditReference(event.target.value)}
              placeholder="Required idempotency reference"
              style={adminInputStyle}
            />
          </AdminField>
          <AdminButton type="submit" disabled={busy === 'credit'}>
            {busy === 'credit' ? 'Recording credit…' : 'Record credit'}
          </AdminButton>
        </form>
        {creditEntry ? (
          <AdminFacts
            items={[
              { label: 'Entry id', value: textOrMissing(creditEntry.id) },
              { label: 'Account', value: textOrMissing(creditEntry.accountId) },
              { label: 'Amount', value: formatAmount(creditEntry.amount, creditEntry.currency) },
              { label: 'Reference', value: textOrMissing(creditEntry.reference) },
              { label: 'Reason', value: textOrMissing(creditEntry.reason) },
              { label: 'Balance after', value: textOrMissing(creditEntry.balanceAfter) },
            ]}
          />
        ) : null}
      </AdminPanel>

      <AdminPanel title="Record a settlement" meta="POST /wallets/settlements">
        <form onSubmit={onSettle} style={{ display: 'grid', gap: 12 }}>
          <AdminToolbar>
            {(['payment', 'subscription', 'room_rental'] as const).map((kind) => (
              <AdminButton
                key={kind}
                tone={settlementKind === kind ? 'selected' : 'default'}
                onClick={() => setSettlementKind(kind)}
              >
                {kind.replace('_', ' ')}
              </AdminButton>
            ))}
          </AdminToolbar>
          <div style={formGridStyle}>
            <AdminField label="Amount">
              <input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" style={adminInputStyle} />
            </AdminField>
            <AdminField label="Recipient id">
              <input value={recipientId} onChange={(event) => setRecipientId(event.target.value)} style={adminInputStyle} />
            </AdminField>
            <AdminField label="Recipient type">
              <select
                value={recipientType}
                onChange={(event) => setRecipientType(event.target.value as AdminWalletAccountType)}
                style={adminInputStyle}
              >
                {accountTypes.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </select>
            </AdminField>
            <AdminField label="Reference">
              <input value={reference} onChange={(event) => setReference(event.target.value)} style={adminInputStyle} />
            </AdminField>
            <AdminField label="Currency">
              <input value={currency} onChange={(event) => setCurrency(event.target.value)} placeholder="API default if blank" style={adminInputStyle} />
            </AdminField>
            <AdminField label="Purpose">
              <select
                value={purpose}
                onChange={(event) => setPurpose(event.target.value as '' | AdminWalletSettlementPurpose)}
                style={adminInputStyle}
              >
                <option value="">Leave unset</option>
                {settlementPurposes.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </AdminField>
            {settlementKind === 'subscription' ? (
              <AdminField label="Subscription id">
                <input value={subscriptionId} onChange={(event) => setSubscriptionId(event.target.value)} style={adminInputStyle} />
              </AdminField>
            ) : null}
            {settlementKind === 'room_rental' ? (
              <AdminField label="Room rental id">
                <input value={roomRentalId} onChange={(event) => setRoomRentalId(event.target.value)} style={adminInputStyle} />
              </AdminField>
            ) : null}
          </div>
          <AdminButton type="submit" disabled={busy === 'settle'}>
            {busy === 'settle' ? 'Recording...' : 'Record settlement'}
          </AdminButton>
        </form>
        {settlement ? (
          <div style={{ marginTop: 14 }}>
            <AdminFacts
              items={[
                { label: 'Reference', value: textOrMissing(settlement.reference) },
                { label: 'Currency', value: textOrMissing(settlement.currency) },
                { label: 'Gross', value: formatAmount(settlement.grossAmount, settlement.currency) },
                { label: 'Platform fee', value: formatAmount(settlement.platformFee, settlement.currency) },
                { label: 'Recipient amount', value: formatAmount(settlement.creatorAmount, settlement.currency) },
              ]}
            />
          </div>
        ) : null}
      </AdminPanel>
        </>
      ) : null}

      {financeTab === 'payouts' ? (
      <AdminPanel
        title="Payouts"
        meta={payouts?.ok ? returnedLabel(payouts.data.length, 'payouts') : 'GET /wallets/payouts'}
      >
        <form onSubmit={(event) => void onLookupPayout(event)} style={{ ...formGridStyle, marginBottom: 16 }}>
          <AdminField label="Payout id or reference">
            <input
              value={lookupPayoutReference}
              onChange={(event) => setLookupPayoutReference(event.target.value)}
              style={adminInputStyle}
            />
          </AdminField>
          <AdminButton disabled={busy === 'lookup-payout'} type="submit">
            {busy === 'lookup-payout' ? 'Loading...' : 'Lookup payout'}
          </AdminButton>
        </form>
        {payoutDetail ? (
          <div style={{ marginBottom: 16 }}>
            <AdminFacts
              items={[
                { label: 'Payout', value: textOrMissing(payoutDetail.id) },
                { label: 'Reference', value: textOrMissing(payoutDetail.reference) },
                { label: 'Account', value: textOrMissing(payoutDetail.accountId) },
                { label: 'Type', value: textOrMissing(payoutDetail.accountType) },
                { label: 'Status', value: textOrMissing(payoutDetail.status) },
                { label: 'Amount', value: formatAmount(payoutDetail.amount, payoutDetail.currency) },
                { label: 'Provider', value: textOrMissing(payoutDetail.provider) },
                { label: 'Provider reference', value: textOrMissing(payoutDetail.providerReference) },
                { label: 'Requested', value: formatWhen(payoutDetail.requestedAt) },
                { label: 'Updated', value: formatWhen(payoutDetail.updatedAt) },
                {
                  label: 'History rows',
                  value: String(payoutDetail.history?.length ?? 0),
                },
              ]}
            />
            {(payoutDetail.history ?? []).map((entry, index) => (
              <div key={`${payoutDetail.id}-history-${index}`} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Status', value: textOrMissing(entry.status) },
                    { label: 'At', value: formatWhen(entry.at) },
                    { label: 'Provider reference', value: textOrMissing(entry.providerReference) },
                    { label: 'Failure', value: textOrMissing(entry.failureReason) },
                  ]}
                />
              </div>
            ))}
          </div>
        ) : null}
        {loading && !payouts ? <AdminState title="Loading payouts" detail="Waiting for the wallet API." /> : null}
        {payouts && payouts.ok === false ? <AdminAlert tone="error" message={payouts.message} /> : null}
        {payouts?.ok && payouts.data.length === 0 ? (
          <AdminState title="No payouts returned" detail="The payout list endpoint returned an empty list." />
        ) : null}
        {payouts?.ok
          ? payouts.data.map((payout) => {
              const transitions = payoutTransitionsForStatus(payout.status);
              const open = transitionPayoutId === payout.id;

              return (
                <div key={payout.id} style={nestedCardStyle}>
                  <AdminFacts
                    items={[
                      { label: 'Payout', value: textOrMissing(payout.id) },
                      { label: 'Reference', value: textOrMissing(payout.reference) },
                      { label: 'Account', value: textOrMissing(payout.accountId) },
                      { label: 'Type', value: textOrMissing(payout.accountType) },
                      { label: 'Status', value: textOrMissing(payout.status) },
                      { label: 'Amount', value: formatAmount(payout.amount, payout.currency) },
                      { label: 'Updated', value: formatWhen(payout.updatedAt) },
                      { label: 'Provider reference', value: textOrMissing(payout.providerReference) },
                    ]}
                  />
                  <div style={{ marginTop: 12 }}>
                    {transitions.length === 0 ? (
                      <span style={{ color: '#647067', fontSize: 13 }}>
                        No further transition is available from {textOrMissing(payout.status)}.
                      </span>
                    ) : (
                      <AdminButton
                        onClick={() => {
                          setTransitionPayoutId(open ? undefined : payout.id);
                          setNextStatus('');
                          setProviderReference('');
                          setFailureReason('');
                        }}
                      >
                        {open ? 'Close transition' : 'Transition payout'}
                      </AdminButton>
                    )}
                  </div>
                  {open ? (
                    <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
                      <AdminField label="Next status">
                        <select
                          value={nextStatus}
                          onChange={(event) => setNextStatus(event.target.value as AdminWalletPayoutStatus | '')}
                          style={adminInputStyle}
                        >
                          <option value="">Choose status</option>
                          {transitions.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>
                      </AdminField>
                      <AdminField label="Provider reference">
                        <input
                          value={providerReference}
                          onChange={(event) => setProviderReference(event.target.value)}
                          style={adminInputStyle}
                        />
                      </AdminField>
                      <AdminField label="Failure reason">
                        <input
                          value={failureReason}
                          onChange={(event) => setFailureReason(event.target.value)}
                          style={adminInputStyle}
                        />
                      </AdminField>
                      <AdminButton disabled={busy === `payout:${payout.id}`} onClick={() => void onTransition(payout)}>
                        {busy === `payout:${payout.id}` ? 'Updating...' : 'Apply transition'}
                      </AdminButton>
                    </div>
                  ) : null}
                </div>
              );
            })
          : null}
      </AdminPanel>
      ) : null}

      {financeTab === 'refunds' ? (
        <>
      <AdminPanel
        title="Refunds"
        meta={refunds?.ok ? returnedLabel(refunds.data.length, 'refunds') : 'GET /payments/refunds'}
      >
        {loading && !refunds ? <AdminState title="Loading refunds" detail="Waiting for the refunds API." /> : null}
        {refunds && refunds.ok === false ? <AdminAlert tone="error" message={refunds.message} /> : null}
        {refunds?.ok && refunds.data.length === 0 ? (
          <AdminState title="No refunds returned" detail="The refund list endpoint returned an empty list." />
        ) : null}
        {refunds?.ok
          ? refunds.data.map((refund) => (
              <div key={refund.refundReference} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Refund', value: textOrMissing(refund.refundReference) },
                    { label: 'Payment', value: textOrMissing(refund.paymentReference) },
                    { label: 'Status', value: textOrMissing(refund.status) },
                    { label: 'Amount', value: formatAmount(refund.amount, refund.currency) },
                    { label: 'Updated', value: formatWhen(refund.updatedAt) },
                  ]}
                />
              </div>
            ))
          : null}

        <form onSubmit={(event) => void onLookupRefund(event)} style={{ ...formGridStyle, marginTop: 16 }}>
          <AdminField label="Refund reference">
            <input
              value={lookupRefundReference}
              onChange={(event) => setLookupRefundReference(event.target.value)}
              style={adminInputStyle}
            />
          </AdminField>
          <AdminButton disabled={busy === 'lookup-refund'} type="submit">
            {busy === 'lookup-refund' ? 'Loading...' : 'Lookup refund'}
          </AdminButton>
        </form>
        {refundDetail ? (
          <div style={{ marginTop: 12 }}>
            <AdminFacts
              items={[
                { label: 'Refund', value: textOrMissing(refundDetail.refundReference) },
                { label: 'Payment', value: textOrMissing(refundDetail.paymentReference) },
                { label: 'Status', value: textOrMissing(refundDetail.status) },
                { label: 'Amount', value: formatAmount(refundDetail.amount, refundDetail.currency) },
                { label: 'Provider', value: textOrMissing(refundDetail.provider) },
                { label: 'Failure', value: textOrMissing(refundDetail.failureReason) },
              ]}
            />
          </div>
        ) : null}

        <form onSubmit={(event) => void onLookupAccounting(event)} style={{ ...formGridStyle, marginTop: 16 }}>
          <AdminField label="Payment reference for accounting">
            <input
              value={lookupAccountingReference}
              onChange={(event) => setLookupAccountingReference(event.target.value)}
              style={adminInputStyle}
            />
          </AdminField>
          <AdminButton disabled={busy === 'lookup-accounting'} type="submit">
            {busy === 'lookup-accounting' ? 'Loading...' : 'Lookup refund accounting'}
          </AdminButton>
        </form>
        {refundAccounting ? (
          <div style={{ marginTop: 12 }}>
            <AdminFacts
              items={[
                { label: 'Payment', value: textOrMissing(refundAccounting.paymentReference) },
                {
                  label: 'Payment amount',
                  value: formatAmount(refundAccounting.paymentAmount, refundAccounting.currency),
                },
                {
                  label: 'Committed',
                  value: formatAmount(refundAccounting.committedAmount, refundAccounting.currency),
                },
                {
                  label: 'Succeeded',
                  value: formatAmount(refundAccounting.succeededAmount, refundAccounting.currency),
                },
                {
                  label: 'Pending',
                  value: formatAmount(refundAccounting.pendingAmount, refundAccounting.currency),
                },
                {
                  label: 'Remaining',
                  value: formatAmount(refundAccounting.remainingAmount, refundAccounting.currency),
                },
                { label: 'Refund rows', value: String(refundAccounting.refunds.length) },
              ]}
            />
            {refundAccounting.refunds.map((refund) => (
              <div key={`accounting-${refund.refundReference}`} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Refund', value: textOrMissing(refund.refundReference) },
                    { label: 'Status', value: textOrMissing(refund.status) },
                    { label: 'Amount', value: formatAmount(refund.amount, refund.currency) },
                  ]}
                />
              </div>
            ))}
          </div>
        ) : null}
      </AdminPanel>

      <AdminPanel
        title="Request a refund"
        meta="POST /payments/refunds"
      >
        <form onSubmit={(event) => void onInitiateRefund(event)} style={formGridStyle}>
          <AdminField label="Payment reference">
            <input
              value={refundPaymentReference}
              onChange={(event) => setRefundPaymentReference(event.target.value)}
              style={adminInputStyle}
              required
            />
          </AdminField>
          <AdminField label="Amount">
            <input
              value={refundAmount}
              onChange={(event) => setRefundAmount(event.target.value)}
              style={adminInputStyle}
              inputMode="decimal"
            />
          </AdminField>
          <AdminField label="Reason">
            <input
              value={refundReason}
              onChange={(event) => setRefundReason(event.target.value)}
              style={adminInputStyle}
            />
          </AdminField>
          <AdminButton disabled={busy === 'initiate-refund'} type="submit">
            {busy === 'initiate-refund' ? 'Requesting...' : 'Request refund'}
          </AdminButton>
        </form>
        {refundResult ? (
          <AdminFacts
            items={[
              { label: 'Refund', value: refundResult.refundReference },
              { label: 'Payment', value: refundResult.paymentReference },
              { label: 'Status', value: refundResult.status },
              { label: 'Amount', value: formatAmount(refundResult.amount, refundResult.currency) },
            ]}
          />
        ) : null}
      </AdminPanel>

      <AdminPanel
        title="Unresolved refunds"
        meta="GET /payments/refunds/unresolved"
      >
        {loading && !unresolved ? <AdminState title="Loading unresolved refunds" detail="Waiting for the refunds API." /> : null}
        {unresolved && unresolved.ok === false ? <AdminAlert tone="error" message={unresolved.message} /> : null}
        {unresolved?.ok ? (
          <>
            <AdminFacts
              items={[
                { label: 'Refunds', value: String(unresolved.data.refunds.length) },
                { label: 'Reconciliation cases', value: String(unresolved.data.reconciliationCases.length) },
              ]}
            />
            {unresolved.data.refunds.length === 0 && unresolved.data.reconciliationCases.length === 0 ? (
              <AdminState title="No unresolved refunds" detail="Open refunds and reconciliation cases will appear here." />
            ) : null}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 12, fontSize: 13, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={allowNotFoundRetry}
                onChange={(event) => setAllowNotFoundRetry(event.target.checked)}
              />
              Allow authoritative not-found retry on reconciliation lookup
            </label>
            {unresolved.data.refunds.map((refund) => (
              <div key={refund.refundReference} style={{ marginTop: 12 }}>
                <AdminFacts
                  items={[
                    { label: 'Refund', value: refund.refundReference },
                    { label: 'Payment', value: refund.paymentReference },
                    { label: 'Status', value: refund.status },
                    { label: 'Amount', value: formatAmount(refund.amount, refund.currency) },
                  ]}
                />
                <AdminButton
                  disabled={busy === `reconcile:${refund.refundReference}`}
                  onClick={() => void onReconcile(refund.refundReference, allowNotFoundRetry)}
                >
                  {busy === `reconcile:${refund.refundReference}` ? 'Reconciling...' : 'Reconcile lookup'}
                </AdminButton>
              </div>
            ))}
            {unresolved.data.reconciliationCases.map((item) => (
              <AdminFacts
                key={item.id}
                items={[
                  { label: 'Case', value: item.id },
                  { label: 'Refund', value: item.refundReference },
                  { label: 'Classification', value: item.classification },
                  { label: 'Previous', value: textOrMissing(item.previousStatus) },
                  { label: 'Incoming', value: textOrMissing(item.incomingStatus) },
                ]}
              />
            ))}
          </>
        ) : null}
      </AdminPanel>
        </>
      ) : null}

      {financeTab === 'treasury' ? (
      <AdminPanel
        title="Payment reconciliation reports"
        meta={reports?.ok ? returnedLabel(reports.data.length, 'reports') : 'GET /payments/reconciliation-reports'}
      >
        <div style={{ ...formGridStyle, marginBottom: 12 }}>
          <AdminField label="From">
            <input value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} style={adminInputStyle} />
          </AdminField>
          <AdminField label="To">
            <input value={reportTo} onChange={(event) => setReportTo(event.target.value)} style={adminInputStyle} />
          </AdminField>
          <AdminField label="Status">
            <select
              value={reportStatus}
              onChange={(event) => setReportStatus(event.target.value as '' | PaymentStatus)}
              style={adminInputStyle}
            >
              <option value="">Leave unset</option>
              {PAYMENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </AdminField>
        </div>
        <AdminButton disabled={busy === 'create-report'} onClick={() => void onCreateReport()}>
          {busy === 'create-report' ? 'Creating...' : 'Create reconciliation report'}
        </AdminButton>
        {loading && !reports ? <AdminState title="Loading reports" detail="Waiting for the payments API." /> : null}
        {reports && reports.ok === false ? <AdminAlert tone="error" message={reports.message} /> : null}
        {reports?.ok && reports.data.length === 0 ? (
          <AdminState title="No reconciliation reports returned" detail="Create a report to ask the payments API for a new one." />
        ) : null}
        {reports?.ok ? (
          <AdminToolbar>
            {reports.data.map((report) => (
              <AdminButton
                key={report.id}
                tone={selectedReportId === report.id ? 'selected' : 'default'}
                onClick={() => void openReport(report.id)}
              >
                {report.id}
              </AdminButton>
            ))}
          </AdminToolbar>
        ) : null}
        {reportDetailError ? <AdminAlert tone="error" message={reportDetailError} /> : null}
        {busy?.startsWith('report:') ? <AdminState title="Loading report detail" detail="Reading the reconciliation report endpoint." /> : null}
        {reportDetail ? <ReconciliationDetail report={reportDetail} /> : null}
      </AdminPanel>
      ) : null}

      <AdminConfirmDialog
        open={Boolean(pendingConfirm)}
        title={pendingConfirm?.title ?? ''}
        detail={pendingConfirm?.detail ?? ''}
        confirmLabel={pendingConfirm?.confirmLabel ?? 'Confirm'}
        destructive={pendingConfirm?.destructive}
        busy={Boolean(busy)}
        onCancel={() => setPendingConfirm(undefined)}
        onConfirm={() => {
          const action = pendingConfirm?.run;
          setPendingConfirm(undefined);
          if (action) {
            void action();
          }
        }}
      />
    </AdminPage>
  );
};

FinancePage.requiredRoles = ['admin'];

export default FinancePage;

async function loadFinanceSnapshot(token: string, accountId?: string): Promise<FinanceSnapshot> {
  const [
    payouts,
    integrity,
    reconciliation,
    reports,
    unresolvedRefunds,
    refunds,
    transactions,
    webhookReceipts,
    webhookSummary,
  ] = await Promise.all([
    capture(() => listFinancePayouts(token, accountId)),
    capture(() => fetchLedgerIntegrity(token)),
    capture(() => fetchLedgerReconciliation(token, accountId)),
    capture(() => listPaymentReconciliationReports(token)),
    capture(() => adminApiForToken(token).finance.listUnresolvedRefunds()),
    capture(() => adminApiForToken(token).finance.listRefunds()),
    capture(() => listPaymentTransactions(token)),
    capture(() => listWebhookReceipts(token)),
    capture(() => getWebhookReceiptSummary(token)),
  ]);

  return {
    payouts,
    integrity,
    reconciliation,
    reports,
    unresolvedRefunds,
    refunds,
    transactions,
    webhookReceipts,
    webhookSummary,
  };
}

async function capture<T>(work: () => Promise<T>): Promise<SectionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (isUnauthorized(error)) {
      throw error;
    }

    return { ok: false, message: messageFromUnknown(error, 'Request failed.') };
  }
}

function isUnauthorized(error: unknown) {
  return Boolean(
    error &&
      typeof error === 'object' &&
      'status' in error &&
      (error as { status?: number }).status === 401,
  );
}

function newRefundIdempotencyKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `refund-${Date.now()}`;
}

const formGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 12,
};

const nestedCardStyle = {
  marginTop: 12,
  padding: 12,
  border: '1px solid #E1E5DD',
  borderRadius: 8,
  background: '#FBFCFA',
};

const listStyle = {
  margin: '12px 0 0',
  paddingLeft: 18,
  color: '#991B1B',
  fontSize: 13,
  lineHeight: 1.5,
};
