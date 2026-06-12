import Link from 'next/link';
import { useMemo, useState } from 'react';
import { MockDataBanner } from '../../components/MockDataBanner';
import { ReportsService } from '../../modules/reports/reports.service';

type ReportItem = {
  id: string;
  title: string;
  reason: string;
  status: 'open' | 'resolved';
};

const reportsService = new ReportsService();

const initialReports: ReportItem[] = [
  { id: 'rpt-204', title: 'False health claim', reason: 'medical_misinformation', status: 'open' },
  { id: 'rpt-211', title: 'Harassment report', reason: 'harmful_language', status: 'open' },
  { id: 'rpt-238', title: 'Repeat spam escalation', reason: 'spam', status: 'open' },
];

export default function ReportsPage() {
  const [reports, setReports] = useState(initialReports);
  const openCount = useMemo(() => reports.filter((report) => report.status === 'open').length, [reports]);
  const resolvedCount = reports.length - openCount;

  function resolveReport(id: string) {
    reportsService.resolveReport(id);
    setReports((current) =>
      current.map((report) => (report.id === id ? { ...report, status: 'resolved' } : report)),
    );
  }

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Safety review</p>
          <h1 style={titleStyle}>Reports</h1>
          <p style={detailStyle}>A simple operational view for report resolution follow-through.</p>
        </div>
        <Link href="/" style={linkStyle}>
          Dashboard
        </Link>
      </header>

      <MockDataBanner detail="This report queue is seeded with sample cases and is not connected to the moderation backend." />

      <section style={summaryStyle}>
        <Metric label="Open" value={String(openCount)} />
        <Metric label="Resolved" value={String(resolvedCount)} />
      </section>

      <section style={gridStyle}>
        {reports.map((report) => (
          <article key={report.id} style={cardStyle}>
            <div style={cardHeaderStyle}>
              <div>
                <strong style={cardTitleStyle}>{report.title}</strong>
                <p style={cardTextStyle}>{report.reason}</p>
              </div>
              <span style={pillStyle(report.status)}>{report.status}</span>
            </div>
            <button
              type="button"
              onClick={() => resolveReport(report.id)}
              disabled={report.status === 'resolved'}
              style={buttonStyle(report.status === 'resolved')}
            >
              {report.status === 'resolved' ? 'Resolved' : 'Resolve report'}
            </button>
          </article>
        ))}
      </section>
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

function pillStyle(status: ReportItem['status']) {
  return status === 'resolved'
    ? ({
        display: 'inline-flex',
        alignItems: 'center',
        minHeight: 24,
        padding: '4px 8px',
        borderRadius: 999,
        background: '#EAF6EE',
        color: '#166534',
        fontSize: 12,
        fontWeight: 800,
      } as const)
    : ({
        display: 'inline-flex',
        alignItems: 'center',
        minHeight: 24,
        padding: '4px 8px',
        borderRadius: 999,
        background: '#FFF7D6',
        color: '#745706',
        fontSize: 12,
        fontWeight: 800,
      } as const);
}

function buttonStyle(disabled: boolean) {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    minHeight: 34,
    marginTop: 14,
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
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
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
  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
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
  margin: '8px 0 0',
  color: '#5D665F',
  fontSize: 13,
  lineHeight: 1.45,
} as const;
