import Link from 'next/link';
import { useState, type Dispatch, type SetStateAction } from 'react';
import { MockDataBanner } from '../../components/MockDataBanner';
import { liveRooms } from '../../modules/rooms/live-rooms';
import type { LiveRoomStatus } from '../../modules/rooms/live-rooms';

type LiveRoom = (typeof liveRooms)[number];

export default function RoomsPage() {
  const [rooms, setRooms] = useState<LiveRoom[]>(liveRooms);

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Community</p>
          <h1 style={titleStyle}>Active Rooms</h1>
          <p style={detailStyle}>Live room snapshot for room health and participant visibility.</p>
        </div>
        <Link href="/" style={linkStyle}>
          Dashboard
        </Link>
      </header>

      <MockDataBanner detail="Room counts, participants, and live status are sample data, not real-time room telemetry." />

      <section style={summaryStyle}>
        <Metric label="Rooms" value={String(rooms.length)} />
        <Metric label="Participants" value={String(totalParticipants(rooms))} />
        <Metric label="Live" value={String(rooms.filter((room) => room.status === 'live').length)} />
        <Metric label="Review" value={String(rooms.filter((room) => room.status === 'review').length)} />
      </section>

      <section style={gridStyle}>
        {rooms.map((room) => (
          <article key={room.id} style={cardStyle}>
            <div style={cardHeaderStyle}>
              <div>
                <strong style={cardTitleStyle}>{room.title}</strong>
                <p style={cardTextStyle}>{room.participants} participants connected</p>
              </div>
              <span style={pillStyle(room.status)}>{roomStatusLabel(room.status)}</span>
            </div>
            <p style={cardNoteStyle}>{room.note}</p>
            <div style={metaGridStyle}>
              <Meta label="Host" value={room.host} />
              <Meta label="Participants" value={String(room.participants)} />
            </div>
            <div style={buttonRowStyle}>
              <button
                type="button"
                onClick={() => updateRoomStatus(setRooms, room.id, 'live')}
                disabled={room.status === 'live'}
                style={buttonStyle(room.status === 'live')}
              >
                Set live
              </button>
              <button
                type="button"
                onClick={() => updateRoomStatus(setRooms, room.id, 'review')}
                disabled={room.status === 'review'}
                style={buttonStyle(room.status === 'review')}
              >
                Send to review
              </button>
              <button
                type="button"
                onClick={() => updateRoomStatus(setRooms, room.id, 'upcoming')}
                disabled={room.status === 'upcoming'}
                style={buttonStyle(room.status === 'upcoming')}
              >
                Mark upcoming
              </button>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div style={metaStyle}>
      <div style={metaLabelStyle}>{label}</div>
      <div style={metaValueStyle}>{value}</div>
    </div>
  );
}

function updateRoomStatus(
  setRooms: Dispatch<SetStateAction<LiveRoom[]>>,
  roomId: string,
  status: LiveRoomStatus,
) {
  setRooms((current) => current.map((room) => (room.id === roomId ? { ...room, status } : room)));
}

function roomStatusLabel(status: LiveRoomStatus) {
  switch (status) {
    case 'live':
      return 'Live';
    case 'review':
      return 'Review';
    default:
      return 'Upcoming';
  }
}

function totalParticipants(rooms: LiveRoom[]) {
  return rooms.reduce((total, room) => total + room.participants, 0);
}

function pillStyle(status: LiveRoomStatus) {
  const theme =
    status === 'live'
      ? { background: '#EAF6EE', color: '#166534' }
      : status === 'review'
        ? { background: '#FCE8E8', color: '#991B1B' }
        : { background: '#FFF7D6', color: '#745706' };

  return {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: 24,
    padding: '4px 8px',
    borderRadius: 999,
    background: theme.background,
    color: theme.color,
    fontSize: 12,
    fontWeight: 800,
  } as const;
}

function buttonStyle(disabled: boolean) {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: 34,
    padding: '7px 10px',
    border: '1px solid #B9C8B8',
    borderRadius: 6,
    background: disabled ? '#EEF1EC' : '#FFFFFF',
    color: disabled ? '#778176' : '#223027',
    fontSize: 13,
    fontWeight: 800,
    cursor: disabled ? 'not-allowed' : 'pointer',
  } as const;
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

const titleStyle = {
  margin: 0,
  color: '#17211B',
  fontSize: 32,
  lineHeight: 1.15,
} as const;

const detailStyle = {
  margin: '10px 0 0',
  color: '#5D665F',
  fontSize: 15,
  lineHeight: 1.5,
} as const;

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
} as const;

const summaryStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
  gap: 12,
  marginBottom: 16,
} as const;

const metricStyle = {
  padding: 16,
  border: '1px solid #DDE3DA',
  borderRadius: 8,
  background: '#FFFFFF',
} as const;

const metricLabelStyle = {
  color: '#637065',
  fontSize: 12,
  fontWeight: 800,
  textTransform: 'uppercase' as const,
} as const;

const metricValueStyle = {
  marginTop: 6,
  color: '#17211B',
  fontSize: 28,
  fontWeight: 800,
} as const;

const gridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
  gap: 12,
} as const;

const cardStyle = {
  padding: 16,
  border: '1px solid #DDE3DA',
  borderRadius: 8,
  background: '#FFFFFF',
  boxShadow: '0 1px 2px rgba(22, 33, 27, 0.05)',
} as const;

const cardHeaderStyle = {
  display: 'flex',
  justifyContent: 'space-between',
  gap: 10,
  alignItems: 'flex-start',
} as const;

const cardTitleStyle = {
  display: 'block',
  color: '#17211B',
  fontSize: 16,
} as const;

const cardTextStyle = {
  margin: '10px 0 0',
  color: '#5D665F',
  fontSize: 14,
} as const;

const cardNoteStyle = {
  margin: '10px 0 0',
  color: '#344139',
  fontSize: 13,
  lineHeight: 1.45,
} as const;

const metaGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
  gap: 8,
  marginTop: 12,
} as const;

const metaStyle = {
  padding: 10,
  border: '1px solid #E3E8E1',
  borderRadius: 6,
  background: '#FBFCFA',
} as const;

const metaLabelStyle = {
  color: '#637065',
  fontSize: 11,
  fontWeight: 800,
  textTransform: 'uppercase' as const,
} as const;

const metaValueStyle = {
  marginTop: 6,
  color: '#253028',
  fontSize: 13,
  fontWeight: 700,
  lineHeight: 1.4,
} as const;

const buttonRowStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
  marginTop: 14,
} as const;
