import { useCallback, useEffect, useState } from 'react';
import { ESCROW_TRANSACTION_STATUSES, PAYMENT_STATUSES } from '@lifenest/contracts';
import { useAdminAuth } from '../../modules/auth/admin-auth';
import { ReconciliationDetail } from '../../modules/reports/reconciliation-detail';
import {
  createEscrowReconciliationReport,
  createPaymentReconciliationReport,
  getEscrowReconciliationReport,
  getPaymentReconciliationReport,
  listEscrowReconciliationReports,
  listMemberReports,
  listPaymentReconciliationReports,
  listRoomMemberReports,
  type EscrowReportRecord,
  type MemberReportRecord,
  type PaymentReportRecord,
  type RoomMemberReportRecord,
} from '../../modules/reports/reports.service';
import {
  AdminAlert,
  AdminButton,
  AdminFacts,
  AdminField,
  AdminPage,
  AdminPanel,
  AdminState,
  AdminTabs,
  AdminToolbar,
  CopyableId,
  StatusBadge,
  adminInputStyle,
  formatWhen,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';
import type { EscrowTransactionStatus, PaymentStatus } from '../../types/admin-api';

type SectionResult<T> = { ok: true; data: T } | { ok: false; message: string };
type ReportsTab = 'member_reports' | 'payment_recon' | 'escrow_recon';

export default function ReportsPage() {
  const { authorizedRequest, session } = useAdminAuth();
  const isAdmin = session?.user.role === 'admin';
  const [tab, setTab] = useState<ReportsTab>('member_reports');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>();
  const [members, setMembers] = useState<SectionResult<MemberReportRecord[]>>();
  const [paymentReports, setPaymentReports] = useState<SectionResult<PaymentReportRecord[]>>();
  const [escrowReports, setEscrowReports] = useState<SectionResult<EscrowReportRecord[]>>();
  const [roomId, setRoomId] = useState('');
  const [roomReports, setRoomReports] = useState<SectionResult<RoomMemberReportRecord[]>>();
  const [roomLoading, setRoomLoading] = useState(false);
  const [selectedPaymentId, setSelectedPaymentId] = useState<string>();
  const [paymentDetail, setPaymentDetail] = useState<PaymentReportRecord>();
  const [paymentDetailError, setPaymentDetailError] = useState<string>();
  const [selectedEscrowId, setSelectedEscrowId] = useState<string>();
  const [escrowDetail, setEscrowDetail] = useState<EscrowReportRecord>();
  const [escrowDetailError, setEscrowDetailError] = useState<string>();
  const [paymentStatus, setPaymentStatus] = useState<'' | PaymentStatus>('');
  const [escrowStatus, setEscrowStatus] = useState<'' | EscrowTransactionStatus>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState<string>();
  const [actionError, setActionError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(undefined);

    try {
      const next = await authorizedRequest(async (token) => {
        const [memberResult, escrowResult, paymentResult] = await Promise.all([
          capture(() => listMemberReports(token)),
          capture(() => listEscrowReconciliationReports(token)),
          isAdmin
            ? capture(() => listPaymentReconciliationReports(token))
            : Promise.resolve<SectionResult<PaymentReportRecord[]>>({
                ok: false,
                message: 'Payment reconciliation reports require an admin role.',
              }),
        ]);
        return { memberResult, escrowResult, paymentResult };
      });
      setMembers(next.memberResult);
      setEscrowReports(next.escrowResult);
      setPaymentReports(next.paymentResult);
    } catch (error) {
      setMembers(undefined);
      setEscrowReports(undefined);
      setPaymentReports(undefined);
      setLoadError(messageFromUnknown(error, 'Reports could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [authorizedRequest, isAdmin]);

  useEffect(() => {
    void load();
  }, [load]);

  async function loadRoomReports() {
    const id = roomId.trim();

    if (!id) {
      setActionError('Enter a room id to load room member reports.');
      return;
    }

    setRoomLoading(true);
    setRoomReports(undefined);
    setActionError(undefined);

    try {
      const next = await authorizedRequest((token) => listRoomMemberReports(token, id));
      setRoomReports({ ok: true, data: next });
    } catch (error) {
      setRoomReports({
        ok: false,
        message: messageFromUnknown(error, 'Room reports could not be loaded.'),
      });
    } finally {
      setRoomLoading(false);
    }
  }

  async function openPaymentReport(reportId: string) {
    setSelectedPaymentId(reportId);
    setPaymentDetail(undefined);
    setPaymentDetailError(undefined);
    setBusy(`payment:${reportId}`);

    try {
      const detail = await authorizedRequest((token) => getPaymentReconciliationReport(token, reportId));
      setPaymentDetail(detail);
    } catch (error) {
      setPaymentDetailError(messageFromUnknown(error, 'Payment report detail could not be loaded.'));
    } finally {
      setBusy(undefined);
    }
  }

  async function openEscrowReport(reportId: string) {
    if (!reportId) {
      setEscrowDetailError('This escrow report did not include an id.');
      return;
    }

    setSelectedEscrowId(reportId);
    setEscrowDetail(undefined);
    setEscrowDetailError(undefined);
    setBusy(`escrow:${reportId}`);

    try {
      const detail = await authorizedRequest((token) => getEscrowReconciliationReport(token, reportId));
      setEscrowDetail(detail);
    } catch (error) {
      setEscrowDetailError(messageFromUnknown(error, 'Escrow report detail could not be loaded.'));
    } finally {
      setBusy(undefined);
    }
  }

  async function createPaymentReport() {
    setBusy('create-payment');
    setActionError(undefined);
    setNotice(undefined);

    try {
      const created = await authorizedRequest((token) =>
        createPaymentReconciliationReport(token, {
          ...(paymentStatus ? { status: paymentStatus } : {}),
          ...(from.trim() ? { from: from.trim() } : {}),
          ...(to.trim() ? { to: to.trim() } : {}),
        }),
      );

      if (!created?.id) {
        throw new Error('Payment reconciliation response did not include a report id.');
      }

      setPaymentDetail(created);
      setSelectedPaymentId(created.id);
      setPaymentDetailError(undefined);
      setNotice(`Payment reconciliation report ${created.id} was created.`);
      await load();
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Payment reconciliation report could not be created.'));
    } finally {
      setBusy(undefined);
    }
  }

  async function createEscrowReport() {
    setBusy('create-escrow');
    setActionError(undefined);
    setNotice(undefined);

    try {
      const created = await authorizedRequest((token) =>
        createEscrowReconciliationReport(token, {
          ...(escrowStatus ? { status: escrowStatus } : {}),
          ...(from.trim() ? { from: from.trim() } : {}),
          ...(to.trim() ? { to: to.trim() } : {}),
        }),
      );

      if (!created?.id) {
        throw new Error('Escrow reconciliation response did not include a report id.');
      }

      setEscrowDetail(created);
      setSelectedEscrowId(created.id);
      setEscrowDetailError(undefined);
      setNotice(`Escrow reconciliation report ${created.id} was created.`);
      await load();
    } catch (error) {
      setActionError(messageFromUnknown(error, 'Escrow reconciliation report could not be created.'));
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <AdminPage
      eyebrow="Trust & Reconciliation"
      title="Reports & Reconciliation"
      description="Inspect member and live-room abuse reports, or generate and audit payment and TrustCore escrow reconciliation reports."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {loadError ? <AdminAlert tone="error" message={loadError} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {notice ? <AdminAlert tone="success" message={notice} /> : null}

      <AdminTabs<ReportsTab>
        active={tab}
        onChange={setTab}
        tabs={[
          {
            id: 'member_reports',
            label: 'Member & Room Reports',
            count: members?.ok ? members.data.length : undefined,
          },
          {
            id: 'payment_recon',
            label: 'Payment Reconciliation',
            count: paymentReports?.ok ? paymentReports.data.length : undefined,
          },
          {
            id: 'escrow_recon',
            label: 'Escrow Reconciliation',
            count: escrowReports?.ok ? escrowReports.data.length : undefined,
          },
        ]}
      />

      {tab === 'member_reports' ? (
        <div style={{ display: 'grid', gap: 18 }}>
          <AdminPanel
            title="Member reports"
            meta={members?.ok ? returnedLabel(members.data.length, 'reports') : 'GET /moderation/cases'}
          >
            {loading && !members ? <AdminState title="Loading member reports" detail="Reading moderation cases." /> : null}
            {members && members.ok === false ? <AdminAlert tone="error" message={members.message} /> : null}
            {members?.ok && members.data.length === 0 ? (
              <AdminState
                title="No member reports returned"
                detail="None of the loaded moderation cases included a member report."
              />
            ) : null}
            {members?.ok ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {members.data.map((reportCase) => (
                  <div key={reportCase.id} className="ln-nested-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <CopyableId value={reportCase.id} />
                        <StatusBadge status={reportCase.severity} />
                        <StatusBadge status={reportCase.status} />
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--ln-muted)' }}>{formatWhen(reportCase.report?.receivedAt)}</span>
                    </div>
                    <AdminFacts
                      items={[
                        { label: 'Reason', value: textOrMissing(reportCase.report?.reason) },
                        { label: 'Reporter', value: <CopyableId value={reportCase.report?.reporterId} /> },
                        { label: 'Target type', value: textOrMissing(reportCase.report?.targetType) },
                        { label: 'Target', value: <CopyableId value={reportCase.report?.targetId} /> },
                      ]}
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </AdminPanel>

          <AdminPanel title="Room member reports lookup" meta="GET /rooms/:id/reports">
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 360px) auto', gap: 12, alignItems: 'end' }}>
              <AdminField label="Room ID">
                <input
                  value={roomId}
                  onChange={(event) => setRoomId(event.target.value)}
                  placeholder="Enter a room UUID"
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminButton variant="primary" disabled={roomLoading} onClick={() => void loadRoomReports()}>
                {roomLoading ? 'Loading...' : 'Load room reports'}
              </AdminButton>
            </div>
            {roomReports && roomReports.ok === false ? <AdminAlert tone="error" message={roomReports.message} /> : null}
            {roomReports?.ok && roomReports.data.length === 0 ? (
              <AdminState title="No room reports returned" detail="The room report endpoint returned an empty list." />
            ) : null}
            {roomReports?.ok && roomReports.data.length > 0 ? (
              <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
                {roomReports.data.map((report) => (
                  <div key={report.id} className="ln-nested-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <CopyableId value={report.id} />
                        <StatusBadge status={report.status} />
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--ln-muted)' }}>{formatWhen(report.createdAt)}</span>
                    </div>
                    <AdminFacts
                      items={[
                        { label: 'Room', value: <CopyableId value={report.roomId} /> },
                        { label: 'Category', value: textOrMissing(report.category) },
                        { label: 'Reason', value: textOrMissing(report.reason) },
                        { label: 'Reporter', value: <CopyableId value={report.reporterId} /> },
                        { label: 'Subject', value: <CopyableId value={report.subjectUserId} /> },
                      ]}
                    />
                  </div>
                ))}
              </div>
            ) : null}
          </AdminPanel>
        </div>
      ) : null}

      {tab === 'payment_recon' ? (
        <div style={{ display: 'grid', gap: 18 }}>
          <AdminPanel title="Payment reconciliation window">
            <div style={formGridStyle}>
              <AdminField label="From (ISO timestamp)">
                <input
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  placeholder="2026-01-01T00:00:00Z"
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminField label="To (ISO timestamp)">
                <input
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  placeholder="2026-12-31T23:59:59Z"
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminField label="Payment status">
                <select
                  value={paymentStatus}
                  onChange={(event) => setPaymentStatus(event.target.value as '' | PaymentStatus)}
                  style={adminInputStyle}
                >
                  <option value="">All statuses</option>
                  {PAYMENT_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </AdminField>
            </div>
            {isAdmin ? (
              <div style={{ marginTop: 14 }}>
                <AdminButton variant="primary" disabled={busy === 'create-payment'} onClick={() => void createPaymentReport()}>
                  {busy === 'create-payment' ? 'Generating...' : 'Generate payment reconciliation report'}
                </AdminButton>
              </div>
            ) : null}
          </AdminPanel>

          <AdminPanel
            title="Payment reconciliation reports"
            meta={
              paymentReports?.ok
                ? returnedLabel(paymentReports.data.length, 'reports')
                : 'GET /payments/reconciliation-reports/:reportId'
            }
          >
            {loading && !paymentReports ? <AdminState title="Loading payment reports" detail="Reading payment reconciliation reports." /> : null}
            {paymentReports && paymentReports.ok === false ? (
              isAdmin ? (
                <AdminAlert tone="error" message={paymentReports.message} />
              ) : (
                <AdminState title="Admin role required" detail={paymentReports.message} />
              )
            ) : null}
            {paymentReports?.ok && paymentReports.data.length === 0 ? (
              <AdminState title="No payment reports returned" detail="The payments reconciliation list was empty." />
            ) : null}
            {paymentReports?.ok && paymentReports.data.length > 0 ? (
              <AdminToolbar>
                {paymentReports.data.map((report) => (
                  <AdminButton
                    key={report.id}
                    tone={selectedPaymentId === report.id ? 'selected' : 'default'}
                    onClick={() => void openPaymentReport(report.id)}
                  >
                    {report.id}
                  </AdminButton>
                ))}
              </AdminToolbar>
            ) : null}
            {paymentDetailError ? <AdminAlert tone="error" message={paymentDetailError} /> : null}
            {busy?.startsWith('payment:') ? (
              <AdminState title="Loading payment report" detail="Reading the reconciliation report detail endpoint." />
            ) : null}
            {paymentDetail ? <ReconciliationDetail report={paymentDetail} /> : null}
          </AdminPanel>
        </div>
      ) : null}

      {tab === 'escrow_recon' ? (
        <div style={{ display: 'grid', gap: 18 }}>
          <AdminPanel title="Escrow reconciliation window">
            <div style={formGridStyle}>
              <AdminField label="From (ISO timestamp)">
                <input
                  value={from}
                  onChange={(event) => setFrom(event.target.value)}
                  placeholder="2026-01-01T00:00:00Z"
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminField label="To (ISO timestamp)">
                <input
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  placeholder="2026-12-31T23:59:59Z"
                  style={adminInputStyle}
                />
              </AdminField>
              <AdminField label="Escrow status">
                <select
                  value={escrowStatus}
                  onChange={(event) => setEscrowStatus(event.target.value as '' | EscrowTransactionStatus)}
                  style={adminInputStyle}
                >
                  <option value="">All statuses</option>
                  {ESCROW_TRANSACTION_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status}
                    </option>
                  ))}
                </select>
              </AdminField>
            </div>
            <div style={{ marginTop: 14 }}>
              <AdminButton variant="primary" disabled={busy === 'create-escrow'} onClick={() => void createEscrowReport()}>
                {busy === 'create-escrow' ? 'Generating...' : 'Generate escrow reconciliation report'}
              </AdminButton>
            </div>
          </AdminPanel>

          <AdminPanel
            title="Escrow reconciliation reports"
            meta={
              escrowReports?.ok
                ? returnedLabel(escrowReports.data.length, 'reports')
                : 'GET /protected-transactions/reconciliation-reports/:reportId'
            }
          >
            {loading && !escrowReports ? <AdminState title="Loading escrow reports" detail="Reading protected transaction reconciliation reports." /> : null}
            {escrowReports && escrowReports.ok === false ? <AdminAlert tone="error" message={escrowReports.message} /> : null}
            {escrowReports?.ok && escrowReports.data.length === 0 ? (
              <AdminState title="No escrow reports returned" detail="The escrow reconciliation list was empty." />
            ) : null}
            {escrowReports?.ok && escrowReports.data.length > 0 ? (
              <AdminToolbar>
                {escrowReports.data.map((report) => (
                  <AdminButton
                    key={report.id || report.generatedAt}
                    tone={selectedEscrowId === report.id ? 'selected' : 'default'}
                    disabled={!report.id}
                    onClick={() => void openEscrowReport(report.id || '')}
                  >
                    {report.id || 'Missing id'}
                  </AdminButton>
                ))}
              </AdminToolbar>
            ) : null}
            {escrowDetailError ? <AdminAlert tone="error" message={escrowDetailError} /> : null}
            {busy?.startsWith('escrow:') ? (
              <AdminState title="Loading escrow report" detail="Reading the escrow reconciliation detail endpoint." />
            ) : null}
            {escrowDetail ? <ReconciliationDetail report={escrowDetail} /> : null}
          </AdminPanel>
        </div>
      ) : null}
    </AdminPage>
  );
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

const formGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 12,
};
