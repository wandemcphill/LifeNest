import { useCallback, useState, type CSSProperties } from 'react';
import {
  INSTITUTION_PLAN_CAPABILITIES,
  INSTITUTION_PLAN_TIERS,
  type InstitutionPlanTier,
} from '@lifenest/contracts';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import { setOrganizationPlan } from '../../console/console-api';
import { ConsoleLayout, consoleCardStyle } from '../../console/console-shell';

const PLAN_BLURB: Record<InstitutionPlanTier, string> = {
  free: 'Commission-only. Profile and bookings to get discovered.',
  starter: 'For small clinics & pharmacies — commerce, inventory, and sales analytics.',
  professional: 'Telemedicine, prescriptions, lab orders, multi-branch, promoted placement.',
  enterprise: 'Hospitals & NGOs — Life Network, emergency requests, API access, unlimited seats.',
};

const ConsoleBillingPage: ConsolePage = () => {
  const { organization, authorizedRequest, selectOrganization } = useConsoleAuth();
  const [busy, setBusy] = useState<InstitutionPlanTier>();
  const [message, setMessage] = useState<string>();
  const [error, setError] = useState<string>();

  const currentTier = organization?.planTier;
  const orgId = organization?.id;

  const changePlan = useCallback(
    async (tier: InstitutionPlanTier) => {
      if (!orgId || tier === currentTier) {
        return;
      }
      setBusy(tier);
      setMessage(undefined);
      setError(undefined);
      try {
        await authorizedRequest((token) => setOrganizationPlan(token, orgId, tier));
        // Re-hydrate org + capabilities so the whole console reflects the change.
        await selectOrganization(orgId);
        setMessage(`Plan changed to ${tier}.`);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not change plan.');
      } finally {
        setBusy(undefined);
      }
    },
    [authorizedRequest, currentTier, orgId, selectOrganization],
  );

  return (
    <ConsoleLayout
      title="Billing & plan"
      eyebrow="Subscription"
      description="Your plan tier decides which capabilities are unlocked. Prices are set with your account manager."
    >
      {message && <p style={successStyle}>{message}</p>}
      {error && (
        <p style={errorStyle} role="alert">
          {error}
        </p>
      )}
      <section style={planGridStyle}>
        {INSTITUTION_PLAN_TIERS.map((tier) => {
          const active = tier === currentTier;
          return (
            <article
              key={tier}
              style={{ ...consoleCardStyle, ...(active ? activePlanStyle : {}) }}
            >
              <div style={planHeaderStyle}>
                <h2 style={planTitleStyle}>{tier}</h2>
                {active && <span style={currentBadgeStyle}>Current</span>}
              </div>
              <p style={blurbStyle}>{PLAN_BLURB[tier]}</p>
              <ul style={capListStyle}>
                {INSTITUTION_PLAN_CAPABILITIES[tier].map((capability) => (
                  <li key={capability} style={capItemStyle}>
                    {capability}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                disabled={active || busy === tier}
                onClick={() => void changePlan(tier)}
                style={active ? currentButtonStyle : switchButtonStyle}
              >
                {active ? 'Current plan' : busy === tier ? 'Switching…' : `Switch to ${tier}`}
              </button>
            </article>
          );
        })}
      </section>
      <p style={noteStyle}>
        Downgrades are blocked if your current seats or branches exceed the target
        plan&rsquo;s limits — remove them first.
      </p>
    </ConsoleLayout>
  );
};

export default ConsoleBillingPage;

const successStyle: CSSProperties = {
  margin: 0,
  padding: '9px 12px',
  borderRadius: 8,
  background: '#E7F0E9',
  color: '#1F6E43',
  fontSize: 13,
  fontWeight: 700,
};
const errorStyle: CSSProperties = {
  margin: 0,
  padding: '9px 12px',
  borderRadius: 8,
  background: '#FCEBEA',
  color: '#8A2318',
  fontSize: 13,
  fontWeight: 700,
};
const planGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
  gap: 14,
};
const activePlanStyle: CSSProperties = { borderColor: '#1F6E43', boxShadow: '0 0 0 1px #1F6E43 inset' };
const planHeaderStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
};
const planTitleStyle: CSSProperties = {
  margin: 0,
  fontSize: 18,
  fontWeight: 800,
  textTransform: 'capitalize',
};
const currentBadgeStyle: CSSProperties = {
  padding: '2px 8px',
  borderRadius: 999,
  background: '#1F6E43',
  color: '#FFFFFF',
  fontSize: 11,
  fontWeight: 800,
};
const blurbStyle: CSSProperties = { margin: '8px 0 12px', fontSize: 13, color: '#5D665F', lineHeight: 1.5 };
const capListStyle: CSSProperties = {
  margin: '0 0 14px',
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexWrap: 'wrap',
  gap: 6,
};
const capItemStyle: CSSProperties = {
  padding: '3px 8px',
  borderRadius: 999,
  background: '#EEF2EC',
  color: '#40493F',
  fontSize: 11,
  fontWeight: 700,
};
const switchButtonStyle: CSSProperties = {
  width: '100%',
  minHeight: 38,
  border: '1px solid #1F6E43',
  borderRadius: 7,
  background: '#1F6E43',
  color: '#FFFFFF',
  fontSize: 14,
  fontWeight: 800,
  cursor: 'pointer',
  textTransform: 'capitalize',
};
const currentButtonStyle: CSSProperties = {
  ...switchButtonStyle,
  background: '#FFFFFF',
  color: '#6B746C',
  borderColor: '#C7D0C5',
  cursor: 'default',
};
const noteStyle: CSSProperties = { margin: 0, fontSize: 12, color: '#6B746C' };
