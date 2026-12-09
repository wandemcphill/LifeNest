import Link from 'next/link';
import { useRouter } from 'next/router';
import { type ReactNode, useEffect, useState } from 'react';

interface NavItem {
  readonly label: string;
  readonly href: string;
  readonly adminOnly?: boolean;
  readonly icon:
    | 'grid'
    | 'shield'
    | 'alert'
    | 'file'
    | 'badge'
    | 'stethoscope'
    | 'building'
    | 'flask'
    | 'pill'
    | 'store'
    | 'lock'
    | 'wallet'
    | 'radio'
    | 'users'
    | 'history'
    | 'radar'
    | 'activity';
}

interface NavGroup {
  readonly title: string;
  readonly items: readonly NavItem[];
}

export const ADMIN_NAV_GROUPS: readonly NavGroup[] = [
  {
    title: 'Overview',
    items: [{ label: 'Operations Dashboard', href: '/', icon: 'grid' }],
  },
  {
    title: 'Trust & Safety',
    items: [
      { label: 'Moderation Queue', href: '/moderation', icon: 'shield' },
      { label: 'Escalations & Visits', href: '/escalations', icon: 'alert' },
      { label: 'Reports', href: '/reports', icon: 'file' },
    ],
  },
  {
    title: 'Clinical & Commerce',
    items: [
      { label: 'Verifications', href: '/verifications', icon: 'badge' },
      { label: 'Professionals', href: '/professionals', icon: 'stethoscope', adminOnly: true },
      { label: 'Hospitals', href: '/hospitals', icon: 'building', adminOnly: true },
      { label: 'Laboratories', href: '/laboratories', icon: 'flask', adminOnly: true },
      { label: 'Pharmacies', href: '/pharmacies', icon: 'pill', adminOnly: true },
      { label: 'Storefronts', href: '/storefronts', icon: 'store', adminOnly: true },
    ],
  },
  {
    title: 'TrustCore & Treasury',
    items: [
      { label: 'Protected Transactions', href: '/protected-transactions', icon: 'lock' },
      { label: 'Finance & Refunds', href: '/finance', icon: 'wallet', adminOnly: true },
    ],
  },
  {
    title: 'Platform & Security',
    items: [
      { label: 'Live Rooms', href: '/rooms', icon: 'radio' },
      { label: 'Observability & Analytics', href: '/observability', icon: 'activity' },
      { label: 'Users & Sessions', href: '/users', icon: 'users', adminOnly: true },
      { label: 'Audit Log', href: '/audit', icon: 'history', adminOnly: true },
      { label: 'Security Signals', href: '/security', icon: 'radar', adminOnly: true },
    ],
  },
];

