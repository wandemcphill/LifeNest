import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  fetchHospitals,
  registerHospital,
  transitionHospital,
  type HospitalRecordDto,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';
type Action = 'review' | 'approve' | 'reject' | 'suspend';

export default function HospitalsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading hospitals…');
  const [hospitals, setHospitals] = useState<HospitalRecordDto[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');

  const load = useCallback(async () => {
    setState('loading');
    try {
      const rows = await authorizedRequest((token) => fetchHospitals(token));
      setHospitals(rows);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load hospitals.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const register = useCallback(async () => {
    if (!name.trim()) {
      setActionMsg('Hospital name is required.');
      return;
    }
    setBusy('register');
    setActionMsg(null);
    try {
      await authorizedRequest((token) =>
        registerHospital(token, { name: name.trim(), address: address.trim() || undefined }),
      );
      setName('');
      setAddress('');
      setActionMsg('Hospital registered.');
      await load();
    } catch (error) {
      setActionMsg(error instanceof Error ? error.message : 'Registration failed.');
    } finally {
      setBusy(null);
    }
  }, [name, address, authorizedRequest, load]);

  const act = useCallback(
    async (id: string, action: Action) => {
      setBusy(id + action);
      setActionMsg(null);
      try {
        await authorizedRequest((token) => transitionHospital(token, id, action));
        setActionMsg(`${action} → ${id}`);
        await load();
      } catch (error) {
        setActionMsg(error instanceof Error ? error.message : `Failed to ${action}.`);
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
          <p style={eyebrowStyle}>Provider network</p>
          <h1 style={titleStyle}>Hospitals</h1>
          <p style={detailStyle}>Live hospital onboarding and verification lifecycle.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void load()} style={linkStyle}>Refresh</button>
          <Link href="/" style={linkStyle}>Dashboard</Link>
        </div>
      </header>

      <section style={cardStyle}>
        <h2 style={{ ...titleStyle, fontSize: 18 }}>Register hospital</h2>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end', marginTop: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 200 }}>
            <span style={metricLabelStyle}>Name</span>
            <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 200 }}>
            <span style={metricLabelStyle}>Address</span>
            <input style={inputStyle} value={address} onChange={(e) => setAddress(e.target.value)} />
          </label>
          <button onClick={() => void register()} disabled={busy === 'register'} style={primaryBtnStyle}>
            {busy === 'register' ? 'Saving…' : 'Register'}
          </button>
        </div>
        {actionMsg && <p style={{ ...detailStyle, fontSize: 13 }}>{actionMsg}</p>}
      </section>

      {state === 'loading' && <p style={detailStyle}>{message}</p>}
      {state === 'error' && (
        <div style={errorStyle} role="alert">{message} <button onClick={() => void load()} style={linkStyle}>Retry</button></div>
      )}

      {state === 'ready' && (
        <table style={tableStyle}>
          <thead>
            <tr>
              <th style={thStyle}>Name</th>
              <th style={thStyle}>Address</th>
              <th style={thStyle}>Status</th>
              <th style={thStyle}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {hospitals.length === 0 && (
              <tr><td style={tdStyle} colSpan={4}>No hospitals registered yet.</td></tr>
            )}
            {hospitals.map((h) => (
              <tr key={h.id}>
                <td style={tdStyle}>{h.name}</td>
                <td style={tdStyle}>{h.address ?? '—'}</td>
                <td style={tdStyle}>{h.verificationStatus}</td>
                <td style={tdStyle}>
                  <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {(['review', 'approve', 'reject', 'suspend'] as Action[]).map((a) => (
                      <button key={a} onClick={() => void act(h.id, a)} disabled={busy === h.id + a} style={linkStyle}>{a}</button>
                    ))}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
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
const primaryBtnStyle = { ...linkStyle, background: '#166534', color: '#fff', borderColor: '#166534', minHeight: 38, padding: '9px 16px' } as const;
const cardStyle = { margin: '14px 0', padding: 18, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricLabelStyle = { color: '#637065', fontSize: 12, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const inputStyle = { padding: '8px 10px', border: '1px solid #C9D3C7', borderRadius: 6, fontSize: 14 } as const;
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 12, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
