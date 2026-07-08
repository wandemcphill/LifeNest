import Link from 'next/link';
import { useRouter } from 'next/router';
import type { CSSProperties, ReactNode } from 'react';
import type { OrgCapability } from '@lifenest/contracts';
import { useConsoleAuth } from './console-auth';

interface NavItem {
  readonly href: string;
  readonly label: string;
  // When set, the item only renders if the org holds this capability.
  readonly capability?: OrgCapability;
}

// Desktop-first institution console navigation. Capability-gated by plan tier so
// a Free org never sees commerce/inventory/analytics it cannot use.
const NAV_ITEMS: readonly NavItem[] = [
  { href: '/console', label: 'Overview' },
  { href: '/console/assistant', label: 'Setup copilot' },
  { href: '/console/profile', label: 'Profile & branches', capability: 'profile' },
  { href: '/console/staff', label: 'Staff & seats' },
  { href: '/console/services', label: 'Services & bookings', capability: 'bookings' },
  { href: '/console/content-licenses', label: 'Content licensing', capability: 'commerce' },
  { href: '/console/prescriptions', label: 'Prescriptions', capability: 'prescriptions' },
  { href: '/console/routing', label: 'Prescription routing', capability: 'telemedicine' },
  { href: '/console/inventory', label: 'Inventory', capability: 'inventory' },
  { href: '/console/analytics', label: 'Sales analytics', capability: 'analytics' },
  { href: '/console/verification', label: 'Verification' },
  { href: '/console/billing', label: 'Billing & plan' },
];

