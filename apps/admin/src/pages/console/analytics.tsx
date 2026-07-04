import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import type { OrgBooking, OrgSalesSummary } from '@lifenest/contracts';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import { getSalesSummary, listBookings } from '../../console/console-api';
import {
  CapabilityGate,
  ConsoleLayout,
  consoleCardStyle,
  consoleMetricLabelStyle,
} from '../../console/console-shell';

type LoadState = 'loading' | 'ready' | 'error';

const ConsoleAnalyticsPage: ConsolePage = () => {
  const { organization, authorizedRequest } = useConsoleAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading analytics…');
  const [summary, setSummary] = useState<OrgSalesSummary>();
  const [bookings, setBookings] = useState<OrgBooking[]>([]);

  const orgId = organization?.id;

  const load = useCallback(async () => {
    if (!orgId) {
      return;
    }
    setState('loading');
    try {
      const [sales, bk] = await authorizedRequest((token) =>
        Promise.all([getSalesSummary(token, orgId), listBookings(token, orgId)]),
      );
      setSummary(sales);
      setBookings(bk);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load analytics.');
    }
  }, [authorizedRequest, orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const statusCounts = bookings.reduce<Record<string, number>>((acc, booking) => {
    acc[booking.status] = (acc[booking.status] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <ConsoleLayout
      title="Sales analytics"
      eyebrow="Insights"
      description="Recognized revenue from paid and completed bookings."
      actions={
        <button type="button" onClick={() => void load()} style={refreshStyle}>
          Refresh
        </button>
      }
    >
      <CapabilityGate capability="analytics">
        {state === 'loading' && <p style={mutedStyle}>{message}</p>}
        {state === 'error' && (
          <p style={errorStyle} role="alert">
            {message}{' '}
            <button type="button" onClick={() => void load()} style={inlineButtonStyle}>
              Retry
            </button>
          </p>
        )}
        {state === 'ready' && summary && (
          <>
            <section style={metricsGridStyle}>
              <Metric label="Gross revenue" value={`₦${summary.grossNgn.toLocaleString()}`} />
              <Metric label="Platform commission" value={`₦${summary.commissionNgn.toLocaleString()}`} />
              <Metric label="Net to you" value={`₦${summary.netNgn.toLocaleString()}`} accent />
              <Metric label="Recognized bookings" value={String(summary.bookingsCount)} />
            </section>

            <section style={consoleCardStyle}>
              <h2 style={cardTitleStyle}>Bookings by status</h2>
              {bookings.length === 0 ? (
                <p style={mutedStyle}>No bookings recorded yet.</p>
              ) : (
                <div style={chipRowStyle}>
                  {Object.entries(statusCounts).map(([status, count]) => (
                    <span key={status} style={chipStyle}>
                      <strong>{count}</strong> {status.replace(/_/g, ' ')}
                    </span>
                  ))}
                </div>
              )}
            </section>

            <section style={consoleCardStyle}>
              <h2 style={cardTitleStyle}>Reporting window</h2>
              <p style={mutedStyle}>
                {formatDate(summary.periodStart)} → {formatDate(summary.periodEnd)}
              </p>
              <p style={{ ...mutedStyle, marginTop: 6 }}>
                Revenue is recognized when a booking is paid or completed. Commission is
                illustrative until the economy config is wired; escrow remains the source of
                truth for settled funds.
              </p>
            </section>
          </>
        )}
      </CapabilityGate>
    </ConsoleLayout>
  );
};

export default ConsoleAnalyticsPage;

function Metric({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div style={{ ...consoleCardStyle, padding: 16, ...(accent ? accentCardStyle : {}) }}>
      <p style={consoleMetricLabelStyle}>{label}</p>
      <p style={{ ...metricValueStyle, ...(accent ? { color: '#1F6E43' } : {}) }}>{value}</p>
    </div>
  );
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toISOString().slice(0, 10);
}

const cardTitleStyle: CSSProperties = { margin: '0 0 10px', fontSize: 17, fontWeight: 800 };
const metricsGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
  gap: 12,
};
const metricValueStyle: CSSProperties = { margin: '6px 0 0', fontSize: 24, fontWeight: 800 };
const accentCardStyle: CSSProperties = { borderColor: '#1F6E43' };
const mutedStyle: CSSProperties = { margin: 0, fontSize: 13, color: '#6B746C' };
const errorStyle: CSSProperties = { margin: 0, fontSize: 13, color: '#8A2318', fontWeight: 600 };
const inlineButtonStyle: CSSProperties = {
  border: 'none',
  background: 'none',
  color: '#1F6E43',
  fontWeight: 800,
  cursor: 'pointer',
  textDecoration: 'underline',
};
const refreshStyle: CSSProperties = {
  minHeight: 36,
  padding: '7px 14px',
  border: '1px solid #B9C8B8',
  borderRadius: 7,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 14,
  fontWeight: 800,
  cursor: 'pointer',
};
const chipRowStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8 };
const chipStyle: CSSProperties = {
  padding: '5px 12px',
  borderRadius: 999,
  background: '#EAF2EC',
  color: '#40493F',
  fontSize: 13,
  fontWeight: 600,
  textTransform: 'capitalize',
};
