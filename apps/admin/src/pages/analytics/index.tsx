import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  fetchAnalyticsReport,
  fetchCreatorInsights,
  fetchRoomAnalytics,
  type AnalyticsReportDto,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

export default function AnalyticsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading platform analytics…');
  const [report, setReport] = useState<AnalyticsReportDto | null>(null);

  const [district, setDistrict] = useState('');
  const [since, setSince] = useState('');
  const [until, setUntil] = useState('');

  const [creatorId, setCreatorId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [drilldown, setDrilldown] = useState<{ title: string; data: Record<string, unknown> } | null>(null);
  const [drillBusy, setDrillBusy] = useState<string | null>(null);
  const [drillMsg, setDrillMsg] = useState('');

  const loadCreator = useCallback(async () => {
    const id = creatorId.trim();
    if (!id) { setDrillMsg('Enter a creator ID.'); return; }
    setDrillBusy('creator');
    setDrillMsg('');
    try {
      const data = await authorizedRequest((token) => fetchCreatorInsights(token, id));
      setDrilldown({ title: `Creator insights — ${id}`, data });
    } catch (error) {
      setDrillMsg(error instanceof Error ? error.message : 'Lookup failed.');
    } finally {
      setDrillBusy(null);
    }
  }, [creatorId, authorizedRequest]);

  const loadRoom = useCallback(async () => {
    const id = roomId.trim();
    if (!id) { setDrillMsg('Enter a room ID.'); return; }
    setDrillBusy('room');
    setDrillMsg('');
    try {
      const data = await authorizedRequest((token) => fetchRoomAnalytics(token, id));
      setDrilldown({ title: `Room analytics — ${id}`, data });
    } catch (error) {
      setDrillMsg(error instanceof Error ? error.message : 'Lookup failed.');
    } finally {
      setDrillBusy(null);
    }
  }, [roomId, authorizedRequest]);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const data = await authorizedRequest((token) =>
        fetchAnalyticsReport(token, {
          district: district.trim() || undefined,
          since: since.trim() || undefined,
          until: until.trim() || undefined,
        }),
      );
      setReport(data);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load analytics.');
    }
  }, [authorizedRequest, district, since, until]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const topEvents = report?.pipeline?.eventCounts
    ? Object.entries(report.pipeline.eventCounts).sort(([, a], [, b]) => b - a).slice(0, 12)
    : [];

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Insights</p>
          <h1 style={titleStyle}>Platform Analytics</h1>
          <p style={detailStyle}>Engagement, retention, and event-pipeline metrics across the platform.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link href="/creator-economy" style={linkStyle}>Creator economy</Link>
          <Link href="/" style={linkStyle}>Dashboard</Link>
        </div>
      </header>

      <section style={cardStyle}>
        <div style={filterRowStyle}>
          <Field label="District"><input style={inputStyle} value={district} onChange={(e) => setDistrict(e.target.value)} /></Field>
          <Field label="Since (ISO)"><input style={inputStyle} value={since} onChange={(e) => setSince(e.target.value)} placeholder="2026-01-01" /></Field>
          <Field label="Until (ISO)"><input style={inputStyle} value={until} onChange={(e) => setUntil(e.target.value)} placeholder="2026-06-25" /></Field>
          <button onClick={() => void load()} style={primaryBtnStyle}>Apply</button>
        </div>
      </section>

      {state === 'loading' && <p style={detailStyle}>{message}</p>}
      {state === 'error' && (
        <div style={errorStyle} role="alert">
          {message} <button onClick={() => void load()} style={linkStyle}>Retry</button>
        </div>
      )}

      {state === 'ready' && report && (
        <>
          <h2 style={sectionTitleStyle}>Totals</h2>
          <section style={gridStyle}>
            <Metric label="Events" value={String(report.totals?.events ?? 0)} />
            <Metric label="Users" value={String(report.totals?.users ?? 0)} />
            <Metric label="Creators" value={String(report.totals?.creators ?? 0)} />
            <Metric label="Rooms" value={String(report.totals?.rooms ?? 0)} />
            <Metric label="Replays" value={String(report.totals?.replays ?? 0)} />
          </section>

          <h2 style={sectionTitleStyle}>Engagement</h2>
          <section style={gridStyle}>
            <Metric label="Room joins" value={String(report.engagement?.roomJoins ?? 0)} />
            <Metric label="Replay views" value={String(report.engagement?.replayViews ?? 0)} />
            <Metric label="Replay completions" value={String(report.engagement?.replayCompletions ?? 0)} />
            <Metric label="Rec. clicks" value={String(report.engagement?.recommendationClicks ?? 0)} />
            <Metric label="Avg watch (min)" value={String(report.engagement?.averageWatchTimeMinutes ?? 0)} />
          </section>

          <h2 style={sectionTitleStyle}>Retention</h2>
          <section style={gridStyle}>
            <Metric label="Total users" value={String(report.retention?.totalUsers ?? 0)} />
            <Metric label="Returning" value={String(report.retention?.returningUsers ?? 0)} />
            <Metric label="Retention rate" value={`${Math.round((report.retention?.retentionRate ?? 0) * 100)}%`} />
          </section>

          {topEvents.length > 0 && (
            <>
              <h2 style={sectionTitleStyle}>Top events</h2>
              <table style={tableStyle}>
                <thead>
                  <tr><th style={thStyle}>Event</th><th style={thStyle}>Count</th></tr>
                </thead>
                <tbody>
                  {topEvents.map(([name, count]) => (
                    <tr key={name}>
                      <td style={tdStyle}><code>{name}</code></td>
                      <td style={tdStyle}>{count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          <p style={{ ...detailStyle, fontSize: 12 }}>
            Generated {report.generatedAt ? new Date(report.generatedAt).toLocaleString() : '—'}
          </p>

          <h2 style={sectionTitleStyle}>Drilldowns</h2>
          <section style={cardStyle}>
            <div style={filterRowStyle}>
              <Field label="Creator ID"><input style={inputStyle} value={creatorId} onChange={(e) => setCreatorId(e.target.value)} /></Field>
              <button onClick={() => void loadCreator()} disabled={drillBusy === 'creator'} style={primaryBtnStyle}>
                {drillBusy === 'creator' ? 'Loading…' : 'Creator insights'}
              </button>
              <Field label="Room ID"><input style={inputStyle} value={roomId} onChange={(e) => setRoomId(e.target.value)} /></Field>
              <button onClick={() => void loadRoom()} disabled={drillBusy === 'room'} style={primaryBtnStyle}>
                {drillBusy === 'room' ? 'Loading…' : 'Room analytics'}
              </button>
            </div>
            {drillMsg && <p style={{ ...detailStyle, fontSize: 13 }}>{drillMsg}</p>}
            {drilldown && (
              <div style={{ marginTop: 12 }}>
                <h3 style={{ margin: '0 0 8px', fontSize: 15, color: '#17211B' }}>{drilldown.title}</h3>
                <pre style={preStyle}>{JSON.stringify(drilldown.data, null, 2)}</pre>
              </div>
            )}
          </section>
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
const sectionTitleStyle = { margin: '24px 0 10px', color: '#17211B', fontSize: 20 } as const;
const detailStyle = { margin: '10px 0 0', color: '#5D665F', fontSize: 15, lineHeight: 1.5 } as const;
const filterRowStyle = { display: 'flex', gap: 12, alignItems: 'flex-end', flexWrap: 'wrap' as const } as const;
const linkStyle = {
  display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '7px 10px',
  border: '1px solid #B9C8B8', borderRadius: 6, background: '#FFFFFF', color: '#223027',
  fontSize: 13, fontWeight: 800, textDecoration: 'none', cursor: 'pointer',
} as const;
const primaryBtnStyle = { ...linkStyle, background: '#166534', color: '#fff', borderColor: '#166534', minHeight: 38, padding: '9px 16px' } as const;
const cardStyle = { padding: 18, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 } as const;
const metricStyle = { padding: 16, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricLabelStyle = { color: '#637065', fontSize: 12, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const metricValueStyle = { marginTop: 6, color: '#17211B', fontSize: 24, fontWeight: 800 } as const;
const inputStyle = { padding: '8px 10px', border: '1px solid #C9D3C7', borderRadius: 6, fontSize: 14 } as const;
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 8, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
const preStyle = { margin: 0, padding: 14, background: '#0F1A14', color: '#D7E5DB', borderRadius: 8, fontSize: 12, lineHeight: 1.5, overflowX: 'auto' as const, maxHeight: 420 } as const;
