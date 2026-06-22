import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchModerationCases } from '../../lib/admin-api';
import type { ModerationCaseDto } from '../../types/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

export default function ReportsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading report actions…');
  const [cases, setCases] = useState<ModerationCaseDto[]>([]);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const rows = await authorizedRequest((token) => fetchModerationCases(token));
      setCases(rows);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load reports.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => {
    const c = { resolved: 0, escalated: 0, open: 0 };
    for (const r of cases) {
      if (r.status === 'resolved' || r.status === 'dismissed') c.resolved += 1;
      else if (String(r.status).includes('escalated')) c.escalated += 1;
      else c.open += 1;
    }
    return c;
  }, [cases]);

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Safety review</p>
          <h1 style={titleStyle}>Reports &amp; Follow-through</h1>
          <p style={detailStyle}>Live moderation cases and report actions from the moderation backend.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void load()} style={linkStyle}>Refresh</button>
          <Link href="/moderation" style={linkStyle}>Moderation</Link>
          <Link href="/" style={linkStyle}>Dashboard</Link>
        </div>
      </header>

      {state === 'loading' && <p style={detailStyle}>{message}</p>}
      {state === 'error' && (
        <div style={errorStyle} role="alert">{message} <button onClick={() => void load()} style={linkStyle}>Retry</button></div>
      )}

      {state === 'ready' && (
        <>
          <section style={summaryStyle}>
            <Metric label="Resolved / dismissed" value={String(counts.resolved)} />
            <Metric label="Escalated" value={String(counts.escalated)} />
            <Metric label="Open / in review" value={String(counts.open)} />
            <Metric label="Total cases" value={String(cases.length)} />
          </section>
          {cases.length === 0 ? (
            <p style={detailStyle}>No moderation cases found.</p>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Case</th>
                  <th style={thStyle}>Subject</th>
                  <th style={thStyle}>Reason</th>
                  <th style={thStyle}>Severity</th>
                  <th style={thStyle}>Status</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((c) => (
                  <tr key={c.id}>
                    <td style={tdStyle}>{c.id}</td>
                    <td style={tdStyle}>{c.subjectId}</td>
                    <td style={tdStyle}>{c.reason}</td>
                    <td style={tdStyle}>{String(c.severity)}</td>
                    <td style={tdStyle}>{String(c.status)}</td>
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
  minHeight: '100vh', padding: 32, background: '#F6F7F4', color: '#1F2923',
  fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
} as const;
const headerStyle = { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, alignItems: 'flex-end', marginBottom: 18 } as const;
const eyebrowStyle = { margin: '0 0 8px', color: '#647067', fontSize: 13, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const titleStyle = { margin: 0, color: '#17211B', fontSize: 32, lineHeight: 1.15 } as const;
const detailStyle = { margin: '10px 0 0', color: '#5D665F', fontSize: 15, lineHeight: 1.5 } as const;
const linkStyle = { display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '7px 10px', border: '1px solid #B9C8B8', borderRadius: 6, background: '#FFFFFF', color: '#223027', fontSize: 13, fontWeight: 800, textDecoration: 'none', cursor: 'pointer' } as const;
const summaryStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12, marginBottom: 16 } as const;
const metricStyle = { padding: 16, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricLabelStyle = { color: '#637065', fontSize: 12, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const metricValueStyle = { marginTop: 6, color: '#17211B', fontSize: 28, fontWeight: 800 } as const;
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 12, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
