import { useRouter } from 'next/router';
import { useState, type CSSProperties, type FormEvent } from 'react';
import { INSTITUTION_KINDS, type InstitutionKind } from '@lifenest/contracts';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import { createOrganization } from '../../console/console-api';

const KIND_LABELS: Record<InstitutionKind, string> = {
  hospital: 'Hospital',
  clinic: 'Clinic',
  pharmacy: 'Pharmacy',
  laboratory: 'Laboratory',
  blood_bank: 'Blood bank',
  fertility_clinic: 'Fertility clinic',
  ngo: 'NGO',
  government_health: 'Government health',
  red_cross: 'Red Cross',
};

const ConsoleOnboardingPage: ConsolePage = () => {
  const router = useRouter();
  const { session, authorizedRequest, selectOrganization } = useConsoleAuth();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<InstitutionKind>('clinic');
  const [districtCode, setDistrictCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) {
      setError('Organization name is required.');
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const org = await authorizedRequest((token) =>
        createOrganization(token, {
          name: name.trim(),
          kind,
          districtCode: districtCode.trim() || undefined,
        }),
      );
      await selectOrganization(org.id);
      await router.replace('/console');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create organization.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main style={shellStyle}>
      <form style={cardStyle} onSubmit={submit}>
        <p style={eyebrowStyle}>Welcome{session?.user.email ? `, ${session.user.email}` : ''}</p>
        <h1 style={titleStyle}>Set up your organization</h1>
        <p style={leadStyle}>
          Create your institution to unlock the console. You start on the free,
          commission-only plan — profile and bookings are enabled immediately. Verify
          your license later to unlock commerce, inventory, and Life Network features.
        </p>

        <label style={fieldStyle}>
          <span style={labelStyle}>Organization name</span>
          <input
            style={inputStyle}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Grace Medical Centre"
            required
          />
        </label>

        <label style={fieldStyle}>
          <span style={labelStyle}>Institution type</span>
          <select
            style={inputStyle}
            value={kind}
            onChange={(e) => setKind(e.target.value as InstitutionKind)}
          >
            {INSTITUTION_KINDS.map((value) => (
              <option key={value} value={value}>
                {KIND_LABELS[value]}
              </option>
            ))}
          </select>
        </label>

        <label style={fieldStyle}>
          <span style={labelStyle}>District code (optional)</span>
          <input
            style={inputStyle}
            value={districtCode}
            onChange={(e) => setDistrictCode(e.target.value)}
            placeholder="e.g. LAG-IKJ"
          />
        </label>

        {error && (
          <p style={errorStyle} role="alert">
            {error}
          </p>
        )}

        <button type="submit" disabled={busy} style={submitStyle}>
          {busy ? 'Creating…' : 'Create organization'}
        </button>
      </form>
    </main>
  );
};

ConsoleOnboardingPage.allowWithoutOrg = true;
export default ConsoleOnboardingPage;

const FONT =
  'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

const shellStyle: CSSProperties = {
  minHeight: '100vh',
  display: 'grid',
  placeItems: 'center',
  padding: 24,
  background: '#F6F7F4',
  fontFamily: FONT,
  color: '#1F2923',
};
const cardStyle: CSSProperties = {
  width: 'min(100%, 480px)',
  display: 'flex',
  flexDirection: 'column',
  gap: 12,
  padding: 26,
  border: '1px solid #DDE3DA',
  borderRadius: 12,
  background: '#FFFFFF',
};
const eyebrowStyle: CSSProperties = {
  margin: 0,
  fontSize: 12,
  fontWeight: 800,
  letterSpacing: 0.6,
  textTransform: 'uppercase',
  color: '#1F6E43',
};
const titleStyle: CSSProperties = { margin: 0, fontSize: 22, fontWeight: 800 };
const leadStyle: CSSProperties = { margin: '2px 0 6px', fontSize: 13, color: '#5D665F', lineHeight: 1.5 };
const fieldStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 5 };
const labelStyle: CSSProperties = { fontSize: 12, fontWeight: 700, color: '#6B746C' };
const inputStyle: CSSProperties = {
  minHeight: 40,
  padding: '9px 11px',
  border: '1px solid #C7D0C5',
  borderRadius: 7,
  fontSize: 14,
  background: '#FFFFFF',
};
const errorStyle: CSSProperties = {
  margin: 0,
  padding: '9px 11px',
  borderRadius: 7,
  background: '#FCEBEA',
  color: '#8A2318',
  fontSize: 13,
  fontWeight: 600,
};
const submitStyle: CSSProperties = {
  minHeight: 42,
  border: '1px solid #1F6E43',
  borderRadius: 8,
  background: '#1F6E43',
  color: '#FFFFFF',
  fontSize: 15,
  fontWeight: 800,
  cursor: 'pointer',
};
