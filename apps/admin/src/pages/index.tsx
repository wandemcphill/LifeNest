import Link from 'next/link';
import { useAdminAuth } from '../modules/auth/admin-auth';

type LiveCard = {
  title: string;
  href: string;
  label: string;
  detail: string;
  adminOnly?: boolean;
};

const liveCards: readonly LiveCard[] = [
  {
    title: 'Moderation Queue',
    href: '/moderation',
    label: 'Trust and safety',
    detail: 'Review live moderation cases, amplification holds, and misinformation signals.',
  },
  {
    title: 'Escalations',
    href: '/escalations',
    label: 'Severity and visit safety',
    detail: 'Moderation severity, escalation signals, and visit-safety admin notes.',
  },
  {
    title: 'Verifications',
    href: '/verifications',
    label: 'Identity',
    detail: 'Verification requests loaded from the review API.',
  },
  {
    title: 'Hospitals',
    href: '/hospitals',
    label: 'Medical review',
    detail: 'Hospital directory with approve, reject, and suspend actions. Admin role required.',
    adminOnly: true,
  },
  {
    title: 'Laboratories',
    href: '/laboratories',
    label: 'Medical review',
    detail: 'Laboratory directory with the same review actions as hospitals. Admin role required.',
    adminOnly: true,
  },
  {
    title: 'Pharmacies',
    href: '/pharmacies',
    label: 'Medical review',
    detail: 'Pharmacy verification review, including suspend, revoke, and expire. Admin role required.',
    adminOnly: true,
  },
  {
    title: 'Protected Transactions',
    href: '/protected-transactions',
    label: 'TrustCore',
    detail: 'Escrow monitoring, disputes, and protected payout visibility.',
  },
  {
    title: 'Finance',
    href: '/finance',
    label: 'Settlements and payouts',
    detail: 'Settlement commands, payout transitions, and reconciliation reports. Admin role required.',
    adminOnly: true,
  },
  {
    title: 'Rooms',
    href: '/rooms',
    label: 'Live rooms',
    detail: 'Active rooms and replay operations from the analytics and rooms APIs.',
  },
  {
    title: 'Users',
    href: '/users',
    label: 'Administration',
    detail: 'Member profiles and refresh-session revoke. Admin role required.',
    adminOnly: true,
  },
  {
    title: 'Audit log',
    href: '/audit',
    label: 'Administration',
    detail: 'Recent audit events from the audit API. Admin role required.',
    adminOnly: true,
  },
  {
    title: 'Reports',
    href: '/reports',
    label: 'Member reports',
    detail: 'Member reports plus payment and escrow reconciliation report detail.',
  },
];

export default function Dashboard() {
  const { session } = useAdminAuth();
  const isAdmin = session?.user.role === 'admin';
  const cards = liveCards.filter((card) => isAdmin || !card.adminOnly);

  return (
    <main
      style={{
        minHeight: '100vh',
        padding: 32,
        background: '#F6F7F4',
        color: '#1F2923',
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <header
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 20,
          flexWrap: 'wrap',
          marginBottom: 24,
        }}
      >
        <div>
          <p
            style={{
              margin: '0 0 8px',
              color: '#647067',
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: 0,
              textTransform: 'uppercase',
            }}
          >
            LifeNest Admin
          </p>
          <h1 style={{ margin: 0, color: '#17211B', fontSize: 34, lineHeight: 1.1 }}>
            Operations Dashboard
          </h1>
          <p style={{ maxWidth: 640, margin: '8px 0 0', color: '#5D665F', fontSize: 14, lineHeight: 1.45 }}>
            Each card opens a live console. Counts stay on those pages and come only from the API response.
          </p>
        </div>
      </header>

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))',
          gap: 16,
        }}
      >
        {cards.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            style={{
              display: 'block',
              minHeight: 148,
              padding: 18,
              border: '1px solid #DDE3DA',
              borderRadius: 8,
              background: 'white',
              color: '#1F2923',
              textDecoration: 'none',
              boxShadow: '0 1px 2px rgba(22, 33, 27, 0.05)',
            }}
          >
            <div style={{ color: '#637065', fontSize: 12, fontWeight: 800 }}>{card.label}</div>
            <h2 style={{ margin: '10px 0 0', color: '#17211B', fontSize: 19, lineHeight: 1.25 }}>
              {card.title}
            </h2>
            <p style={{ margin: '10px 0 0', color: '#5D665F', fontSize: 13, lineHeight: 1.45 }}>
              {card.detail}
            </p>
          </Link>
        ))}
      </section>
    </main>
  );
}
