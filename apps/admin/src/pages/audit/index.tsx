import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { fetchAuditEvents, type AuditEventDto } from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

export default function AuditPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading audit log…');
  const [events, setEvents] = useState<AuditEventDto[]>([]);

  const [actorId, setActorId] = useState('');
  const [entityType, setEntityType] = useState('');
  const [action, setAction] = useState('');

  const load = useCallback(async () => {
    setState('loading');
    try {
      const list = await authorizedRequest((token) =>
        fetchAuditEvents(token, {
          actorId: actorId.trim() || undefined,
          entityType: entityType.trim() || undefined,
          action: action.trim() || undefined,
          limit: 200,
        }),
      );
      setEvents(list);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load audit log.');
    }
  }, [authorizedRequest, actorId, entityType, action]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Compliance</p>
          <h1 style={titleStyle}>Audit Log</h1>
          <p style={detailStyle}>Immutable record of admin and system actions across the platform.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link href="/security" style={linkStyle}>Security</Link>
          <Link href="/" style={linkStyle}>Dashboard</Link>
        </div>
      </header>

      <section style={cardStyle}>
        <div style={filterRowStyle}>
          <Field label="Actor ID"><input style={inputStyle} value={actorId} onChange={(e) => setActorId(e.target.value)} /></Field>
          <Field label="Entity type"><input style={inputStyle} value={entityType} onChange={(e) => setEntityType(e.target.value)} placeholder="e.g. posting_fee_config" /></Field>
          <Field label="Action"><input style={inputStyle} value={action} onChange={(e) => setAction(e.target.value)} placeholder="e.g. posting_fees.updated" /></Field>
          <button onClick={() => void load()} style={primaryBtnStyle}>Search</button>
        </div>
      </section>

      {state === 'loading' && <p style={detailStyle}>{message}</p>}
      {state === 'error' && (
        <div style={errorStyle} role="alert">
          {message} <button onClick={() => void load()} style={linkStyle}>Retry</button>
        </div>
      )}

      {state === 'ready' && (
        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={thStyle}>Time</th>
              <th style={thStyle}>Action</th>
              <th style={thStyle}>Actor</th>
              <th style={thStyle}>Entity</th>
              <th style={thStyle}>Metadata</th>
            </tr>
          </thead>
          <tbody>
            {events.length === 0 && <tr><td style={tdStyle} colSpan={5}>No audit events match these filters.</td></tr>}
            {events.map((e) => (
              <tr key={e.id}>
                <td style={tdStyle}>{new Date(e.createdAt).toLocaleString()}</td>
                <td style={tdStyle}><code>{e.action}</code></td>
                <td style={tdStyle}>{e.actorId ?? '—'}</td>
                <td style={tdStyle}>{e.entityType ? `${e.entityType}${e.entityId ? `:${e.entityId}` : ''}` : '—'}</td>
                <td style={{ ...tdStyle, maxWidth: 360 }}>
                  {e.metadata && Object.keys(e.metadata).length > 0 ? (
                    <code style={metaStyle}>{JSON.stringify(e.metadata)}</code>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={metricLabelStyle}>{label}</span>
      {children}
    </label>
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
const filterRowStyle = { display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' as const } as const;
const linkStyle = {
  display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '7px 10px',
  border: '1px solid #B9C8B8', borderRadius: 6, background: '#FFFFFF', color: '#223027',
  fontSize: 13, fontWeight: 800, textDecoration: 'none', cursor: 'pointer',
} as const;
const primaryBtnStyle = { ...linkStyle, background: '#166534', color: '#fff', borderColor: '#166534', minHeight: 38, padding: '9px 16px' } as const;
const cardStyle = { padding: 18, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricLabelStyle = { color: '#637065', fontSize: 12, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const inputStyle = { padding: '8px 10px', border: '1px solid #C9D3C7', borderRadius: 6, fontSize: 14 } as const;
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 16, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14, verticalAlign: 'top' as const } as const;
const metaStyle = { fontSize: 12, color: '#445049', wordBreak: 'break-all' as const } as const;
