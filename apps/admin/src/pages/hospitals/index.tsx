import Link from 'next/link';
import { useState } from 'react';
import { MockDataBanner } from '../../components/MockDataBanner';
import { hospitalApprovals, type HospitalApprovalStatus } from '../../modules/hospitals/hospital-approvals';

type HospitalApproval = (typeof hospitalApprovals)[number];

export default function HospitalsPage() {
  const [hospitals, setHospitals] = useState<HospitalApproval[]>(hospitalApprovals);
  const totalServices = hospitals.reduce((total, item) => total + item.servicesListed, 0);

  function updateHospital(id: string, status: HospitalApprovalStatus) {
    setHospitals((current) => current.map((item) => (item.id === id ? { ...item, status } : item)));
  }

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Provider network</p>
          <h1 style={titleStyle}>Hospitals</h1>
          <p style={detailStyle}>Partner onboarding queue for approval, hold, and service coverage review.</p>
        </div>
        <Link href="/" style={linkStyle}>
          Dashboard
        </Link>
      </header>

      <MockDataBanner detail="The hospital onboarding queue is seeded with sample partners and is not connected to provider records." />

      <section style={summaryStyle}>
        <Metric label="Hospitals" value={String(hospitals.length)} />
        <Metric label="Services listed" value={String(totalServices)} />
        <Metric label="Approved" value={String(hospitals.filter((item) => item.status === 'approved').length)} />
      </section>

      <section style={gridStyle}>
        {hospitals.map((item) => (
          <article key={item.id} style={cardStyle}>
            <div style={cardHeaderStyle}>
              <div>
                <strong style={cardTitleStyle}>{item.hospital}</strong>
                <p style={cardTextStyle}>{item.servicesListed} services listed</p>
              </div>
              <span style={pillStyle(item.status)}>{statusLabel(item.status)}</span>
            </div>
            <p style={cardNoteStyle}>{item.note}</p>
            <div style={buttonRowStyle}>
              <button
                type="button"
                onClick={() => updateHospital(item.id, 'approved')}
                disabled={item.status === 'approved'}
                style={buttonStyle(item.status === 'approved')}
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => updateHospital(item.id, 'pending')}
                disabled={item.status === 'pending'}
                style={buttonStyle(item.status === 'pending')}
              >
                Pending
              </button>
              <button
                type="button"
                onClick={() => updateHospital(item.id, 'held')}
                disabled={item.status === 'held'}
                style={buttonStyle(item.status === 'held')}
              >
                Hold
              </button>
            </div>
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

function statusLabel(status: HospitalApprovalStatus) {
  switch (status) {
    case 'approved':
      return 'Approved';
    case 'held':
      return 'Held';
    default:
      return 'Pending';
  }
}

function pillStyle(status: HospitalApprovalStatus) {
  const theme =
    status === 'approved'
      ? { background: '#EAF6EE', color: '#166534' }
      : status === 'held'
        ? { background: '#FFF1DE', color: '#8A4B12' }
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

const buttonRowStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
  marginTop: 14,
} as const;
