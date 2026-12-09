import Link from 'next/link';
import { useAdminAuth } from '../modules/auth/admin-auth';
import { AdminPage } from '../modules/ui/admin-console';

interface OperationsModule {
  readonly title: string;
  readonly href: string;
  readonly detail: string;
  readonly adminOnly?: boolean;
}

interface OperationsDomain {
  readonly heading: string;
  readonly modules: readonly OperationsModule[];
}

const OPERATIONS_DOMAINS: readonly OperationsDomain[] = [
  {
    heading: 'Trust & Safety',
    modules: [
      {
        title: 'Moderation Queue',
        href: '/moderation',
        detail: 'Triage live cases, misinformation signals, amplification locks, and text/upload checks.',
      },
      {
        title: 'Escalations & Visit Safety',
        href: '/escalations',
        detail: 'Review high-severity safety escalations, home-visit check-in sessions, and no-checkout runs.',
      },
      {
        title: 'Member & Reconciliation Reports',
        href: '/reports',
        detail: 'Inspect member reports, room incident reports, and payment or escrow reconciliation reports.',
      },
    ],
  },
  {
    heading: 'Clinical Credentialing & Commerce',
    modules: [
      {
        title: 'Identity & License Verifications',
        href: '/verifications',
        detail: 'Review credential submissions, expiring certificates, document scans, and license intake.',
      },
      {
        title: 'Healthcare Professionals',
        href: '/professionals',
        detail: 'Approve, review, suspend, or resubmit doctors, nurses, specialists, and care providers.',
        adminOnly: true,
      },
      {
        title: 'Hospitals',
        href: '/hospitals',
        detail: 'Inspect hospital directory listings, services, and approval lifecycle actions.',
        adminOnly: true,
      },
      {
        title: 'Laboratories',
        href: '/laboratories',
        detail: 'Review diagnostic laboratory profiles, capabilities, and approval status.',
        adminOnly: true,
      },
      {
        title: 'Pharmacies',
        href: '/pharmacies',
        detail: 'Audit premises and superintendent licenses, NAFDAC compliance, and verification states.',
        adminOnly: true,
      },
      {
        title: 'Storefronts & Product Approval',
        href: '/storefronts',
        detail: 'Review registered storefronts and approve or reject catalog products for sale.',
        adminOnly: true,
      },
    ],
  },
  {
    heading: 'TrustCore Escrow & Treasury',
    modules: [
      {
        title: 'Protected Transactions',
        href: '/protected-transactions',
        detail: 'Monitor escrow holds, resolve disputes, run timeout sweeps, and manage fee tiers and policies.',
      },
      {
        title: 'Finance & Refunds',
        href: '/finance',
        detail: 'Verify ledger integrity, process settlements and payouts, reconcile refunds, and inspect webhooks.',
        adminOnly: true,
      },
    ],
  },
  {
    heading: 'Platform & Security Operations',
    modules: [
      {
        title: 'Live Rooms & Replays',
        href: '/rooms',
        detail: 'Monitor active rooms by district, inspect room analytics, and process or archive replays.',
      },
      {
        title: 'Observability & Analytics',
        href: '/observability',
        detail: 'Inspect live incident detectors, runtime metrics, coverage, and district retention analytics.',
      },
      {
        title: 'Users & Sessions',
        href: '/users',
        detail: 'Inspect member profiles and revoke active refresh sessions or individual devices.',
        adminOnly: true,
      },
      {
        title: 'Audit Log',
        href: '/audit',
        detail: 'Filter immutable administrative and clinical audit events by actor, entity, or action.',
        adminOnly: true,
      },
      {
        title: 'Security Signals & Rate Limits',
        href: '/security',
        detail: 'Inspect suspicious activity signals by subject and active API rate-limit buckets.',
        adminOnly: true,
      },
    ],
  },
];

export default function Dashboard() {
  const { session } = useAdminAuth();
  const isAdmin = session?.user.role === 'admin';

  const domains = OPERATIONS_DOMAINS.map((domain) => ({
    ...domain,
    modules: domain.modules.filter((mod) => isAdmin || !mod.adminOnly),
  })).filter((domain) => domain.modules.length > 0);

  return (
    <AdminPage
      title="Operations Command Center"
      description="Select a live clinical, trust, or treasury console. All modules load authoritative state directly from the LifeNest API."
    >
      {domains.map((domain) => (
        <section key={domain.heading} className="ln-domain-section">
          <h2 className="ln-domain-heading">{domain.heading}</h2>
          <div className="ln-module-grid">
            {domain.modules.map((mod) => (
              <Link key={mod.href} href={mod.href} className="ln-module-card">
                <div>
                  <div className="ln-module-card-top">
                    <h3 className="ln-module-card-title">{mod.title}</h3>
                    {mod.adminOnly ? <span className="ln-role-chip">Admin</span> : null}
                  </div>
                  <p className="ln-module-card-desc" style={{ marginTop: 8 }}>
                    {mod.detail}
                  </p>
                </div>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--ln-teal)' }}>
                  Open console →
                </div>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </AdminPage>
  );
}
