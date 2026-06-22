import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  approveVerification,
  fetchVerificationRecords,
  rejectVerification,
} from '../../lib/admin-api';
import type { AdminVerificationRecordDto } from '../../types/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

export default function VerificationsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading verification queue…');
  const [records, setRecords] = useState<AdminVerificationRecordDto[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const rows = await authorizedRequest((token) => fetchVerificationRecords(token));
      setRecords(rows);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load verifications.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const act = useCallback(
    async (id: string, action: 'approve' | 'reject') => {
      setBusy(id);
      setActionMsg(null);
      try {
        await authorizedRequest((token) =>
          action === 'approve' ? approveVerification(token, id) : rejectVerification(token, id),
        );
        setActionMsg(`${action === 'approve' ? 'Approved' : 'Rejected'} ${id}.`);
        await load();
      } catch (error) {
        setActionMsg(error instanceof Error ? error.message : `Failed to ${action}.`);
      } finally {
        setBusy(null);
      }
    },
    [authorizedRequest, load],
  );

  const counts = useMemo(() => {
    const c = { pending: 0, approved: 0, rejected: 0 };
    for (const r of records) {
      const s = String(r.status);
      if (s.includes('approv') || s === 'verified') c.approved += 1;
      else if (s.includes('reject') || s.includes('declin')) c.rejected += 1;
      else c.pending += 1;
    }
    return c;
  }, [records]);

  const isTerminal = (status: string) =>
    status.includes('approv') || status === 'verified' || status.includes('reject') || status.includes('declin');

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Identity</p>
          <h1 style={titleStyle}>Pending Verifications</h1>
          <p style={detailStyle}>Live provider/patient verification records from the verification backend.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void load()} style={linkStyle}>Refresh</button>
          <Link href="/" style={linkStyle}>Dashboard</Link>
        </div>
      </header>

      {state === 'loading' && <p style={detailStyle}>{message}</p>}
      {state === 'error' && (
        <div style={errorStyle} role="alert">
          {message} <button onClick={() => void load()} style={linkStyle}>Retry</button>
        </div>
      )}

      {state === 'ready' && (
        <>
          <section style={summaryStyle}>
            <Metric label="Pending" value={String(counts.pending)} />
            <Metric label="Approved" value={String(counts.approved)} />
            <Metric label="Rejected" value={String(counts.rejected)} />
            <Metric label="Total" value={String(records.length)} />
          </section>
          {actionMsg && <p style={{ ...detailStyle, fontSize: 13 }}>{actionMsg}</p>}

          {records.length === 0 ? (
            <p style={detailStyle}>No verification records found.</p>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Subject</th>
                  <th style={thStyle}>Type</th>
                  <th style={thStyle}>Credential</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Submitted</th>
                  <th style={thStyle}>Action</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.id}>
                    <td style={tdStyle}>{r.subjectId}</td>
                    <td style={tdStyle}>{String(r.subjectType)}</td>
                    <td style={tdStyle}>{r.credentialType ?? '—'}</td>
                    <td style={tdStyle}>{String(r.status)}</td>
                    <td style={tdStyle}>{new Date(r.createdAt).toLocaleString()}</td>
                    <td style={tdStyle}>
                      {isTerminal(String(r.status)) ? (
                        <span style={{ color: '#8a948c' }}>—</span>
                      ) : (
                        <span style={{ display: 'flex', gap: 6 }}>
                          <button onClick={() => void act(r.id, 'approve')} disabled={busy === r.id} style={linkStyle}>Approve</button>
                          <button onClick={() => void act(r.id, 'reject')} disabled={busy === r.id} style={rejectBtnStyle}>Reject</button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <article style={metricStyle}>
      <div style={metricLabelStyle}>{label}</div>
      <div style={metricValueStyle}>{value}</div>
    </article>
  );
}

const pageStyle = {
  minHeight: '100vh',
  padding: 32,
  background: '#F6F7F4',
  color: '#1F2923',
  fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
} as const;
const headerStyle = { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, alignItems: 'flex-end', marginBottom: 18 } as const;
const eyebrowStyle = { margin: '0 0 8px', color: '#647067', fontSize: 13, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const titleStyle = { margin: 0, color: '#17211B', fontSize: 32, lineHeight: 1.15 } as const;
const detailStyle = { margin: '10px 0 0', color: '#5D665F', fontSize: 15, lineHeight: 1.5 } as const;
const linkStyle = {
  display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '7px 10px',
  border: '1px solid #B9C8B8', borderRadius: 6, background: '#FFFFFF', color: '#223027',
  fontSize: 13, fontWeight: 800, textDecoration: 'none', cursor: 'pointer',
} as const;
const rejectBtnStyle = { ...linkStyle, borderColor: '#E2B4B4', color: '#991B1B' } as const;
const summaryStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 16 } as const;
const metricStyle = { padding: 16, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricLabelStyle = { color: '#637065', fontSize: 12, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const metricValueStyle = { marginTop: 6, color: '#17211B', fontSize: 28, fontWeight: 800 } as const;
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 12, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
