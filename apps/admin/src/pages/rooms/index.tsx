import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchRooms, type AdminRoomDto } from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

function pick(room: AdminRoomDto, keys: string[]): string {
  for (const k of keys) {
    const v = room[k];
    if (typeof v === 'string' && v.trim()) return v;
    if (typeof v === 'number') return String(v);
  }
  return '—';
}

function participantCount(room: AdminRoomDto): number {
  if (typeof room.participantCount === 'number') return room.participantCount;
  const candidates = [room['participants'], room['healthcareParticipants'], room['members']];
  for (const c of candidates) if (Array.isArray(c)) return c.length;
  return 0;
}

export default function RoomsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading rooms…');
  const [rooms, setRooms] = useState<AdminRoomDto[]>([]);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const rows = await authorizedRequest((token) => fetchRooms(token));
      setRooms(Array.isArray(rows) ? rows : []);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load rooms.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = useMemo(() => {
    const live = rooms.filter((r) => String(r.status).toLowerCase().includes('live') || String(r.status).toLowerCase() === 'active').length;
    const participants = rooms.reduce((sum, r) => sum + participantCount(r), 0);
    return { live, participants };
  }, [rooms]);

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Community</p>
          <h1 style={titleStyle}>Active Rooms</h1>
          <p style={detailStyle}>Live room telemetry from the rooms backend.</p>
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

      {state === 'ready' && (
        <>
          <section style={summaryStyle}>
            <Metric label="Rooms" value={String(rooms.length)} />
            <Metric label="Live / active" value={String(totals.live)} />
            <Metric label="Participants" value={String(totals.participants)} />
          </section>
          {rooms.length === 0 ? (
            <p style={detailStyle}>No rooms returned.</p>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Room</th>
                  <th style={thStyle}>Title</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Participants</th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((r, i) => (
                  <tr key={pick(r, ['id']) + i}>
                    <td style={tdStyle}>{pick(r, ['id'])}</td>
                    <td style={tdStyle}>{pick(r, ['title', 'name', 'topic'])}</td>
                    <td style={tdStyle}>{pick(r, ['status'])}</td>
                    <td style={tdStyle}>{participantCount(r)}</td>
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
