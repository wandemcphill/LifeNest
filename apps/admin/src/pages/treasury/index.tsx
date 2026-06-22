import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  executePlatformPayout,
  fetchPlatformPayouts,
  fetchTreasurySnapshot,
  retryPlatformPayout,
  type PlatformPayoutDto,
  type TreasurySnapshotDto,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

const FAILED_STATUSES = new Set(['failed', 'rejected', 'cancelled']);

export default function TreasuryPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading treasury…');
  const [snapshot, setSnapshot] = useState<TreasurySnapshotDto | null>(null);
  const [payouts, setPayouts] = useState<PlatformPayoutDto[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Execute-payout form
  const [amount, setAmount] = useState('');
  const [provider, setProvider] = useState('korapay');
  const [accountNumber, setAccountNumber] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [accountName, setAccountName] = useState('');

  const load = useCallback(async () => {
    setState('loading');
    try {
      const [snap, list] = await Promise.all([
        authorizedRequest((token) => fetchTreasurySnapshot(token)),
        authorizedRequest((token) => fetchPlatformPayouts(token)).catch(() => []),
      ]);
      setSnapshot(snap);
      setPayouts(list);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load treasury.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const onExecute = useCallback(async () => {
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setActionMsg('Enter a valid payout amount.');
      return;
    }
    setBusy('execute');
    setActionMsg(null);
    try {
      await authorizedRequest((token) =>
        executePlatformPayout(token, {
          amount: numericAmount,
          currency: snapshot?.currency ?? 'NGN',
          provider,
          destination: { accountNumber, bankCode, accountName },
        }),
      );
      setActionMsg('Payout submitted.');
      setAmount('');
      await load();
    } catch (error) {
      setActionMsg(error instanceof Error ? error.message : 'Payout failed.');
    } finally {
      setBusy(null);
    }
  }, [amount, provider, accountNumber, bankCode, accountName, snapshot, authorizedRequest, load]);

  const onRetry = useCallback(
    async (payoutId: string) => {
      setBusy(payoutId);
      setActionMsg(null);
      try {
        await authorizedRequest((token) => retryPlatformPayout(token, payoutId));
        setActionMsg(`Retried payout ${payoutId}.`);
        await load();
      } catch (error) {
        setActionMsg(error instanceof Error ? error.message : 'Retry failed.');
      } finally {
        setBusy(null);
      }
    },
    [authorizedRequest, load],
  );

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Operations</p>
          <h1 style={titleStyle}>Treasury &amp; Payouts</h1>
          <p style={detailStyle}>Live platform balances, payout execution, and failed-payout retries.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void load()} style={linkStyle}>Refresh</button>
          <Link href="/revenue" style={linkStyle}>Revenue</Link>
          <Link href="/" style={linkStyle}>Dashboard</Link>
        </div>
      </header>

      {state === 'loading' && <p style={detailStyle}>{message}</p>}
      {state === 'error' && (
        <div style={errorStyle} role="alert">
          {message} <button onClick={() => void load()} style={linkStyle}>Retry</button>
        </div>
      )}

      {state === 'ready' && snapshot && (
        <>
          <section style={gridStyle}>
            <Metric label="Total treasury" value={money(snapshot.totalTreasury, snapshot.currency)} />
            <Metric label="Available" value={money(snapshot.availableBalance, snapshot.currency)} />
            <Metric label="Creator liabilities" value={money(snapshot.creatorLiabilities, snapshot.currency)} />
            <Metric label="Pending payouts" value={money(snapshot.pendingPayouts, snapshot.currency)} />
            <Metric label="Withdrawn" value={money(snapshot.withdrawnBalance, snapshot.currency)} />
          </section>

          <section style={cardStyle}>
            <h2 style={{ ...titleStyle, fontSize: 18 }}>Execute platform payout</h2>
            <div style={formGridStyle}>
              <Field label="Amount"><input style={inputStyle} value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" /></Field>
              <Field label="Provider"><input style={inputStyle} value={provider} onChange={(e) => setProvider(e.target.value)} /></Field>
              <Field label="Account number"><input style={inputStyle} value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} /></Field>
              <Field label="Bank code"><input style={inputStyle} value={bankCode} onChange={(e) => setBankCode(e.target.value)} /></Field>
              <Field label="Account name"><input style={inputStyle} value={accountName} onChange={(e) => setAccountName(e.target.value)} /></Field>
            </div>
            <button onClick={() => void onExecute()} disabled={busy === 'execute'} style={primaryBtnStyle}>
              {busy === 'execute' ? 'Submitting…' : 'Execute payout'}
            </button>
            {actionMsg && <p style={{ ...detailStyle, fontSize: 13 }}>{actionMsg}</p>}
          </section>

          <h2 style={{ ...titleStyle, fontSize: 20, marginTop: 24 }}>Platform payouts</h2>
          <table style={tableStyle}>
            <thead>
              <tr>
                <th style={thStyle}>Reference</th>
                <th style={thStyle}>Amount</th>
                <th style={thStyle}>Status</th>
                <th style={thStyle}>Created</th>
                <th style={thStyle}>Action</th>
              </tr>
            </thead>
            <tbody>
              {payouts.length === 0 && (
                <tr><td style={tdStyle} colSpan={5}>No platform payouts recorded yet.</td></tr>
              )}
              {payouts.map((p) => (
                <tr key={p.id}>
                  <td style={tdStyle}>{p.reference}</td>
                  <td style={tdStyle}>{money(p.amount, p.currency)}</td>
                  <td style={tdStyle}>{p.status}</td>
                  <td style={tdStyle}>{new Date(p.createdAt).toLocaleString()}</td>
                  <td style={tdStyle}>
                    {FAILED_STATUSES.has(p.status) ? (
                      <button onClick={() => void onRetry(p.id)} disabled={busy === p.id} style={linkStyle}>
                        {busy === p.id ? 'Retrying…' : 'Retry'}
                      </button>
                    ) : (
                      <span style={{ color: '#8a948c' }}>—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <article style={metricStyle}>
      <div style={metricLabelStyle}>{label}</div>
      <div style={metricValueStyle}>{value}</div>
    </article>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span style={metricLabelStyle}>{label}</span>
      {children}
    </label>
  );
}

function money(value: number, currency = 'NGN') {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 0 }).format(value);
}

const pageStyle = {
  minHeight: '100vh',
  padding: 32,
  background: '#F6F7F4',
  color: '#1F2923',
  fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
} as const;
const headerStyle = { display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16, alignItems: 'flex-end', marginBottom: 18 } as const;
const eyebrowStyle = { margin: '0 0 8px', color: '#647067', fontSize: 13, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const titleStyle = { margin: 0, color: '#17211B', fontSize: 32, lineHeight: 1.15 } as const;
const detailStyle = { margin: '10px 0 0', color: '#5D665F', fontSize: 15, lineHeight: 1.5 } as const;
const linkStyle = {
  display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '7px 10px',
  border: '1px solid #B9C8B8', borderRadius: 6, background: '#FFFFFF', color: '#223027',
  fontSize: 13, fontWeight: 800, textDecoration: 'none', cursor: 'pointer',
} as const;
const primaryBtnStyle = { ...linkStyle, marginTop: 12, background: '#166534', color: '#fff', borderColor: '#166534', minHeight: 38, padding: '9px 16px' } as const;
const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 } as const;
const formGridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginTop: 12 } as const;
const cardStyle = { marginTop: 24, padding: 18, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricStyle = { padding: 16, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricLabelStyle = { color: '#637065', fontSize: 12, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const metricValueStyle = { marginTop: 6, color: '#17211B', fontSize: 26, fontWeight: 800 } as const;
const inputStyle = { padding: '8px 10px', border: '1px solid #C9D3C7', borderRadius: 6, fontSize: 14 } as const;
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 12, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
