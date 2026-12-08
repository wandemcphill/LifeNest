import { requireAdminApiList } from '../../lib/admin-api';
import type {
  AdminPaymentTransactionListQuery,
  AdminReconciliationReportDto,
  AdminReconciliationReportInputDto,
  AdminWalletAccountDto,
  AdminWalletCreditInputDto,
  AdminWalletLedgerEntryDto,
  AdminWalletLedgerIntegrityDto,
  AdminWalletLedgerReconciliationDto,
  AdminWalletPayoutDto,
  AdminWalletPayoutStatus,
  AdminWalletPayoutTransitionInputDto,
  AdminWalletSettlementInputDto,
  AdminWalletSettlementKind,
  AdminWebhookIdempotencyStatusDto,
  AdminWebhookReceiptDto,
  AdminWebhookReceiptSummaryDto,
  PaymentReconciliationInputDto,
  PaymentReconciliationReportDto,
  PaymentTransactionDto,
} from '../../types/admin-api';
import { callAdminApi } from '../auth/admin-api-session';

const payoutTransitionsByStatus: Record<string, readonly AdminWalletPayoutStatus[]> = {
  requested: ['approved', 'processing', 'failed', 'cancelled'],
  approved: ['processing', 'failed', 'cancelled'],
  processing: ['paid', 'failed', 'cancelled'],
  paid: [],
  failed: [],
  cancelled: [],
};

export function payoutTransitionsForStatus(status: string | undefined) {
  if (!status) {
    return [];
  }

  return payoutTransitionsByStatus[status] ?? [];
}

export function listFinancePayouts(token: string, accountId?: string) {
  return callAdminApi(token, async (api) => {
    const payouts = await api.finance.listPayouts(accountId ? { accountId } : {});
    return requireAdminApiList<AdminWalletPayoutDto>(payouts, 'Payout list');
  });
}

export function getFinancePayout(token: string, payoutIdOrReference: string) {
  return callAdminApi(token, async (api) => {
    const payout = await api.finance.getPayout(payoutIdOrReference);
    if (!payout?.id) {
      throw new Error('Payout detail response did not include a payout id.');
    }
    return payout;
  });
}

export function transitionFinancePayout(
  token: string,
  payoutId: string,
  input: AdminWalletPayoutTransitionInputDto,
) {
  return callAdminApi(token, (api) => api.finance.transitionPayout(payoutId, input));
}

export function settleFinancePayment(
  token: string,
  kind: AdminWalletSettlementKind,
  input: AdminWalletSettlementInputDto,
) {
  return callAdminApi(token, (api) => {
    switch (kind) {
      case 'subscription':
        return api.finance.settleSubscription(input);
      case 'room_rental':
        return api.finance.settleRoomRental(input);
      case 'payment':
        return api.finance.settlePayment(input);
      default:
        throw new Error(`Unsupported settlement kind: ${kind}`);
    }
  });
}

export function creditFinanceWallet(
  token: string,
  accountId: string,
  input: AdminWalletCreditInputDto,
) {
  return callAdminApi(token, async (api) => {
    const entry = await api.finance.creditWallet(accountId, input);
    if (!entry?.id) {
      throw new Error('Wallet credit response did not include a ledger entry id.');
    }
    return entry as AdminWalletLedgerEntryDto;
  });
}

export function listPaymentTransactions(
  token: string,
  query: AdminPaymentTransactionListQuery = {},
) {
  return callAdminApi(token, async (api) => {
    const rows = await api.finance.listPaymentTransactions(query);
    return requireAdminApiList<PaymentTransactionDto>(rows, 'Payment transaction list');
  });
}

export function getWalletAccount(token: string, accountId: string, accountType?: string) {
  return callAdminApi(token, async (api) => {
    const wallet = await api.finance.getWalletAccount(accountId, accountType);
    if (!wallet?.accountId) {
      throw new Error('Wallet account response did not include an account id.');
    }
    return wallet as AdminWalletAccountDto;
  });
}

export function listWalletLedger(token: string, accountId: string) {
  return callAdminApi(token, async (api) => {
    const entries = await api.finance.listWalletLedger(accountId);
    return requireAdminApiList<AdminWalletLedgerEntryDto>(entries, 'Wallet ledger');
  });
}

export function listWebhookReceipts(token: string, provider?: string) {
  return callAdminApi(token, async (api) => {
    const receipts = await api.finance.listWebhookReceipts(
      provider ? { provider } : {},
    );
    return requireAdminApiList<AdminWebhookReceiptDto>(receipts, 'Webhook receipt list');
  });
}

export function getWebhookReceiptSummary(token: string, provider?: string) {
  return callAdminApi(token, async (api) => {
    return api.finance.getWebhookReceiptSummary(provider ? { provider } : {}) as Promise<AdminWebhookReceiptSummaryDto>;
  });
}

export function getWebhookIdempotencyStatus(
  token: string,
  provider: string,
  eventId: string,
) {
  return callAdminApi(token, async (api) => {
    return api.finance.getWebhookIdempotencyStatus(
      provider,
      eventId,
    ) as Promise<AdminWebhookIdempotencyStatusDto>;
  });
}

export function fetchLedgerIntegrity(token: string) {
  return callAdminApi(token, (api) => api.finance.ledgerIntegrity());
}

export function fetchLedgerReconciliation(token: string, accountId?: string) {
  return callAdminApi(token, (api) =>
    api.finance.ledgerReconciliation(accountId ? { accountId } : {}),
  );
}

export function listPaymentReconciliationReports(token: string) {
  return callAdminApi(token, async (api) => {
    const reports = await api.finance.listPaymentReconciliationReports();
    return requireAdminApiList<PaymentReconciliationReportDto>(reports, 'Payment reconciliation report list');
  });
}

export function getPaymentReconciliationReport(token: string, reportId: string) {
  return callAdminApi(token, async (api) => {
    const report = await api.finance.getPaymentReconciliationReport(reportId);
    return requireReport(report, 'Payment reconciliation report');
  });
}

export function createPaymentReconciliationReport(
  token: string,
  input: PaymentReconciliationInputDto = {},
) {
  return callAdminApi(token, (api) => api.finance.createPaymentReconciliationReport(input));
}

export function listEscrowReconciliationReports(token: string) {
  return callAdminApi(token, async (api) => {
    const reports = await api.reports.listEscrowReconciliationReports();
    return requireAdminApiList<AdminReconciliationReportDto>(reports, 'Escrow reconciliation report list');
  });
}

export function getEscrowReconciliationReport(token: string, reportId: string) {
  return callAdminApi(token, async (api) => {
    const report = await api.reports.getEscrowReconciliationReport(reportId);
    return requireReport(report, 'Escrow reconciliation report');
  });
}

export function createEscrowReconciliationReport(
  token: string,
  input: AdminReconciliationReportInputDto = {},
) {
  return callAdminApi(token, (api) => api.reports.createEscrowReconciliationReport(input));
}

export type LedgerIntegrityRecord = AdminWalletLedgerIntegrityDto;
export type LedgerReconciliationRecord = AdminWalletLedgerReconciliationDto;

function requireReport<T>(report: T | null | undefined, label: string): T {
  if (!report || typeof report !== 'object') {
    throw new Error(`${label} was not found.`);
  }

  return report;
}
