import Link from 'next/link';
import { useMemo, useState } from 'react';
import { MockDataBanner } from '../../components/MockDataBanner';
import { pendingProfessionals } from '../../modules/verifications/verification-review';
import type { VerificationReviewStatus } from '../../modules/verifications/verification-review';

type VerificationItem = (typeof pendingProfessionals)[number];

export default function VerificationsPage() {
  const [reviews, setReviews] = useState<VerificationItem[]>(pendingProfessionals);
  const pendingCount = useMemo(() => reviews.filter((item) => item.status === 'pending').length, [reviews]);
  const approvedCount = useMemo(() => reviews.filter((item) => item.status === 'approved').length, [reviews]);
  const rejectedCount = useMemo(() => reviews.filter((item) => item.status === 'rejected').length, [reviews]);

  function updateReview(id: string, status: VerificationReviewStatus) {
    setReviews((current) => current.map((item) => (item.id === id ? { ...item, status } : item)));
  }

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Identity</p>
          <h1 style={titleStyle}>Pending Verifications</h1>
          <p style={detailStyle}>Provider onboarding snapshots that are ready for review.</p>
        </div>
        <Link href="/" style={linkStyle}>
          Dashboard
        </Link>
      </header>

      <MockDataBanner detail="This review queue is seeded with sample professionals and is not wired to the verification backend. The live verification API exists but is not used by this page." />

      <section style={summaryStyle}>
        <Metric label="Pending reviews" value={String(pendingCount)} />
        <Metric label="Approved" value={String(approvedCount)} />
        <Metric label="Rejected" value={String(rejectedCount)} />
        <Metric label="Service types" value={String(new Set(reviews.map((item) => item.role)).size)} />
      </section>

      <section style={gridStyle}>
        {reviews.map((item) => (
          <article key={item.name} style={cardStyle}>
            <div style={cardHeaderStyle}>
              <div>
                <strong style={cardTitleStyle}>{item.name}</strong>
                <p style={cardTextStyle}>{item.role}</p>
              </div>
              <span style={pillStyle(item.status)}>{statusLabel(item.status)}</span>
            </div>
            <div style={cardMetaStyle}>
              <Meta label="Specialty" value={item.specialty} />
              <Meta label="Submitted" value={item.submittedAt} />
            </div>
            <p style={cardNoteStyle}>{item.note}</p>
            <div style={buttonRowStyle}>
              <button
                type="button"
                onClick={() => updateReview(item.id, 'approved')}
                disabled={item.status === 'approved'}
                style={buttonStyle(item.status === 'approved')}
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => updateReview(item.id, 'pending')}
                disabled={item.status === 'pending'}
                style={buttonStyle(item.status === 'pending')}
              >
                Return
              </button>
              <button
                type="button"
                onClick={() => updateReview(item.id, 'rejected')}
                disabled={item.status === 'rejected'}
                style={buttonStyle(item.status === 'rejected')}
              >
                Reject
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
    <div style={metaItemStyle}>
      <div style={metaLabelStyle}>{label}</div>
      <div style={metaValueStyle}>{value}</div>
    </div>
  );
}

function statusLabel(status: VerificationReviewStatus) {
  switch (status) {
    case 'approved':
      return 'Approved';
    case 'rejected':
      return 'Rejected';
    default:
      return 'Pending';
  }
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
  alignItems: 'center',
} as const;

const cardTitleStyle = {
  color: '#17211B',
  fontSize: 16,
} as const;

const cardMetaStyle = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
  gap: 8,
  marginTop: 12,
} as const;

const metaItemStyle = {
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

function pillStyle(status: VerificationReviewStatus) {
  const theme =
    status === 'approved'
      ? { background: '#EAF6EE', color: '#166534' }
      : status === 'rejected'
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

const cardTextStyle = {
  margin: '6px 0 0',
  color: '#344139',
  fontSize: 14,
  fontWeight: 700,
} as const;

const cardNoteStyle = {
  margin: '10px 0 0',
  color: '#5D665F',
  fontSize: 13,
  lineHeight: 1.45,
} as const;

const buttonRowStyle = {
  display: 'flex',
  flexWrap: 'wrap',
  gap: 8,
  marginTop: 14,
} as const;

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
