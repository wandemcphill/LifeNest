import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  fetchPlatformPayouts,
  fetchTreasurySnapshot,
  type PlatformPayoutDto,
  type TreasurySnapshotDto,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

export default function RevenuePage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState<string>('Loading live revenue…');
  const [snapshot, setSnapshot] = useState<TreasurySnapshotDto | null>(null);
  const [payouts, setPayouts] = useState<PlatformPayoutDto[]>([]);

  const load = useCallback(async () => {
    setState('loading');
    setMessage('Loading live revenue…');
    try {
      const [snap, platformPayouts] = await Promise.all([
        authorizedRequest((token) => fetchTreasurySnapshot(token)),
        authorizedRequest((token) => fetchPlatformPayouts(token)).catch(() => []),
      ]);
      setSnapshot(snap);
      setPayouts(platformPayouts);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load revenue.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const withdrawn = snapshot?.withdrawnBalance ?? 0;

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Finance</p>
          <h1 style={titleStyle}>Revenue Snapshot</h1>
          <p style={detailStyle}>
            Live platform treasury figures derived from the authoritative wallet ledger.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void load()} style={linkStyle}>Refresh</button>
          <Link href="/treasury" style={linkStyle}>Treasury</Link>
          <Link href="/" style={linkStyle}>Dashboard</Link>
        </div>
      </header>

      {state === 'loading' && <p style={detailStyle}>{message}</p>}
      {state === 'error' && (
        <div style={errorStyle} role="alert">
          {message} <button onClick={() => void load()} style={retryStyle}>Retry</button>
        </div>
      )}

      {state === 'ready' && snapshot && (
        <>
          <p style={{ ...detailStyle, fontSize: 12 }}>
            As of {new Date(snapshot.generatedAt).toLocaleString()} · {snapshot.currency}
          </p>
          <section style={gridStyle}>
            <Metric label="Total treasury" value={money(snapshot.totalTreasury, snapshot.currency)} />
            <Metric label="Available balance" value={money(snapshot.availableBalance, snapshot.currency)} />
            <Metric label="Creator liabilities" value={money(snapshot.creatorLiabilities, snapshot.currency)} />
            <Metric label="Pending payouts" value={money(snapshot.pendingPayouts, snapshot.currency)} />
            <Metric label="Withdrawn to bank" value={money(withdrawn, snapshot.currency)} />
          </section>

          <h2 style={{ ...titleStyle, fontSize: 20, marginTop: 28 }}>Recent platform payouts</h2>
          {payouts.length === 0 ? (
            <p style={detailStyle}>No platform payouts recorded yet.</p>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Reference</th>
                  <th style={thStyle}>Amount</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Created</th>
                </tr>
              </thead>
              <tbody>
                {payouts.slice(0, 25).map((p) => (
                  <tr key={p.id}>
                    <td style={tdStyle}>{p.reference}</td>
                    <td style={tdStyle}>{money(p.amount, p.currency)}</td>
                    <td style={tdStyle}>{p.status}</td>
                    <td style={tdStyle}>{new Date(p.createdAt).toLocaleString()}</td>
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

function money(value: number, currency = 'NGN') {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

const pageStyle = {
  minHeight: '100vh',
  padding: 32,
  background: '#F6F7F4',
  color: '#1F2923',
  fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
} as const;

const headerStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  gap: 16,
  alignItems: 'flex-end',
  marginBottom: 18,
} as const;

const eyebrowStyle = {
  margin: '0 0 8px',
  color: '#647067',
  fontSize: 13,
  fontWeight: 800,
  textTransform: 'uppercase' as const,
} as const;

const titleStyle = { margin: 0, color: '#17211B', fontSize: 32, lineHeight: 1.15 } as const;
const detailStyle = { margin: '10px 0 0', color: '#5D665F', fontSize: 15, lineHeight: 1.5 } as const;

const linkStyle = {
  display: 'inline-flex',
  alignItems: 'center',
  minHeight: 34,
  padding: '7px 10px',
  border: '1px solid #B9C8B8',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 13,
  fontWeight: 800,
  textDecoration: 'none',
  cursor: 'pointer',
} as const;

const gridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 12,
} as const;

const metricStyle = { padding: 16, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricLabelStyle = { color: '#637065', fontSize: 12, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const metricValueStyle = { marginTop: 6, color: '#17211B', fontSize: 28, fontWeight: 800 } as const;

const errorStyle = {
  margin: '12px 0',
  padding: '12px 16px',
  border: '1px solid #E2B4B4',
  borderRadius: 8,
  background: '#FBEAEA',
  color: '#7C2D12',
} as const;

const retryStyle = { ...linkStyle, marginLeft: 12, borderColor: '#E2B4B4' } as const;

const tableStyle = {
  width: '100%',
  marginTop: 12,
  borderCollapse: 'collapse' as const,
  background: '#FFFFFF',
  border: '1px solid #DDE3DA',
  borderRadius: 8,
} as const;

const thStyle = {
  textAlign: 'left' as const,
  padding: '10px 12px',
  borderBottom: '1px solid #DDE3DA',
  color: '#637065',
  fontSize: 12,
  textTransform: 'uppercase' as const,
} as const;

const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