export function AdminShell({
  email,
  role,
  onLogout,
  children,
}: {
  email: string;
  role: string;
  onLogout: () => void;
  children: ReactNode;
}) {
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isAdmin = role === 'admin';

  useEffect(() => {
    setDrawerOpen(false);
  }, [router.asPath]);

  const visibleGroups = ADMIN_NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => isAdmin || !item.adminOnly),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="ln-shell">
      <div
        className="ln-drawer-backdrop"
        data-open={drawerOpen ? 'true' : 'false'}
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />

      <aside className="ln-sidebar" data-open={drawerOpen ? 'true' : 'false'} aria-label="Primary navigation">
        <div className="ln-sidebar-brand">
          <Link href="/" className="ln-brand-link">
            <span className="ln-brand-mark" aria-hidden="true">
              LN
            </span>
            <span>
              <span className="ln-brand-name">LifeNest</span>
              <span className="ln-brand-sub">Clinical &amp; Trust Ops</span>
            </span>
          </Link>
        </div>

        <nav className="ln-sidebar-nav">
          {visibleGroups.map((group) => (
            <div key={group.title}>
              <div className="ln-nav-group-label">{group.title}</div>
              <ul className="ln-nav-list">
                {group.items.map((item) => {
                  const active =
                    item.href === '/'
                      ? router.pathname === '/'
                      : router.pathname === item.href || router.pathname.startsWith(`${item.href}/`);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className="ln-nav-link"
                        data-active={active ? 'true' : 'false'}
                        aria-current={active ? 'page' : undefined}
                      >
                        <NavIcon kind={item.icon} />
                        <span>{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="ln-sidebar-footer">
          <div className="ln-operator-row">
            <span className="ln-operator-email" title={email}>
              {email}
            </span>
            <span className="ln-operator-role">{role}</span>
          </div>
          <button type="button" className="ln-signout-btn" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="ln-main-column">
        <header className="ln-mobile-bar">
          <button
            type="button"
            className="ln-mobile-menu-btn"
            onClick={() => setDrawerOpen((open) => !open)}
            aria-expanded={drawerOpen}
            aria-label="Toggle navigation menu"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
            </svg>
            Menu
          </button>
          <span className="ln-brand-name">LifeNest Ops</span>
          <button type="button" className="ln-mobile-menu-btn" onClick={onLogout}>
            Sign out
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}

function NavIcon({ kind }: { kind: NavItem['icon'] }) {
  const props = {
    className: 'ln-nav-icon',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  switch (kind) {
    case 'grid':
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...props}>
          <path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z" />
          <path d="M9.5 12l1.8 1.8 3.7-3.8" />
        </svg>
      );
    case 'alert':
      return (
        <svg {...props}>
          <path d="M12 9v4m0 4h.01" />
          <path d="M10.3 3.9L2.8 17.1A2 2 0 004.5 20h15a2 2 0 001.7-2.9L13.7 3.9a2 2 0 00-3.4 0z" />
        </svg>
      );
    case 'file':
      return (
        <svg {...props}>
          <path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8l-5-5z" />
          <path d="M14 3v5h5M9 13h6M9 17h4" />
        </svg>
      );
    case 'badge':
      return (
        <svg {...props}>
          <circle cx="12" cy="9" r="5" />
          <path d="M8.5 13.5L7 21l5-2.5L17 21l-1.5-7.5" />
        </svg>
      );
    case 'stethoscope':
      return (
        <svg {...props}>
          <path d="M5 4v5a5 5 0 0010 0V4M3 4h4M13 4h4" />
          <path d="M10 14v2a4 4 0 008 0v-2" />
          <circle cx="18" cy="12" r="2" />
        </svg>
      );
    case 'building':
      return (
        <svg {...props}>
          <path d="M4 21V5a2 2 0 012-2h12a2 2 0 012 2v16M9 21v-5h6v5M12 7v4M10 9h4" />
        </svg>
      );
    case 'flask':
      return (
        <svg {...props}>
          <path d="M9 3h6M10 3v5.5L5.2 17a2 2 0 001.7 3h10.2a2 2 0 001.7-3L14 8.5V3" />
          <path d="M7.5 14h9" />
        </svg>
      );
    case 'pill':
      return (
        <svg {...props}>
          <rect x="4" y="4" width="16" height="16" rx="4" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    case 'store':
      return (
        <svg {...props}>
          <path d="M4 9l1.5-5h13L20 9" />
          <path d="M5 9v10a1 1 0 001 1h12a1 1 0 001-1V9" />
          <path d="M4 9a3 3 0 006 0 3 3 0 006 0 3 3 0 004 0" />
        </svg>
      );
    case 'lock':
      return (
        <svg {...props}>
          <rect x="4" y="11" width="16" height="10" rx="2" />
          <path d="M8 11V7a4 4 0 018 0v4" />
        </svg>
      );
    case 'wallet':
      return (
        <svg {...props}>
          <rect x="3" y="6" width="18" height="13" rx="2" />
          <path d="M16 12.5h5M3 10h18" />
        </svg>
      );
    case 'radio':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="2.2" />
          <path d="M8.5 8.5a5 5 0 000 7M15.5 8.5a5 5 0 010 7M5.5 5.5a9.2 9.2 0 000 13M18.5 5.5a9.2 9.2 0 010 13" />
        </svg>
      );
    case 'users':
      return (
        <svg {...props}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3 20a6 6 0 0112 0M16 11a3 3 0 100-6M17 20a5 5 0 014 0" />
        </svg>
      );
    case 'history':
      return (
        <svg {...props}>
          <path d="M3 12a9 9 0 103-6.7L3 8" />
          <path d="M3 3v5h5M12 7v5l3 2" />
        </svg>
      );
    case 'radar':
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 12l6-4" />
        </svg>
      );
    case 'activity':
      return (
        <svg {...props}>
          <polyline points="22 12 18 12 15 20 9 4 6 12 2 12" />
        </svg>
      );
  }
}
