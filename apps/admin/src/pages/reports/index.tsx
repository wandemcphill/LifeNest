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
  AdminToolbar,
  adminInputStyle,
  formatWhen,
  messageFromUnknown,
  returnedLabel,
  textOrMissing,
} from '../../modules/ui/admin-console';
import type { EscrowTransactionStatus, PaymentStatus } from '../../types/admin-api';

type SectionResult<T> = { ok: true; data: T } | { ok: false; message: string };

export default function ReportsPage() {
  const { authorizedRequest, session } = useAdminAuth();
  const isAdmin = session?.user.role === 'admin';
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
      eyebrow="Reports"
      title="Member reports"
      description="Member reports are moderation cases that include a report payload, plus room reports when a room id is supplied. Reconciliation detail is loaded from the report endpoints."
      actions={
        <AdminButton disabled={loading} onClick={() => void load()}>
          {loading ? 'Refreshing...' : 'Refresh'}
        </AdminButton>
      }
    >
      {loadError ? <AdminAlert tone="error" message={loadError} /> : null}
      {actionError ? <AdminAlert tone="error" message={actionError} /> : null}
      {notice ? <AdminAlert tone="success" message={notice} /> : null}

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
        {members?.ok
          ? members.data.map((reportCase) => (
              <div key={reportCase.id} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Case', value: textOrMissing(reportCase.id) },
                    { label: 'Severity', value: textOrMissing(reportCase.severity) },
                    { label: 'Status', value: textOrMissing(reportCase.status) },
                    { label: 'Reason', value: textOrMissing(reportCase.report?.reason) },
                    { label: 'Reporter', value: textOrMissing(reportCase.report?.reporterId) },
                    { label: 'Target type', value: textOrMissing(reportCase.report?.targetType) },
                    { label: 'Target', value: textOrMissing(reportCase.report?.targetId) },
                    { label: 'Received', value: formatWhen(reportCase.report?.receivedAt) },
                  ]}
                />
              </div>
            ))
          : null}
      </AdminPanel>

      <AdminPanel title="Room member reports" meta="GET /rooms/:id/reports">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 360px) auto', gap: 12, alignItems: 'end' }}>
          <AdminField label="Room id">
            <input value={roomId} onChange={(event) => setRoomId(event.target.value)} style={adminInputStyle} />
          </AdminField>
          <AdminButton disabled={roomLoading} onClick={() => void loadRoomReports()}>
            {roomLoading ? 'Loading...' : 'Load room reports'}
          </AdminButton>
        </div>
        {roomReports && roomReports.ok === false ? <AdminAlert tone="error" message={roomReports.message} /> : null}
        {roomReports?.ok && roomReports.data.length === 0 ? (
          <AdminState title="No room reports returned" detail="The room report endpoint returned an empty list." />
        ) : null}
        {roomReports?.ok ? (
          <p style={{ margin: '12px 0', color: '#647067', fontSize: 13, fontWeight: 700 }}>
            {returnedLabel(roomReports.data.length, 'room reports')}
          </p>
        ) : null}
        {roomReports?.ok
          ? roomReports.data.map((report) => (
              <div key={report.id} style={nestedCardStyle}>
                <AdminFacts
                  items={[
                    { label: 'Report', value: textOrMissing(report.id) },
                    { label: 'Room', value: textOrMissing(report.roomId) },
                    { label: 'Status', value: textOrMissing(report.status) },
                    { label: 'Category', value: textOrMissing(report.category) },
                    { label: 'Reason', value: textOrMissing(report.reason) },
                    { label: 'Reporter', value: textOrMissing(report.reporterId) },
                    { label: 'Subject', value: textOrMissing(report.subjectUserId) },
                    { label: 'Created', value: formatWhen(report.createdAt) },
                  ]}
                />
              </div>
            ))
          : null}
      </AdminPanel>

      <AdminPanel title="Report window">
        <div style={formGridStyle}>
          <AdminField label="From">
            <input value={from} onChange={(event) => setFrom(event.target.value)} style={adminInputStyle} />
          </AdminField>
          <AdminField label="To">
            <input value={to} onChange={(event) => setTo(event.target.value)} style={adminInputStyle} />
          </AdminField>
          <AdminField label="Payment status">
            <select
              value={paymentStatus}
              onChange={(event) => setPaymentStatus(event.target.value as '' | PaymentStatus)}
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
          <AdminField label="Escrow status">
            <select
              value={escrowStatus}
              onChange={(event) => setEscrowStatus(event.target.value as '' | EscrowTransactionStatus)}
              style={adminInputStyle}
            >
              <option value="">Leave unset</option>
              {ESCROW_TRANSACTION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </AdminField>
        </div>
      </AdminPanel>

      <AdminPanel
        title="Payment reconciliation detail"
        meta={
          paymentReports?.ok
            ? returnedLabel(paymentReports.data.length, 'reports')
            : 'GET /payments/reconciliation-reports/:reportId'
        }
      >
        {isAdmin ? (
          <AdminButton disabled={busy === 'create-payment'} onClick={() => void createPaymentReport()}>
            {busy === 'create-payment' ? 'Creating...' : 'Create payment report'}
          </AdminButton>
        ) : null}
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
        {paymentReports?.ok ? (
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

      <AdminPanel
        title="Escrow reconciliation detail"
        meta={
          escrowReports?.ok
            ? returnedLabel(escrowReports.data.length, 'reports')
            : 'GET /protected-transactions/reconciliation-reports/:reportId'
        }
      >
        <AdminButton disabled={busy === 'create-escrow'} onClick={() => void createEscrowReport()}>
          {busy === 'create-escrow' ? 'Creating...' : 'Create escrow report'}
        </AdminButton>
        {loading && !escrowReports ? <AdminState title="Loading escrow reports" detail="Reading protected transaction reconciliation reports." /> : null}
        {escrowReports && escrowReports.ok === false ? <AdminAlert tone="error" message={escrowReports.message} /> : null}
        {escrowReports?.ok && escrowReports.data.length === 0 ? (
          <AdminState title="No escrow reports returned" detail="The escrow reconciliation list was empty." />
        ) : null}
        {escrowReports?.ok ? (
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

const nestedCardStyle = {
  marginTop: 12,
  padding: 12,
  border: '1px solid #E1E5DD',
  borderRadius: 8,
  background: '#FBFCFA',
};
