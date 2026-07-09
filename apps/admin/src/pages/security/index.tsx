import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  fetchEmergencyClinicalAccessGrants,
  fetchSecurityRateLimits,
  fetchSecuritySignals,
  grantEmergencyClinicalAccess,
  type EmergencyClinicalAccessGrantDto,
  type SecurityRateLimitDto,
  type SecuritySignalDto,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

// The list endpoint requires an access reason for its own audit trail (the
// operator is reading break-glass grants, which is itself logged) — this is
// a fixed value for that read, distinct from the reason typed per grant below.
const EMERGENCY_GRANTS_LIST_REASON = 'Security console: emergency access audit review';

export default function SecurityPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading security signals…');
  const [signals, setSignals] = useState<SecuritySignalDto[]>([]);
  const [rateLimits, setRateLimits] = useState<SecurityRateLimitDto[]>([]);
  const [emergencyGrants, setEmergencyGrants] = useState<EmergencyClinicalAccessGrantDto[]>([]);
  const [grantForm, setGrantForm] = useState({ actorId: '', patientId: '', reason: '' });
  const [granting, setGranting] = useState(false);
  const [grantMessage, setGrantMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const [sig, rl, grants] = await Promise.all([
        authorizedRequest((token) => fetchSecuritySignals(token)),
        authorizedRequest((token) => fetchSecurityRateLimits(token)).catch(() => []),
        authorizedRequest((token) =>
          fetchEmergencyClinicalAccessGrants(token, EMERGENCY_GRANTS_LIST_REASON),
        ).catch(() => []),
      ]);
      setSignals(sig);
      setRateLimits(rl);
      setEmergencyGrants(grants);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load security signals.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const submitGrant = useCallback(async () => {
    if (!grantForm.actorId.trim() || !grantForm.reason.trim()) {
      setGrantMessage('Actor id and reason are required.');
      return;
    }
    setGranting(true);
    setGrantMessage(null);
    try {
      await authorizedRequest((token) =>
        grantEmergencyClinicalAccess(token, {
          actorId: grantForm.actorId.trim(),
          patientId: grantForm.patientId.trim() || undefined,
          reason: grantForm.reason.trim(),
        }),
      );
      setGrantForm({ actorId: '', patientId: '', reason: '' });
      setGrantMessage('Emergency access granted.');
      await load();
    } catch (error) {
      setGrantMessage(error instanceof Error ? error.message : 'Could not grant emergency access.');
    } finally {
      setGranting(false);
    }
  }, [authorizedRequest, grantForm, load]);

  const severity = (count: number) => (count > 3 ? 'high' : count > 0 ? 'medium' : 'low');

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Trust &amp; safety</p>
          <h1 style={titleStyle}>Security Signals</h1>
          <p style={detailStyle}>Suspicious-activity signals and active rate-limit buckets.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void load()} style={linkStyle}>Refresh</button>
          <Link href="/audit" style={linkStyle}>Audit log</Link>
          <Link href="/" style={linkStyle}>Dashboard</Link>
        </div>
      </header>

      {state === 'loading' && <p style={detailStyle}>{message}</p>}
      {state === 'error' && (
        <div style={errorStyle} role="alert">
          {message} <button onClick={() => void load()} style={linkStyle}>Retry</button>
        </div>
      )}

      {state === 'ready' && (
        <>
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Suspicious activity signals</h2>
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Subject</th>
                  <th style={thStyle}>Severity</th>
                  <th style={thStyle}>Signal count</th>
                  <th style={thStyle}>Signals</th>
                </tr>
              </thead>
              <tbody>
                {signals.length === 0 && <tr><td style={tdStyle} colSpan={4}>No suspicious-activity signals recorded.</td></tr>}
                {signals.map((s) => {
                  const sev = severity(s.signalCount);
                  return (
                    <tr key={s.subjectId}>
                      <td style={tdStyle}>{s.subjectId}</td>
                      <td style={tdStyle}><span style={badgeStyle(sev)}>{sev}</span></td>
                      <td style={tdStyle}>{s.signalCount}</td>
                      <td style={tdStyle}>{s.signals.join(', ') || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>

          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Rate-limit buckets</h2>
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Key</th>
                  <th style={thStyle}>Count</th>
                  <th style={thStyle}>Resets at</th>
                  <th style={thStyle}>Expired</th>
                  <th style={thStyle}>Retry after</th>
                </tr>
              </thead>
              <tbody>
                {rateLimits.length === 0 && <tr><td style={tdStyle} colSpan={5}>No active rate-limit buckets.</td></tr>}
                {rateLimits.map((r) => (
                  <tr key={r.key}>
                    <td style={tdStyle}><code>{r.key}</code></td>
                    <td style={tdStyle}>{r.count}</td>
                    <td style={tdStyle}>{new Date(r.resetAt).toLocaleString()}</td>
                    <td style={tdStyle}>{r.expired ? 'yes' : 'no'}</td>
                    <td style={tdStyle}>{Math.max(0, Math.round(r.retryAfterMs / 1000))}s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Clinical emergency access (break-glass)</h2>
            <p style={detailStyle}>
              Grants an operator time-boxed access to a patient&apos;s clinical continuity
              timeline outside the normal patient/prescriber relationship. Every grant is
              audit-logged and flagged for review.
            </p>
            <div style={formRowStyle}>
              <input
                style={inputStyle}
                placeholder="Actor user id (who is granted access)"
                value={grantForm.actorId}
                onChange={(e) => setGrantForm((f) => ({ ...f, actorId: e.target.value }))}
              />
              <input
                style={inputStyle}
                placeholder="Patient id (optional)"
                value={grantForm.patientId}
                onChange={(e) => setGrantForm((f) => ({ ...f, patientId: e.target.value }))}
              />
              <input
                style={{ ...inputStyle, flex: 2 }}
                placeholder="Reason (required, audit-logged)"
                value={grantForm.reason}
                onChange={(e) => setGrantForm((f) => ({ ...f, reason: e.target.value }))}
              />
              <button
                onClick={() => void submitGrant()}
                disabled={granting}
                style={{ ...linkStyle, background: '#17211B', color: '#FFFFFF', borderColor: '#17211B' }}
              >
                {granting ? 'Granting…' : 'Grant access'}
              </button>
            </div>
            {grantMessage && <p style={detailStyle}>{grantMessage}</p>}

            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Actor</th>
                  <th style={thStyle}>Patient</th>
                  <th style={thStyle}>Reason</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Expires at</th>
                </tr>
              </thead>
              <tbody>
                {emergencyGrants.length === 0 && (
                  <tr><td style={tdStyle} colSpan={5}>No emergency access grants recorded.</td></tr>
                )}
                {emergencyGrants.map((g) => (
                  <tr key={g.id}>
                    <td style={tdStyle}><code>{g.actorId}</code></td>
                    <td style={tdStyle}>{g.patientId ?? '—'}</td>
                    <td style={tdStyle}>{g.reason}</td>
                    <td style={tdStyle}>
                      <span style={badgeStyle(g.status === 'active' ? 'high' : 'low')}>{g.status}</span>
                    </td>
                    <td style={tdStyle}>{new Date(g.expiresAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </main>
  );
}

function badgeStyle(sev: string) {
  const tones: Record<string, { bg: string; border: string; color: string }> = {
    high: { bg: '#FBEAEA', border: '#E2B4B4', color: '#7C2D12' },
    medium: { bg: '#FFF7D6', border: '#E8D58D', color: '#745706' },
    low: { bg: '#EAF6EE', border: '#BFDCC8', color: '#166534' },
  };
  const t = tones[sev] ?? tones.low;
  return {
    display: 'inline-flex', padding: '3px 8px', borderRadius: 999,
    border: `1px solid ${t.border}`, background: t.bg, color: t.color,
    fontSize: 12, fontWeight: 800,
  } as const;
}

const pageStyle = {
  minHeight: '100vh', padding: 32, background: '#F6F7F4', color: '#1F2923',
  fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
} as const;
const headerStyle = { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, alignItems: 'flex-end', marginBottom: 18 } as const;
const eyebrowStyle = { margin: '0 0 8px', color: '#647067', fontSize: 13, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const titleStyle = { margin: 0, color: '#17211B', fontSize: 32, lineHeight: 1.15 } as const;
const cardTitleStyle = { margin: '0 0 6px', color: '#17211B', fontSize: 18 } as const;
const detailStyle = { margin: '10px 0 0', color: '#5D665F', fontSize: 15, lineHeight: 1.5 } as const;
const linkStyle = {
  display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '7px 10px',
  border: '1px solid #B9C8B8', borderRadius: 6, background: '#FFFFFF', color: '#223027',
  fontSize: 13, fontWeight: 800, textDecoration: 'none', cursor: 'pointer',
} as const;
const cardStyle = { marginTop: 20, padding: 18, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 8, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
const formRowStyle = { display: 'flex', flexWrap: 'wrap' as const, gap: 8, marginTop: 10 } as const;
const inputStyle = {
  flex: 1, minWidth: 180, minHeight: 34, padding: '7px 10px',
  border: '1px solid #B9C8B8', borderRadius: 6, fontSize: 13,
} as const;
