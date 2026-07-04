import { useCallback, useState, type CSSProperties, type FormEvent } from 'react';
import { VERIFICATION_TIERS, type VerificationTier } from '@lifenest/contracts';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import { submitVerification, type VerificationSubmissionDto } from '../../console/console-api';
import {
  ConsoleLayout,
  consoleCardStyle,
  consoleInputStyle,
  consoleMetricLabelStyle,
  consolePrimaryButtonStyle,
} from '../../console/console-shell';

// Only tiers a org can request (self_declared is the default baseline).
const REQUESTABLE_TIERS = VERIFICATION_TIERS.filter((tier) => tier !== 'self_declared');

const TIER_LABELS: Record<VerificationTier, string> = {
  self_declared: 'Self-declared',
  document_verified: 'Document verified',
  partnered: 'Partnered',
};

const TIER_BLURB: Record<VerificationTier, string> = {
  self_declared: 'Baseline. Free profile with limited capabilities.',
  document_verified: 'Upload your operating license for review — unlocks clinical capabilities.',
  partnered: 'Official onboarding for hospitals, government, NGOs and blood banks (Enterprise).',
};

const ConsoleVerificationPage: ConsolePage = () => {
  const { organization, authorizedRequest } = useConsoleAuth();
  const [requestedTier, setRequestedTier] = useState<VerificationTier>('document_verified');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [submission, setSubmission] = useState<VerificationSubmissionDto>();

  const orgId = organization?.id;
  const currentTier = organization?.verificationTier as VerificationTier | undefined;

  const submit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!orgId) {
        return;
      }
      setBusy(true);
      setError(undefined);
      setSubmission(undefined);
      try {
        const result = await authorizedRequest((token) =>
          submitVerification(token, orgId, {
            requestedTier,
            licenseNumber: licenseNumber.trim() || undefined,
            documentUrl: documentUrl.trim() || undefined,
          }),
        );
        setSubmission(result);
        setLicenseNumber('');
        setDocumentUrl('');
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not submit verification.');
      } finally {
        setBusy(false);
      }
    },
    [authorizedRequest, documentUrl, licenseNumber, orgId, requestedTier],
  );

  return (
    <ConsoleLayout
      title="Verification"
      eyebrow="Trust"
      description="Raise your verification tier to unlock clinical capabilities and Life Network features."
    >
      <section style={consoleCardStyle}>
        <h2 style={cardTitleStyle}>Current tier</h2>
        <p style={currentTierStyle}>{currentTier ? TIER_LABELS[currentTier] : '—'}</p>
        <p style={mutedStyle}>{currentTier ? TIER_BLURB[currentTier] : ''}</p>
      </section>

      <section style={consoleCardStyle}>
        <h2 style={cardTitleStyle}>Request a higher tier</h2>
        <form onSubmit={submit} style={formStyle}>
          <label style={fieldStyle}>
            <span style={consoleMetricLabelStyle}>Requested tier</span>
            <select
              style={consoleInputStyle}
              value={requestedTier}
              onChange={(e) => setRequestedTier(e.target.value as VerificationTier)}
            >
              {REQUESTABLE_TIERS.map((tier) => (
                <option key={tier} value={tier}>
                  {TIER_LABELS[tier]}
                </option>
              ))}
            </select>
          </label>
          <label style={fieldStyle}>
            <span style={consoleMetricLabelStyle}>License number</span>
            <input
              style={consoleInputStyle}
              value={licenseNumber}
              onChange={(e) => setLicenseNumber(e.target.value)}
            />
          </label>
          <label style={{ ...fieldStyle, flex: 2 }}>
            <span style={consoleMetricLabelStyle}>Document URL</span>
            <input
              style={consoleInputStyle}
              value={documentUrl}
              onChange={(e) => setDocumentUrl(e.target.value)}
              placeholder="Link to your uploaded license/registration"
            />
          </label>
          <button type="submit" disabled={busy} style={consolePrimaryButtonStyle}>
            {busy ? 'Submitting…' : 'Submit for review'}
          </button>
        </form>
        <p style={{ ...mutedStyle, marginTop: 10 }}>{TIER_BLURB[requestedTier]}</p>
        {error && (
          <p style={errorStyle} role="alert">
            {error}
          </p>
        )}
        {submission && (
          <div style={receiptStyle}>
            <strong>Submitted for review.</strong>
            <span style={mutedStyle}>
              Reference {submission.id.slice(0, 8)} · requested {TIER_LABELS[submission.requestedTier]} ·
              status {submission.status}
            </span>
            <span style={mutedStyle}>
              A LifeNest reviewer will verify your documents. Your tier updates on approval.
            </span>
          </div>
        )}
      </section>
    </ConsoleLayout>
  );
};

export default ConsoleVerificationPage;

const cardTitleStyle: CSSProperties = { margin: '0 0 10px', fontSize: 17, fontWeight: 800 };
const currentTierStyle: CSSProperties = { margin: 0, fontSize: 20, fontWeight: 800 };
const formStyle: CSSProperties = { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' };
const fieldStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  flex: 1,
  minWidth: 160,
};
const mutedStyle: CSSProperties = { margin: '4px 0 0', fontSize: 13, color: '#6B746C' };
const errorStyle: CSSProperties = {
  margin: '10px 0 0',
  padding: '9px 12px',
  borderRadius: 8,
  background: '#FCEBEA',
  color: '#8A2318',
  fontSize: 13,
  fontWeight: 700,
};
const receiptStyle: CSSProperties = {
  marginTop: 12,
  padding: 14,
  border: '1px solid #C8DBCB',
  borderRadius: 8,
  background: '#F1F7F2',
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  fontSize: 14,
};