export function ConsoleLayout({
  title,
  eyebrow,
  description,
  actions,
  children,
}: {
  title: string;
  eyebrow?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  const { organization, capabilities, session, logout } = useConsoleAuth();

  const visibleNav = NAV_ITEMS.filter(
    (item) => !item.capability || capabilities.includes(item.capability),
  );

  return (
    <div style={frameStyle}>
      <aside style={sidebarStyle}>
        <div style={brandStyle}>
          <span style={brandMarkStyle}>LN</span>
          <div>
            <p style={brandTitleStyle}>Institution Console</p>
            <p style={brandOrgStyle}>{organization?.name ?? 'No organization'}</p>
          </div>
        </div>
        <nav style={navStyle}>
          {visibleNav.map((item) => {
            const active =
              item.href === '/console'
                ? router.pathname === '/console'
                : router.pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                style={{ ...navLinkStyle, ...(active ? navLinkActiveStyle : {}) }}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div style={sidebarFooterStyle}>
          {organization && (
            <span style={planBadgeStyle}>{organization.planTier.toUpperCase()} plan</span>
          )}
          <span style={sidebarUserStyle}>{session?.user.email}</span>
          <button type="button" onClick={() => void logout()} style={logoutButtonStyle}>
            Sign out
          </button>
        </div>
      </aside>

      <main style={mainStyle}>
        <header style={headerStyle}>
          <div>
            {eyebrow && <p style={eyebrowStyle}>{eyebrow}</p>}
            <h1 style={titleStyle}>{title}</h1>
            {description && <p style={descriptionStyle}>{description}</p>}
          </div>
          {actions && <div style={actionsStyle}>{actions}</div>}
        </header>
        {children}
      </main>
    </div>
  );
}

// Guards a block of UI behind a capability. Renders a plan-upgrade nudge when the
// org lacks it — never a raw blank, so the surface is discoverable.
export function CapabilityGate({
  capability,
  children,
  fallback,
}: {
  capability: OrgCapability;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { hasCapability } = useConsoleAuth();
  if (hasCapability(capability)) {
    return <>{children}</>;
  }
  return (
    <>
      {fallback ?? (
        <div style={upgradeCardStyle} role="note">
          <strong style={{ fontSize: 15 }}>Not included in your plan</strong>
          <p style={{ margin: '6px 0 0', color: '#5D665F', fontSize: 13 }}>
            The <code>{capability}</code> capability requires a higher plan tier.{' '}
            <Link href="/console/billing" style={{ color: '#1F6E43', fontWeight: 700 }}>
              View plans
            </Link>
            .
          </p>
        </div>
      )}
    </>
  );
}

export const consoleCardStyle: CSSProperties = {
  padding: 18,
  border: '1px solid #DDE3DA',
  borderRadius: 10,
  background: '#FFFFFF',
};

export const consoleMetricLabelStyle: CSSProperties = {
  fontSize: 12,
  fontWeight: 700,
  letterSpacing: 0.4,
  textTransform: 'uppercase',
  color: '#6B746C',
};

export const consoleInputStyle: CSSProperties = {
  minHeight: 38,
  padding: '8px 10px',
  border: '1px solid #C7D0C5',
  borderRadius: 6,
  fontSize: 14,
};

export const consolePrimaryButtonStyle: CSSProperties = {
  minHeight: 38,
  padding: '8px 16px',
  border: '1px solid #1F6E43',
  borderRadius: 6,
  background: '#1F6E43',
  color: '#FFFFFF',
  fontSize: 14,
  fontWeight: 800,
  cursor: 'pointer',
};

const FONT =
  'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

const frameStyle: CSSProperties = {
  minHeight: '100vh',
  display: 'grid',
  gridTemplateColumns: '260px 1fr',
  background: '#F6F7F4',
  color: '#1F2923',
  fontFamily: FONT,
};

const sidebarStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 18,
  padding: '22px 16px',
  borderRight: '1px solid #DDE3DA',
  background: '#FFFFFF',
  position: 'sticky',
  top: 0,
  height: '100vh',
};

const brandStyle: CSSProperties = { display: 'flex', gap: 10, alignItems: 'center' };
const brandMarkStyle: CSSProperties = {
  display: 'grid',
  placeItems: 'center',
  width: 36,
  height: 36,
  borderRadius: 8,
  background: '#1F6E43',
  color: '#FFFFFF',
  fontWeight: 900,
  fontSize: 14,
};
const brandTitleStyle: CSSProperties = { margin: 0, fontSize: 13, fontWeight: 800 };
const brandOrgStyle: CSSProperties = { margin: 0, fontSize: 12, color: '#6B746C' };

const navStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 2, flex: 1 };
const navLinkStyle: CSSProperties = {
  padding: '9px 12px',
  borderRadius: 7,
  fontSize: 14,
  fontWeight: 600,
  color: '#344139',
  textDecoration: 'none',
};
const navLinkActiveStyle: CSSProperties = { background: '#E7F0E9', color: '#1F6E43', fontWeight: 800 };

const sidebarFooterStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
  paddingTop: 14,
  borderTop: '1px solid #EDF1EC',
};
const planBadgeStyle: CSSProperties = {
  alignSelf: 'flex-start',
  padding: '3px 8px',
  borderRadius: 999,
  background: '#EAF2EC',
  color: '#1F6E43',
  fontSize: 11,
  fontWeight: 800,
  letterSpacing: 0.4,
};
const sidebarUserStyle: CSSProperties = { fontSize: 12, color: '#6B746C', wordBreak: 'break-all' };
const logoutButtonStyle: CSSProperties = {
  minHeight: 32,
  border: '1px solid #B9C8B8',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 13,
  fontWeight: 800,
  cursor: 'pointer',
};

const mainStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 18,
  padding: '28px 32px',
  maxWidth: 1080,
};
const headerStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'flex-start',
  gap: 16,
  flexWrap: 'wrap',
};
const eyebrowStyle: CSSProperties = {
  margin: 0,
  fontSize: 12,
  fontWeight: 800,
  letterSpacing: 0.6,
  textTransform: 'uppercase',
  color: '#1F6E43',
};
const titleStyle: CSSProperties = { margin: '4px 0 0', fontSize: 26, fontWeight: 800 };
const descriptionStyle: CSSProperties = { margin: '6px 0 0', color: '#5D665F', fontSize: 14 };
const actionsStyle: CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap' };
const upgradeCardStyle: CSSProperties = {
  padding: 16,
  border: '1px dashed #C7D0C5',
  borderRadius: 10,
  background: '#FBFCFA',
};
