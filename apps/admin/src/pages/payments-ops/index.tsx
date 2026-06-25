import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  createPaymentReconciliationReport,
  fetchPaymentProviderConfig,
  fetchPaymentProviderStatus,
  fetchReconciliationReports,
  fetchWebhookReceiptSummary,
  fetchWebhookIdempotencyStatus,
  fetchWebhookReceipts,
  previewPaymentSplit,
  updatePaymentProviderConfig,
  type PaymentProviderConfigDto,
  type PaymentProviderHealthDto,
  type PaymentSplitDto,
  type ReconciliationReportDto,
  type WebhookIdempotencyStatusDto,
  type WebhookReceiptDto,
  type WebhookReceiptSummaryDto,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

export default function PaymentsOpsPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading payments operations…');

  const [config, setConfig] = useState<PaymentProviderConfigDto | null>(null);
  const [status, setStatus] = useState<PaymentProviderHealthDto[]>([]);
  const [receipts, setReceipts] = useState<WebhookReceiptDto[]>([]);
  const [summary, setSummary] = useState<WebhookReceiptSummaryDto | null>(null);
  const [reports, setReports] = useState<ReconciliationReportDto[]>([]);

  const [busy, setBusy] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<Record<string, string>>({});

  const [splitAmount, setSplitAmount] = useState('');
  const [split, setSplit] = useState<PaymentSplitDto | null>(null);

  const [idemProvider, setIdemProvider] = useState('paystack');
  const [idemEventId, setIdemEventId] = useState('');
  const [idemResult, setIdemResult] = useState<WebhookIdempotencyStatusDto | null>(null);

  const flash = useCallback((key: string, msg: string) => {
    setActionMsg((prev) => ({ ...prev, [key]: msg }));
  }, []);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const [cfg, st, rec, sum, rep] = await Promise.all([
        authorizedRequest((token) => fetchPaymentProviderConfig(token)),
        authorizedRequest((token) => fetchPaymentProviderStatus(token)).catch(() => []),
        authorizedRequest((token) => fetchWebhookReceipts(token)).catch(() => []),
        authorizedRequest((token) => fetchWebhookReceiptSummary(token)).catch(() => null),
        authorizedRequest((token) => fetchReconciliationReports(token)).catch(() => []),
      ]);
      setConfig(cfg);
      setStatus(Array.isArray(st) ? (st as PaymentProviderHealthDto[]) : []);
      setReceipts(rec);
      setSummary(sum);
      setReports(rep);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load payments operations.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveConfig = useCallback(async () => {
    if (!config) return;
    setBusy('config');
    try {
      const updated = await authorizedRequest((token) =>
        updatePaymentProviderConfig(token, {
          paystackEnabled: config.paystackEnabled,
          korapayEnabled: config.korapayEnabled,
          defaultProvider: config.defaultProvider,
          autoFailover: config.autoFailover,
        }),
      );
      setConfig(updated);
      flash('config', 'Provider config saved.');
    } catch (error) {
      flash('config', error instanceof Error ? error.message : 'Save failed.');
    } finally {
      setBusy(null);
    }
  }, [config, authorizedRequest, flash]);

  const runReconciliation = useCallback(async () => {
    setBusy('recon');
    try {
      await authorizedRequest((token) => createPaymentReconciliationReport(token));
      flash('recon', 'Reconciliation report generated.');
      const rep = await authorizedRequest((token) => fetchReconciliationReports(token)).catch(() => []);
      setReports(rep);
    } catch (error) {
      flash('recon', error instanceof Error ? error.message : 'Reconciliation failed.');
    } finally {
      setBusy(null);
    }
  }, [authorizedRequest, flash]);

  const runSplitPreview = useCallback(async () => {
    const amount = Number(splitAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      flash('split', 'Enter a valid amount.');
      return;
    }
    setBusy('split');
    try {
      const result = await authorizedRequest((token) => previewPaymentSplit(token, amount));
      setSplit(result);
      flash('split', '');
    } catch (error) {
      flash('split', error instanceof Error ? error.message : 'Preview failed.');
    } finally {
      setBusy(null);
    }
  }, [splitAmount, authorizedRequest, flash]);

  const runIdempotencyLookup = useCallback(async () => {
    const eventId = idemEventId.trim();
    if (!eventId) {
      flash('idem', 'Enter an event ID.');
      return;
    }
    setBusy('idem');
    try {
      const result = await authorizedRequest((token) =>
        fetchWebhookIdempotencyStatus(token, idemProvider, eventId),
      );
      setIdemResult(result);
      flash('idem', '');
    } catch (error) {
      flash('idem', error instanceof Error ? error.message : 'Lookup failed.');
    } finally {
      setBusy(null);
    }
  }, [idemProvider, idemEventId, authorizedRequest, flash]);

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Finance ops</p>
          <h1 style={titleStyle}>Payments Operations</h1>
          <p style={detailStyle}>Provider config, webhook receipts, reconciliation reports, and split preview.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={() => void load()} style={linkStyle}>Refresh</button>
          <Link href="/treasury" style={linkStyle}>Treasury</Link>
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
          {/* Provider config */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Provider configuration</h2>
            {config && (
              <div style={formGridStyle}>
                <Toggle label="Paystack enabled" checked={config.paystackEnabled}
                  onChange={(v) => setConfig({ ...config, paystackEnabled: v })} />
                <Toggle label="Korapay enabled" checked={config.korapayEnabled}
                  onChange={(v) => setConfig({ ...config, korapayEnabled: v })} />
                <Toggle label="Auto failover" checked={config.autoFailover}
                  onChange={(v) => setConfig({ ...config, autoFailover: v })} />
                <label style={fieldStyle}>
                  <span style={metricLabelStyle}>Default provider</span>
                  <select style={inputStyle} value={config.defaultProvider}
                    onChange={(e) => setConfig({ ...config, defaultProvider: e.target.value })}>
                    <option value="paystack">paystack</option>
                    <option value="korapay">korapay</option>
                  </select>
                </label>
              </div>
            )}
            <div style={saveRowStyle}>
              <button onClick={() => void saveConfig()} disabled={busy === 'config'} style={primaryBtnStyle}>
                {busy === 'config' ? 'Saving…' : 'Save config'}
              </button>
              {actionMsg.config && <span style={msgStyle}>{actionMsg.config}</span>}
            </div>
            {status.length > 0 && (
              <p style={hintStyle}>
                Health: {status.map((s) => `${s.provider}: ${s.healthy ? 'healthy' : 'down'}`).join(' · ')}
              </p>
            )}
          </section>

          {/* Webhook summary + receipts */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Webhook receipts</h2>
            {summary && (
              <div style={gridStyle}>
                <Metric label="Receipts" value={String(summary.receiptCount)} />
                <Metric label="Duplicates" value={String(summary.duplicateCount)} />
                <Metric label="Verified sig" value={String(summary.verifiedSignatureCount)} />
                <Metric label="Unverified sig" value={String(summary.unverifiedSignatureCount)} />
                <Metric label="Retryable" value={String(summary.retryableCount)} />
                <Metric label="Failed" value={String(summary.failedCount)} />
              </div>
            )}
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Provider</th>
                  <th style={thStyle}>Event</th>
                  <th style={thStyle}>Status</th>
                  <th style={thStyle}>Sig</th>
                  <th style={thStyle}>Dup</th>
                  <th style={thStyle}>Last received</th>
                </tr>
              </thead>
              <tbody>
                {receipts.length === 0 && <tr><td style={tdStyle} colSpan={6}>No webhook receipts recorded.</td></tr>}
                {receipts.slice(0, 100).map((r) => (
                  <tr key={r.key}>
                    <td style={tdStyle}>{r.provider}</td>
                    <td style={tdStyle}>{r.eventId}</td>
                    <td style={tdStyle}>{r.processingStatus}{r.lastError ? ` — ${r.lastError}` : ''}</td>
                    <td style={tdStyle}>{r.signatureVerified ? '✓' : '—'}</td>
                    <td style={tdStyle}>{r.duplicate ? r.duplicateCount : '—'}</td>
                    <td style={tdStyle}>{new Date(r.lastReceivedAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Reconciliation */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Reconciliation reports</h2>
            <div style={saveRowStyle}>
              <button onClick={() => void runReconciliation()} disabled={busy === 'recon'} style={primaryBtnStyle}>
                {busy === 'recon' ? 'Generating…' : 'Generate report'}
              </button>
              {actionMsg.recon && <span style={msgStyle}>{actionMsg.recon}</span>}
            </div>
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Generated</th>
                  <th style={thStyle}>Txns</th>
                  <th style={thStyle}>Provider records</th>
                  <th style={thStyle}>Gross</th>
                  <th style={thStyle}>Platform</th>
                  <th style={thStyle}>Mismatches</th>
                </tr>
              </thead>
              <tbody>
                {reports.length === 0 && <tr><td style={tdStyle} colSpan={6}>No reconciliation reports yet.</td></tr>}
                {reports.slice(0, 50).map((r) => (
                  <tr key={r.id}>
                    <td style={tdStyle}>{new Date(r.generatedAt).toLocaleString()}</td>
                    <td style={tdStyle}>{r.transactionCount}</td>
                    <td style={tdStyle}>{r.providerRecordCount}</td>
                    <td style={tdStyle}>{r.totals?.grossAmount ?? '—'}</td>
                    <td style={tdStyle}>{r.totals?.platformAmount ?? '—'}</td>
                    <td style={tdStyle}>{r.mismatches?.length ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Split preview */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Split preview</h2>
            <p style={hintStyle}>Preview the platform/recipient split for a given gross amount.</p>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <label style={fieldStyle}>
                <span style={metricLabelStyle}>Amount</span>
                <input style={inputStyle} inputMode="decimal" value={splitAmount}
                  onChange={(e) => setSplitAmount(e.target.value)} />
              </label>
              <button onClick={() => void runSplitPreview()} disabled={busy === 'split'} style={primaryBtnStyle}>
                {busy === 'split' ? 'Calculating…' : 'Preview'}
              </button>
              {actionMsg.split && <span style={msgStyle}>{actionMsg.split}</span>}
            </div>
            {split && (
              <div style={{ ...gridStyle, marginTop: 12 }}>
                <Metric label="Gross" value={String(split.grossAmount)} />
                <Metric label={`Platform (${split.platformPercentage}%)`} value={String(split.platformAmount)} />
                <Metric label={`Recipient (${split.recipientPercentage}%)`} value={String(split.recipientAmount)} />
              </div>
            )}
          </section>

          {/* Webhook idempotency lookup */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Webhook idempotency lookup</h2>
            <p style={hintStyle}>Check whether a provider event has already been processed (and would be deduplicated).</p>
            <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <label style={fieldStyle}>
                <span style={metricLabelStyle}>Provider</span>
                <select style={inputStyle} value={idemProvider} onChange={(e) => setIdemProvider(e.target.value)}>
                  <option value="paystack">paystack</option>
                  <option value="korapay">korapay</option>
                </select>
              </label>
              <label style={fieldStyle}>
                <span style={metricLabelStyle}>Event ID</span>
                <input style={inputStyle} value={idemEventId} onChange={(e) => setIdemEventId(e.target.value)} />
              </label>
              <button onClick={() => void runIdempotencyLookup()} disabled={busy === 'idem'} style={primaryBtnStyle}>
                {busy === 'idem' ? 'Looking up…' : 'Look up'}
              </button>
              {actionMsg.idem && <span style={msgStyle}>{actionMsg.idem}</span>}
            </div>
            {idemResult && (
              <div style={{ ...gridStyle, marginTop: 12 }}>
                <Metric label="Processed" value={idemResult.processed ? 'yes' : 'no'} />
                <Metric label="Dup ignored" value={idemResult.duplicateWouldBeIgnored ? 'yes' : 'no'} />
                <Metric label="Receipt status" value={idemResult.receipt?.processingStatus ?? '—'} />
              </div>
            )}
          </section>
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

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ ...fieldStyle, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span style={metricLabelStyle}>{label}</span>
    </label>
  );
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
const hintStyle = { margin: '8px 0 0', color: '#637065', fontSize: 13, lineHeight: 1.45 } as const;
const msgStyle = { color: '#5D665F', fontSize: 13 } as const;
const fieldStyle = { display: 'flex', flexDirection: 'column' as const, gap: 4 } as const;
const saveRowStyle = { display: 'flex', gap: 12, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' as const } as const;
const linkStyle = {
  display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '7px 10px',
  border: '1px solid #B9C8B8', borderRadius: 6, background: '#FFFFFF', color: '#223027',
  fontSize: 13, fontWeight: 800, textDecoration: 'none', cursor: 'pointer',
} as const;
const primaryBtnStyle = { ...linkStyle, background: '#166534', color: '#fff', borderColor: '#166534', minHeight: 38, padding: '9px 16px' } as const;
const gridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 } as const;
const formGridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 } as const;
const cardStyle = { marginTop: 20, padding: 18, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricStyle = { padding: 16, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FBFCFA' } as const;
const metricLabelStyle = { color: '#637065', fontSize: 12, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const metricValueStyle = { marginTop: 6, color: '#17211B', fontSize: 22, fontWeight: 800 } as const;
const inputStyle = { padding: '8px 10px', border: '1px solid #C9D3C7', borderRadius: 6, fontSize: 14 } as const;
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 12, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
