import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import type { LicenseAgreement, LicenseListing } from '@lifenest/contracts';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import {
  browseLicenseCatalog,
  listLicenseAgreements,
  purchaseLicense,
} from '../../console/console-api';
import { ConsoleLayout, consolePrimaryButtonStyle } from '../../console/console-shell';

type LoadState = 'loading' | 'ready' | 'error';

// Institution as licensee: browse rights-cleared content, license it (payment
// opens over the escrow rails — the org's owner pays), and track owned
// agreements. There is no creator-side UI here; creators manage listings from
// the mobile creator studio.
const ConsoleContentLicensesPage: ConsolePage = () => {
  const { organization, authorizedRequest } = useConsoleAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading licenses…');
  const [catalog, setCatalog] = useState<LicenseListing[]>([]);
  const [agreements, setAgreements] = useState<LicenseAgreement[]>([]);
  const [rowBusy, setRowBusy] = useState<string>();
  const [rowMsg, setRowMsg] = useState<Record<string, string>>({});

  const orgId = organization?.id;

  const load = useCallback(async () => {
    if (!orgId) {
      return;
    }
    setState('loading');
    try {
      const [cat, agr] = await authorizedRequest((token) =>
        Promise.all([browseLicenseCatalog(token), listLicenseAgreements(token, orgId)]),
      );
      setCatalog(cat);
      setAgreements(agr);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load content licenses.');
    }
  }, [authorizedRequest, orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const purchase = useCallback(
    async (listing: LicenseListing) => {
      if (!orgId) {
        return;
      }
      setRowBusy(listing.id);
      setRowMsg((prev) => ({ ...prev, [listing.id]: '' }));
      try {
        // Idempotency key so a retried click never double-purchases.
        const reference = `console-license-${listing.id}-${orgId}-${Date.now()}`;
        await authorizedRequest((token) =>
          purchaseLicense(token, listing.id, { organizationId: orgId, reference }),
        );
        setRowMsg((prev) => ({ ...prev, [listing.id]: 'Licensed — funding the escrow.' }));
        await load();
      } catch (error) {
        setRowMsg((prev) => ({
          ...prev,
          [listing.id]: error instanceof Error ? error.message : 'Could not license this asset.',
        }));
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load, orgId],
  );

  const listingTitle = (listingId: string) =>
    catalog.find((l) => l.id === listingId)?.title ?? listingId.slice(0, 8);

  return (
    <ConsoleLayout
      title="Content licensing"
      eyebrow="Commerce"
      description="License creator content (health-education reels) for your institution. Payments settle over the existing escrow rails."
    >
      <section style={cardStyle}>
        <h2 style={cardTitleStyle}>Catalog</h2>
        {state === 'loading' && <p style={mutedStyle}>{message}</p>}
        {state === 'error' && (
          <p style={errorStyle} role="alert">
            {message}{' '}
            <button type="button" onClick={() => void load()} style={inlineButtonStyle}>
              Retry
            </button>
          </p>
        )}
        {state === 'ready' &&
          (catalog.length === 0 ? (
            <p style={mutedStyle}>No licensable content available yet.</p>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Title</th>
                  <th style={thStyle}>Usage scope</th>
                  <th style={thStyle}>Territory</th>
                  <th style={thStyle}>Term</th>
                  <th style={thStyle}>Exclusivity</th>
                  <th style={thStyle}>Price</th>
                  <th style={thStyle}>Action</th>
                </tr>
              </thead>
              <tbody>
                {catalog.map((listing) => (
                  <tr key={listing.id}>
                    <td style={tdStyle}>{listing.title}</td>
                    <td style={tdStyle}>{listing.usageScope.replace(/_/g, ' ')}</td>
                    <td style={tdStyle}>{listing.territory}</td>
                    <td style={tdStyle}>{listing.termDays} days</td>
                    <td style={tdStyle}>
                      <span style={listing.exclusivity === 'exclusive' ? exclusiveTagStyle : sharedTagStyle}>
                        {listing.exclusivity.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={tdStyle}>₦{listing.priceNgn.toLocaleString()}</td>
                    <td style={tdStyle}>
                      <button
                        type="button"
                        disabled={rowBusy === listing.id}
                        onClick={() => void purchase(listing)}
                        style={consolePrimaryButtonStyle}
                      >
                        {rowBusy === listing.id ? 'Licensing…' : 'License this'}
                      </button>
                      {rowMsg[listing.id] && (
                        <p style={{ ...mutedStyle, marginTop: 6 }}>{rowMsg[listing.id]}</p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
      </section>

      <section style={cardStyle}>
        <h2 style={cardTitleStyle}>Your licenses</h2>
        {state === 'ready' &&
          (agreements.length === 0 ? (
            <p style={mutedStyle}>No licenses yet — buy one from the catalog above.</p>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Content</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Amount</th>
                  <th style={thStyle}>Rights</th>
                  <th style={thStyle}>Expires</th>
                </tr>
              </thead>
              <tbody>
                {agreements.map((agreement) => (
                  <tr key={agreement.id}>
                    <td style={tdStyle}>{listingTitle(agreement.listingId)}</td>
                    <td style={tdStyle}>
                      <span style={statusTagStyle(agreement.status)}>
                        {agreement.status.replace(/_/g, ' ')}
                      </span>
                      {agreement.refundRequired && (
                        <span style={{ ...mutedStyle, display: 'block', marginTop: 4 }}>
                          Refund pending
                        </span>
                      )}
                    </td>
                    <td style={tdStyle}>₦{agreement.amountNgn.toLocaleString()}</td>
                    <td style={tdStyle}>
                      {agreement.grantedRights.usageScope.replace(/_/g, ' ')} ·{' '}
                      {agreement.grantedRights.territory}
                    </td>
                    <td style={tdStyle}>{formatDate(agreement.expiresAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
      </section>
    </ConsoleLayout>
  );
};

export default ConsoleContentLicensesPage;

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toISOString().slice(0, 10);
}

function statusTagStyle(status: LicenseAgreement['status']): CSSProperties {
  const palette: Record<LicenseAgreement['status'], { bg: string; fg: string }> = {
    requested: { bg: '#EEE', fg: '#6B746C' },
    confirmed: { bg: '#FDF3D6', fg: '#8A6D1D' },
    paid: { bg: '#DDEBFB', fg: '#1D4E8A' },
    granted: { bg: '#E7F0E9', fg: '#1F6E43' },
    cancelled: { bg: '#FBE4E1', fg: '#8A2318' },
  };
  const { bg, fg } = palette[status] ?? palette.requested;
  return {
    padding: '2px 8px',
    borderRadius: 999,
    background: bg,
    color: fg,
    fontSize: 11,
    fontWeight: 800,
    textTransform: 'capitalize',
  };
}

const cardStyle: CSSProperties = {
  padding: 18,
  border: '1px solid #DDE3DA',
  borderRadius: 10,
  background: '#FFFFFF',
  marginBottom: 18,
};
const cardTitleStyle: CSSProperties = { margin: '0 0 12px', fontSize: 17, fontWeight: 800 };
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
const tableStyle: CSSProperties = { width: '100%', borderCollapse: 'collapse', fontSize: 14 };
const thStyle: CSSProperties = {
  textAlign: 'left',
  padding: '8px 10px',
  borderBottom: '2px solid #E3E8E1',
  fontSize: 12,
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: 0.4,
  color: '#6B746C',
};
const tdStyle: CSSProperties = { padding: '9px 10px', borderBottom: '1px solid #EDF1EC' };
const exclusiveTagStyle: CSSProperties = {
  padding: '2px 8px',
  borderRadius: 999,
  background: '#FBE4E1',
  color: '#8A2318',
  fontSize: 11,
  fontWeight: 800,
  textTransform: 'capitalize',
};
const sharedTagStyle: CSSProperties = {
  padding: '2px 8px',
  borderRadius: 999,
  background: '#EAF2EC',
  color: '#40493F',
  fontSize: 11,
  fontWeight: 800,
  textTransform: 'capitalize',
};
