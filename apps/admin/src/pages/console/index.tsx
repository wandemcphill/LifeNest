import Link from 'next/link';
import type { CSSProperties } from 'react';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import { ConsoleLayout, consoleCardStyle } from '../../console/console-shell';

const VERIFICATION_LABELS: Record<string, string> = {
  self_declared: 'Self-declared',
  document_verified: 'Document verified',
  partnered: 'Partnered',
};

const ConsoleOverviewPage: ConsolePage = () => {
  const { organization, capabilities } = useConsoleAuth();

  if (!organization) {
    return (
      <ConsoleLayout title="Overview" eyebrow="Institution">
        <div style={consoleCardStyle}>Loading organization…</div>
      </ConsoleLayout>
    );
  }

  const verificationLabel =
    VERIFICATION_LABELS[organization.verificationTier] ?? organization.verificationTier;

  return (
    <ConsoleLayout
      title={organization.name}
      eyebrow="Overview"
      description="Your institution at a glance. Complete verification to unlock more capabilities."
      actions={
        <Link href="/console/verification" style={ctaStyle}>
          Verification
        </Link>
      }
    >
      <section style={metricsGridStyle}>
        <MetricCard label="Plan tier" value={organization.planTier} />
        <MetricCard label="Verification" value={verificationLabel} />
        <MetricCard label="Staff seats" value={String(organization.seatCount)} />
        <MetricCard label="Branches" value={String(organization.branchCount)} />
      </section>

      <section style={consoleCardStyle}>
        <h2 style={cardTitleStyle}>Enabled capabilities</h2>
        <p style={cardHintStyle}>
          Granted by your current plan tier. Upgrade in Billing to add more.
        </p>
        {capabilities.length === 0 ? (
          <p style={emptyStyle}>No capabilities granted yet.</p>
        ) : (
          <div style={chipRowStyle}>
            {capabilities.map((capability) => (
              <span key={capability} style={chipStyle}>
                {capability}
              </span>
            ))}
          </div>
        )}
      </section>

      <section style={consoleCardStyle}>
        <h2 style={cardTitleStyle}>Get set up</h2>
        <ul style={checklistStyle}>
          <li>
            <Link href="/console/profile" style={linkStyle}>
              Complete your profile &amp; add branches
            </Link>
          </li>
          <li>
            <Link href="/console/staff" style={linkStyle}>
              Invite staff to their seats
            </Link>
          </li>
          <li>
            <Link href="/console/verification" style={linkStyle}>
              Upload your license to raise your verification tier
            </Link>
          </li>
          <li>
            <Link href="/console/billing" style={linkStyle}>
              Review plans to unlock commerce, inventory &amp; analytics
            </Link>
          </li>
        </ul>
      </section>
    </ConsoleLayout>
  );
};

export default ConsoleOverviewPage;

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ ...consoleCardStyle, padding: 16 }}>
      <p style={metricLabelStyle}>{label}</p>
      <p style={metricValueStyle}>{value}</p>
    </div>
  );
}

const ctaStyle: CSSProperties = {
  minHeight: 38,
  display: 'inline-flex',
  alignItems: 'center',
  padding: '8px 14px',
  border: '1px solid #1F6E43',
  borderRadius: 7,
  color: '#1F6E43',
  fontSize: 14,
  fontWeight: 800,
  textDecoration: 'none',
};
const metricsGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
  gap: 12,
};
const metricLabelStyle: CSSProperties = {
  margin: 0,
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: 0.4,
  textTransform: 'uppercase',
  color: '#6B746C',
};
const metricValueStyle: CSSProperties = {
  margin: '6px 0 0',
  fontSize: 22,
  fontWeight: 800,
  textTransform: 'capitalize',
};
const cardTitleStyle: CSSProperties = { margin: 0, fontSize: 17, fontWeight: 800 };
const cardHintStyle: CSSProperties = { margin: '4px 0 12px', fontSize: 13, color: '#5D665F' };
const emptyStyle: CSSProperties = { margin: 0, fontSize: 13, color: '#6B746C' };
const chipRowStyle: CSSProperties = { display: 'flex', flexWrap: 'wrap', gap: 8 };
const chipStyle: CSSProperties = {
  padding: '5px 10px',
  borderRadius: 999,
  background: '#EAF2EC',
  color: '#1F6E43',
  fontSize: 12,
  fontWeight: 700,
};
const checklistStyle: CSSProperties = {
  margin: '4px 0 0',
  padding: '0 0 0 18px',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  fontSize: 14,
  lineHeight: 1.5,
};
const linkStyle: CSSProperties = { color: '#1F6E43', fontWeight: 700, textDecoration: 'none' };
