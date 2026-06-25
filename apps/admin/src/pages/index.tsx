import Link from 'next/link';

type AdminReadiness = 'live' | 'static' | 'not_wired';

const readinessCopy: Record<
  AdminReadiness,
  {
    label: string;
    detail: string;
    tone: {
      background: string;
      border: string;
      color: string;
    };
  }
> = {
  live: {
    label: 'Live admin tool',
    detail: 'Connected to an existing admin route.',
    tone: {
      background: '#EAF6EE',
      border: '#BFDCC8',
      color: '#166534',
    },
  },
  static: {
    label: 'Static module',
    detail: 'Code exists, but this dashboard does not expose a production workflow.',
    tone: {
      background: '#FFF7D6',
      border: '#E8D58D',
      color: '#745706',
    },
  },
  not_wired: {
    label: 'Not wired',
    detail: 'No production admin route or backend integration is exposed here yet.',
    tone: {
      background: '#F3F4F6',
      border: '#D1D5DB',
      color: '#4B5563',
    },
  },
};

const cards: Array<{
  title: string;
  href?: string;
  metric: string;
  detail: string;
  readiness: AdminReadiness;
}> = [
  {
    title: 'Protected Transactions',
    href: '/protected-transactions',
    metric: 'TrustCore',
    detail: 'Escrow monitoring, disputes, evidence hooks, safety logs, and visibility review.',
    readiness: 'live',
  },
  {
    title: 'Moderation Queue',
    href: '/moderation',
    metric: 'Trust and safety',
    detail: 'Review content claims, amplification holds, and misinformation signals.',
    readiness: 'live',
  },
  {
    title: 'Clinician Review Queue',
    href: '/moderation?status=medical_escalated',
    metric: 'Clinical safety',
    detail: 'Prescription, lab result, medical output, and health-claim reviews routed through moderation cases.',
    readiness: 'live',
  },
  {
    title: 'Crisis Handoff Queue',
    href: '/moderation?status=crisis_escalated',
    metric: 'Safety response',
    detail: 'Crisis handoff cases with assignment, acknowledgement, escalation, and resolution visibility.',
    readiness: 'live',
  },
  {
    title: 'Media Quarantine',
    href: '/moderation?status=in_review',
    metric: 'Media pipeline',
    detail: 'Quarantined or scan-failed uploads stay visible for review before playback or distribution.',
    readiness: 'live',
  },
  {
    title: 'Ops Observability',
    href: '/observability',
    metric: 'Launch readiness',
    detail: 'Live incident snapshots, queue metrics, correlation coverage, and operational health reads.',
    readiness: 'live',
  },
  {
    title: 'Pending Verifications',
    href: '/verifications',
    metric: 'Identity',
    detail: 'Live provider and patient verification records with approve/reject actions.',
    readiness: 'live',
  },
  {
    title: 'Revenue',
    href: '/revenue',
    metric: 'Finance',
    detail: 'Live platform treasury figures derived from the authoritative wallet ledger.',
    readiness: 'live',
  },
  {
    title: 'Treasury & Payouts',
    href: '/treasury',
    metric: 'Finance ops',
    detail: 'Live treasury balances, platform payout execution, and failed-payout retries.',
    readiness: 'live',
  },
  {
    title: 'Monetization Config',
    href: '/monetization',
    metric: 'Revenue levers',
    detail: 'Posting fees, tip commission, coin conversion rate, and escrow fee tiers — live platform pricing controls.',
    readiness: 'live',
  },
  {
    title: 'Creator Economy',
    href: '/creator-economy',
    metric: 'Creator ops',
    detail: 'Live creator earnings, platform split, subscriber and tip/coin analytics.',
    readiness: 'live',
  },
  {
    title: 'Active Rooms',
    href: '/rooms',
    metric: 'Community',
    detail: 'Live room telemetry — counts, status, and participants from the rooms backend.',
    readiness: 'live',
  },
  {
    title: 'Support Escalations',
    href: '/support-escalations',
    metric: 'Ops',
    detail: 'Live escalation queue with assign and resolve actions.',
    readiness: 'live',
  },
  {
    title: 'Reports',
    href: '/reports',
    metric: 'Safety review',
    detail: 'Live moderation cases and report follow-through from the moderation backend.',
    readiness: 'live',
  },
  {
    title: 'Visit Safety',
    href: '/protected-transactions',
    metric: 'Safety',
    detail: 'Redacted home-visit signals connected to protected payouts.',
    readiness: 'live',
  },
  {
    title: 'Escrow Disputes',
    href: '/protected-transactions',
    metric: 'Escrow',
    detail: 'Release locks, evidence requests, and dispute action queues.',
    readiness: 'live',
  },
  {
    title: 'Payments Operations',
    href: '/payments-ops',
    metric: 'Finance ops',
    detail: 'Provider config, webhook receipt inspection, reconciliation reports, and split preview.',
    readiness: 'live',
  },
  {
    title: 'Platform Analytics',
    href: '/analytics',
    metric: 'Insights',
    detail: 'Engagement, retention, and event-pipeline metrics across the whole platform.',
    readiness: 'live',
  },
  {
    title: 'Audit Log',
    href: '/audit',
    metric: 'Compliance',
    detail: 'Searchable record of admin and system actions with actor, entity, and metadata.',
    readiness: 'live',
  },
  {
    title: 'Security Signals',
    href: '/security',
    metric: 'Trust & safety',
    detail: 'Suspicious-activity signals and active rate-limit buckets.',
    readiness: 'live',
  },
  {
    title: 'Hospitals',
    href: '/hospitals',
    metric: 'Provider network',
    detail: 'Live hospital onboarding and verification lifecycle (register, review, approve, suspend).',
    readiness: 'live',
  },
];

function CardContent({ card }: { card: (typeof cards)[number] }) {
  const readiness = readinessCopy[card.readiness];

  return (
    <>
      <div style={{ color: '#637065', fontSize: 12, fontWeight: 800 }}>{card.metric}</div>
      <h2 style={{ margin: '10px 0 0', color: '#17211B', fontSize: 19, lineHeight: 1.25 }}>
        {card.title}
      </h2>
      <p style={{ margin: '10px 0 0', color: '#5D665F', fontSize: 13, lineHeight: 1.45 }}>
        {card.detail}
      </p>
      <div
        title={readiness.detail}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          marginTop: 16,
          minHeight: 24,
          padding: '3px 8px',
          border: `1px solid ${readiness.tone.border}`,
          borderRadius: 999,
          background: readiness.tone.background,
          color: readiness.tone.color,
          fontSize: 12,
          fontWeight: 800,
        }}
      >
        {readiness.label}
      </div>
    </>
  );
}

const cardStyle = {
  display: 'block',
  minHeight: 172,
  padding: 18,
  border: '1px solid #DDE3DA',
  borderRadius: 8,
  background: 'white',
  color: '#1F2923',
  textDecoration: 'none',
  boxShadow: '0 1px 2px rgba(22, 33, 27, 0.05)',
};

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
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <HeaderLink href="/observability">Open Observability</HeaderLink>
          <HeaderLink href="/protected-transactions">Open TrustCore</HeaderLink>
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
          card.href ? (
            <Link key={card.title} href={card.href} style={cardStyle}>
              <CardContent card={card} />
            </Link>
          ) : (
            <article key={card.title} style={cardStyle} aria-disabled="true">
              <CardContent card={card} />
            </article>
          )
        ))}
      </section>
    </main>
  );
}

function HeaderLink({ href, children }: { href: string; children: string }) {
  return (
    <Link
      href={href}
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
      {children}
    </Link>
  );
}
