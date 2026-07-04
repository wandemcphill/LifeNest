import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import type { OrganizationBranch } from '@lifenest/contracts';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import { createBranch, listBranches } from '../../console/console-api';
import {
  ConsoleLayout,
  consoleCardStyle,
  consoleInputStyle,
  consoleMetricLabelStyle,
  consolePrimaryButtonStyle,
} from '../../console/console-shell';

type LoadState = 'loading' | 'ready' | 'error';

const ConsoleProfilePage: ConsolePage = () => {
  const { organization, authorizedRequest } = useConsoleAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading branches…');
  const [branches, setBranches] = useState<OrganizationBranch[]>([]);

  const [name, setName] = useState('');
  const [districtCode, setDistrictCode] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [formMsg, setFormMsg] = useState<string>();

  const orgId = organization?.id;

  const load = useCallback(async () => {
    if (!orgId) {
      return;
    }
    setState('loading');
    try {
      const rows = await authorizedRequest((token) => listBranches(token, orgId));
      setBranches(rows);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load branches.');
    }
  }, [authorizedRequest, orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addBranch = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!orgId) {
        return;
      }
      if (!name.trim()) {
        setFormMsg('Branch name is required.');
        return;
      }
      setBusy(true);
      setFormMsg(undefined);
      try {
        await authorizedRequest((token) =>
          createBranch(token, orgId, {
            name: name.trim(),
            districtCode: districtCode.trim() || undefined,
            address: address.trim() || undefined,
            phone: phone.trim() || undefined,
          }),
        );
        setName('');
        setDistrictCode('');
        setAddress('');
        setPhone('');
        setFormMsg('Branch added.');
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not add branch.');
      } finally {
        setBusy(false);
      }
    },
    [address, authorizedRequest, districtCode, load, name, orgId, phone],
  );

  return (
    <ConsoleLayout
      title="Profile & branches"
      eyebrow="Organization"
      description="Your institution identity and its locations."
    >
      <section style={consoleCardStyle}>
        <h2 style={cardTitleStyle}>Identity</h2>
        {organization ? (
          <dl style={identityGridStyle}>
            <Field label="Name" value={organization.name} />
            <Field label="Type" value={organization.kind.replace(/_/g, ' ')} />
            <Field label="District" value={organization.districtCode ?? '—'} />
            <Field label="Plan" value={organization.planTier} />
            <Field label="Verification" value={organization.verificationTier.replace(/_/g, ' ')} />
          </dl>
        ) : (
          <p style={mutedStyle}>Loading organization…</p>
        )}
      </section>

      <section style={consoleCardStyle}>
        <h2 style={cardTitleStyle}>Add a branch</h2>
        <form onSubmit={addBranch} style={formStyle}>
          <label style={fieldStyle}>
            <span style={consoleMetricLabelStyle}>Name</span>
            <input style={consoleInputStyle} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label style={fieldStyle}>
            <span style={consoleMetricLabelStyle}>District code</span>
            <input
              style={consoleInputStyle}
              value={districtCode}
              onChange={(e) => setDistrictCode(e.target.value)}
            />
          </label>
          <label style={fieldStyle}>
            <span style={consoleMetricLabelStyle}>Address</span>
            <input
              style={consoleInputStyle}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </label>
          <label style={fieldStyle}>
            <span style={consoleMetricLabelStyle}>Phone</span>
            <input style={consoleInputStyle} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </label>
          <button type="submit" disabled={busy} style={consolePrimaryButtonStyle}>
            {busy ? 'Saving…' : 'Add branch'}
          </button>
        </form>
        {formMsg && <p style={{ ...mutedStyle, marginTop: 10 }}>{formMsg}</p>}
      </section>

      <section style={consoleCardStyle}>
        <h2 style={cardTitleStyle}>Branches</h2>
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
          (branches.length === 0 ? (
            <p style={mutedStyle}>No branches yet. Add your first location above.</p>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Name</th>
                  <th style={thStyle}>District</th>
                  <th style={thStyle}>Address</th>
                  <th style={thStyle}>Phone</th>
                  <th style={thStyle}>Primary</th>
                </tr>
              </thead>
              <tbody>
                {branches.map((branch) => (
                  <tr key={branch.id}>
                    <td style={tdStyle}>{branch.name}</td>
                    <td style={tdStyle}>{branch.districtCode ?? '—'}</td>
                    <td style={tdStyle}>{branch.address ?? '—'}</td>
                    <td style={tdStyle}>{branch.phone ?? '—'}</td>
                    <td style={tdStyle}>{branch.isPrimary ? 'Yes' : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
      </section>
    </ConsoleLayout>
  );
};

export default ConsoleProfilePage;

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt style={consoleMetricLabelStyle}>{label}</dt>
      <dd style={identityValueStyle}>{value}</dd>
    </div>
  );
}

const cardTitleStyle: CSSProperties = { margin: '0 0 12px', fontSize: 17, fontWeight: 800 };
const identityGridStyle: CSSProperties = {
  margin: 0,
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
  gap: 14,
};
const identityValueStyle: CSSProperties = {
  margin: '4px 0 0',
  fontSize: 15,
  fontWeight: 700,
  textTransform: 'capitalize',
};
const formStyle: CSSProperties = {
  display: 'flex',
  gap: 12,
  flexWrap: 'wrap',
  alignItems: 'flex-end',
};
const fieldStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  flex: 1,
  minWidth: 160,
};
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
const tdStyle: CSSProperties = {
  padding: '9px 10px',
  borderBottom: '1px solid #EDF1EC',
  textTransform: 'capitalize',
};
