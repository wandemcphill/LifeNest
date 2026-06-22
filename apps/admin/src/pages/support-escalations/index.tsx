import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  assignSupportEscalation,
  fetchSupportEscalations,
  resolveSupportEscalation,
  type SupportEscalationDto,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

export default function SupportEscalationsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading escalations…');
  const [rows, setRows] = useState<SupportEscalationDto[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const data = await authorizedRequest((token) => fetchSupportEscalations(token));
      setRows(data);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load escalations.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const assign = useCallback(
    async (id: string) => {
      setBusy(id);
      setActionMsg(null);
      try {
        await authorizedRequest((token) => assignSupportEscalation(token, id));
        await load();
      } catch (error) {
        setActionMsg(error instanceof Error ? error.message : 'Assign failed.');
      } finally {
        setBusy(null);
      }
    },
    [authorizedRequest, load],
  );

  const resolve = useCallback(
    async (id: string) => {
      const note = typeof window !== 'undefined' ? window.prompt('Resolution note (optional):') ?? undefined : undefined;
      setBusy(id);
      setActionMsg(null);
      try {
        await authorizedRequest((token) => resolveSupportEscalation(token, id, note));
        await load();
      } catch (error) {
        setActionMsg(error instanceof Error ? error.message : 'Resolve failed.');
      } finally {
        setBusy(null);
      }
    },
    [authorizedRequest, load],
  );

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Ops</p>
          <h1 style={titleStyle}>Support Escalations</h1>
          <p style={detailStyle}>Live escalation queue requiring staff review. Assign and resolve from here.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void load()} style={linkStyle}>Refresh</button>
          <Link href="/" style={linkStyle}>Dashboard</Link>
        </div>
      </header>

      {state === 'loading' && <p style={detailStyle}>{message}</p>}
      {state === 'error' && (
        <div style={errorStyle} role="alert">{message} <button onClick={() => void load()} style={linkStyle}>Retry</button></div>
      )}
      {actionMsg && <p style={{ ...detailStyle, fontSize: 13 }}>{actionMsg}</p>}

      {state === 'ready' && (
        rows.length === 0 ? (
          <p style={detailStyle}>No support escalations in the queue.</p>
        ) : (
          <table style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Subject</th>
                <th style={thStyle}>Category</th>
                <th style={thStyle}>Priority</th>
                <th style={thStyle}>Status</th>
                <th style={thStyle}>Assigned</th>
                <th style={thStyle}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={tdStyle}>{r.subject}</td>
                  <td style={tdStyle}>{r.category}</td>
                  <td style={tdStyle}>{r.priority}</td>
                  <td style={tdStyle}>{r.status}</td>
                  <td style={tdStyle}>{r.assignedTo ?? '—'}</td>
                  <td style={tdStyle}>
                    {r.status === 'resolved' ? (
                      <span style={{ color: '#8a948c' }}>resolved</span>
                    ) : (
                      <span style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => void assign(r.id)} disabled={busy === r.id} style={linkStyle}>Assign me</button>
                        <button onClick={() => void resolve(r.id)} disabled={busy === r.id} style={linkStyle}>Resolve</button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      )}
    </main>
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
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 12, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
