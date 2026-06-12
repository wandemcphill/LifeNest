import Link from 'next/link';
import { useState } from 'react';
import { MockDataBanner } from '../../components/MockDataBanner';
import { EscalationSystem, type EscalationCase, type EscalationLevel, type EscalationStatus } from '../../modules/support/escalation-system';

const escalationSystem = new EscalationSystem();

export default function SupportEscalationsPage() {
  const [cases, setCases] = useState<EscalationCase[]>(escalationSystem.queue);

  function updateCase(id: string, status: EscalationStatus) {
    setCases((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              status,
              owner: status === 'resolved' ? 'Closed' : item.owner,
            }
          : item,
      ),
    );
  }

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Ops</p>
          <h1 style={titleStyle}>Support Escalations</h1>
          <p style={detailStyle}>Queue items that need staff ownership, acknowledgement, and closure.</p>
        </div>
        <Link href="/" style={linkStyle}>
          Dashboard
        </Link>
      </header>

      <MockDataBanner detail="This escalation queue is sample data and is not connected to the live support system." />

      <section style={summaryStyle}>
        <Metric label="Open" value={String(cases.filter((item) => item.status === 'open').length)} />
        <Metric label="Assigned" value={String(cases.filter((item) => item.status === 'assigned').length)} />
        <Metric label="Resolved" value={String(cases.filter((item) => item.status === 'resolved').length)} />
      </section>

      <section style={gridStyle}>
        {cases.map((item) => {
          const route = escalationSystem.escalateRiskLevel(item.level);

          return (
            <article key={item.id} style={cardStyle}>
              <div style={cardHeaderStyle}>
                <div>
                  <strong style={cardTitleStyle}>{item.title}</strong>
                  <p style={cardTextStyle}>{item.summary}</p>
                </div>
                <span style={pillStyle(item.level)}>{levelLabel(item.level)}</span>
              </div>
              <div style={metaGridStyle}>
                <Meta label="Owner" value={item.owner} />
                <Meta label="Status" value={statusLabel(item.status)} />
              </div>
              <p style={cardNoteStyle}>{item.note}</p>
              <p style={routeStyle}>
                {route.routingTeam}: {route.nextStep}
              </p>
              <div style={buttonRowStyle}>
                <button type="button" onClick={() => updateCase(item.id, 'assigned')} style={buttonStyle(false)}>
                  Assign
                </button>
                <button type="button" onClick={() => updateCase(item.id, 'resolved')} style={buttonStyle(false)}>
                  Resolve
                </button>
                <button type="button" onClick={() => updateCase(item.id, 'open')} style={buttonStyle(false)}>
                  Reopen
                </button>
              </div>
            </article>
          );
        })}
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

function levelLabel(level: EscalationLevel) {
  switch (level) {
    case 'critical':
      return 'Critical';
    case 'high':
      return 'High';
    case 'medium':
      return 'Medium';
    default:
      return 'Low';
  }
}

function statusLabel(status: EscalationStatus) {
  switch (status) {
    case 'assigned':
      return 'Assigned';
    case 'resolved':
      return 'Resolved';
    default:
      return 'Open';
  }
}

function pillStyle(level: EscalationLevel) {
  const theme =
    level === 'critical'
      ? { background: '#FCE8E8', color: '#991B1B' }
      : level === 'high'
        ? { background: '#FFF1DE', color: '#8A4B12' }
        : level === 'medium'
          ? { background: '#FFF7D6', color: '#745706' }
          : { background: '#EAF6EE', color: '#166534' };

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
  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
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
  color: '#17211B',
  fontSize: 16,
} as const;

const cardTextStyle = {
  margin: '10px 0 0',
  color: '#5D665F',
  fontSize: 14,
  lineHeight: 1.45,
} as const;

const cardNoteStyle = {
  margin: '10px 0 0',
  color: '#344139',
  fontSize: 13,
  lineHeight: 1.45,
} as const;

const metaGridStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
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

const routeStyle = {
  margin: '10px 0 0',
  padding: '10px 12px',
  border: '1px solid #E1E5DD',
  borderRadius: 6,
  background: '#F8FAF6',
  color: '#344139',
  fontSize: 13,
  lineHeight: 1.45,
} as const;

const buttonRowStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
  marginTop: 14,
} as const;
