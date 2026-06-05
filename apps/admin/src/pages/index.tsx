import Link from 'next/link';

const cards = [
  {
    title: 'Protected Transactions',
    href: '/protected-transactions',
    metric: 'TrustCore',
    detail: 'Escrow monitoring, disputes, evidence hooks, safety logs, and visibility review.',
  },
  {
    title: 'Moderation Queue',
    href: '/moderation',
    metric: 'Trust and safety',
    detail: 'Review content claims, amplification holds, and misinformation signals.',
  },
  {
    title: 'Pending Verifications',
    href: '#',
    metric: 'Identity',
    detail: 'Provider and patient verification checks waiting for review.',
  },
  {
    title: 'Revenue',
    href: '#',
    metric: 'Finance',
    detail: 'Static snapshot for marketplace activity and admin finance review.',
  },
  {
    title: 'Active Rooms',
    href: '#',
    metric: 'Community',
    detail: 'Room health, host activity, and support moderation visibility.',
  },
  {
    title: 'Support Escalations',
    href: '#',
    metric: 'Ops',
    detail: 'Cases that need staff review before user-facing updates.',
  },
  {
    title: 'Visit Safety',
    href: '/protected-transactions',
    metric: 'Safety',
    detail: 'Redacted home-visit signals connected to protected payouts.',
  },
  {
    title: 'Escrow Disputes',
    href: '/protected-transactions',
    metric: 'Escrow',
    detail: 'Release locks, evidence requests, and dispute action queues.',
  },
  {
    title: 'Hospitals',
    href: '#',
    metric: 'Provider network',
    detail: 'Static hospital onboarding and partner operations area.',
  },
];

export default function Dashboard() {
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
        </div>
        <Link
          href="/protected-transactions"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            minHeight: 38,
            padding: '8px 12px',
            border: '1px solid #B9C8B8',
            borderRadius: 6,
            background: '#FFFFFF',
            color: '#223027',
            fontSize: 13,
            fontWeight: 800,
            textDecoration: 'none',
          }}
        >
          Open TrustCore
        </Link>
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
            key={card.title}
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
            <div style={{ color: '#637065', fontSize: 12, fontWeight: 800 }}>{card.metric}</div>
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
