import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  fetchCreatorEconomyMetrics,
  type CreatorEconomyMetricsDto,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

export default function CreatorEconomyPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading creator economy…');
  const [metrics, setMetrics] = useState<CreatorEconomyMetricsDto | null>(null);
  const [creatorId, setCreatorId] = useState('');
  const [scope, setScope] = useState<string | null>(null);

  const load = useCallback(
    async (filterCreatorId?: string) => {
      setState('loading');
      try {
        const data = await authorizedRequest((token) =>
          fetchCreatorEconomyMetrics(token, filterCreatorId || undefined),
        );
        setMetrics(data);
        setScope(filterCreatorId || null);
        setState('ready');
      } catch (error) {
        setState('error');
        setMessage(error instanceof Error ? error.message : 'Failed to load creator economy.');
      }
    },
    [authorizedRequest],
  );

  useEffect(() => {
    void load();
  }, [load]);

  // Derive gift/coin/subscription analytics from the live event feed.
  const byType = useMemo(() => {
    const counts: Record<string, { count: number; amount: number }> = {};
    for (const e of metrics?.events ?? []) {
      const key = String(e.type ?? 'unknown');
      counts[key] ??= { count: 0, amount: 0 };
      counts[key].count += 1;
      counts[key].amount += Number(e.creatorAmount ?? e.amount ?? 0);
    }
    return Object.entries(counts).sort((a, b) => b[1].amount - a[1].amount);
  }, [metrics]);

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Creator economy</p>
          <h1 style={titleStyle}>Creator Earnings &amp; Analytics</h1>
          <p style={detailStyle}>
            Live creator revenue, platform split, subscriber and gift/coin analytics.
            {scope ? ` Scoped to creator ${scope}.` : ' Platform-wide.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void load()} style={linkStyle}>Refresh</button>
          <Link href="/revenue" style={linkStyle}>Revenue</Link>
          <Link href="/" style={linkStyle}>Dashboard</Link>
        </div>
      </header>

      <section style={cardStyle}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 220 }}>
            <span style={metricLabelStyle}>Creator ID (blank = platform-wide)</span>
            <input style={inputStyle} value={creatorId} onChange={(e) => setCreatorId(e.target.value)} placeholder="creator-uuid" />
          </label>
          <button onClick={() => void load(creatorId.trim())} style={primaryBtnStyle}>Look up</button>
          {scope && <button onClick={() => { setCreatorId(''); void load(); }} style={linkStyle}>Clear</button>}
        </div>
      </section>

      {state === 'loading' && <p style={detailStyle}>{message}</p>}
      {state === 'error' && (
        <div style={errorStyle} role="alert">
          {message} <button onClick={() => void load(scope ?? undefined)} style={linkStyle}>Retry</button>
        </div>
      )}

      {state === 'ready' && metrics && (
        <>
          <section style={gridStyle}>
            <Metric label="Creator revenue" value={money(metrics.monthlyRevenue)} />
            <Metric label="Platform revenue" value={money(metrics.platformRevenue)} />
            <Metric label="Split" value={metrics.split} />
            <Metric label="Subscribers" value={String(metrics.subscribers)} />
            <Metric label="Room rentals" value={String(metrics.roomRentals)} />
            <Metric label="Replay purchases" value={String(metrics.replayPurchases)} />
            <Metric label="Tips" value={money(metrics.tips)} />
          </section>

          <h2 style={{ ...titleStyle, fontSize: 20, marginTop: 28 }}>Revenue by activity</h2>
          {byType.length === 0 ? (
            <p style={detailStyle}>No creator economy activity recorded yet.</p>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Type</th>
                  <th style={thStyle}>Events</th>
                  <th style={thStyle}>Creator amount</th>
                </tr>
              </thead>
              <tbody>
                {byType.map(([type, agg]) => (
                  <tr key={type}>
                    <td style={tdStyle}>{type}</td>
                    <td style={tdStyle}>{agg.count}</td>
                    <td style={tdStyle}>{money(agg.amount)}</td>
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
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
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
const primaryBtnStyle = { ...linkStyle, background: '#166534', color: '#fff', borderColor: '#166534', minHeight: 38, padding: '9px 16px' } as const;
const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 12 } as const;
const cardStyle = { margin: '14px 0', padding: 18, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricStyle = { padding: 16, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricLabelStyle = { color: '#637065', fontSize: 12, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const metricValueStyle = { marginTop: 6, color: '#17211B', fontSize: 24, fontWeight: 800 } as const;
const inputStyle = { padding: '8px 10px', border: '1px solid #C9D3C7', borderRadius: 6, fontSize: 14 } as const;
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 12, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
