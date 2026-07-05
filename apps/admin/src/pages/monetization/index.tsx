import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { EscrowFeeTierDto } from '@lifenest/contracts';
import {
  configureEscrowFeeTiers,
  fetchCoinConversionConfig,
  fetchEconomySettings,
  fetchEscrowFeeTiers,
  fetchPostingFees,
  fetchTippingCommission,
  updateCoinConversionConfig,
  updateCommissionCategory,
  updateOrgCommerceCommission,
  updatePostingFees,
  updateTippingCommission,
  type CoinConversionConfigDto,
  type CommissionPolicyDto,
  type PostingFeeMapDto,
} from '../../lib/admin-api';
import { useAdminAuth } from '../../modules/auth/admin-auth';

type LoadState = 'loading' | 'ready' | 'error';

interface EditableTier {
  id?: string;
  minAmount: string;
  maxAmount: string;
  feeAmount: string;
  currency: string;
  active: boolean;
}

function tierToEditable(tier: EscrowFeeTierDto): EditableTier {
  return {
    id: tier.id,
    minAmount: String(tier.minAmount ?? ''),
    maxAmount: tier.maxAmount === undefined || tier.maxAmount === null ? '' : String(tier.maxAmount),
    feeAmount: String(tier.feeAmount ?? ''),
    currency: tier.currency ?? 'NGN',
    active: tier.active ?? true,
  };
}

export default function MonetizationPage() {
  const { authorizedRequest } = useAdminAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading monetization config…');

  const [postingFees, setPostingFees] = useState<PostingFeeMapDto | null>(null);
  const [commission, setCommission] = useState('');
  const [orgCommission, setOrgCommission] = useState('');
  const [commissionPolicies, setCommissionPolicies] = useState<Record<string, CommissionPolicyDto>>({});
  const [coinConfig, setCoinConfig] = useState<CoinConversionConfigDto | null>(null);
  const [tiers, setTiers] = useState<EditableTier[]>([]);

  const [busy, setBusy] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setState('loading');
    try {
      const [fees, comm, coins, feeTiers, economy] = await Promise.all([
        authorizedRequest((token) => fetchPostingFees(token)),
        authorizedRequest((token) => fetchTippingCommission(token)),
        authorizedRequest((token) => fetchCoinConversionConfig(token)),
        authorizedRequest((token) => fetchEscrowFeeTiers(token)).catch(() => [] as EscrowFeeTierDto[]),
        authorizedRequest((token) => fetchEconomySettings(token)),
      ]);
      setPostingFees(fees);
      setCommission(String(comm.tipCommissionPercent ?? ''));
      setOrgCommission(String(economy.orgCommerceCommissionPercent ?? ''));
      setCommissionPolicies(economy.commissionPolicies ?? {});
      setCoinConfig(coins);
      setTiers(feeTiers.map(tierToEditable));
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load monetization config.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const flash = useCallback((key: string, msg: string) => {
    setActionMsg((prev) => ({ ...prev, [key]: msg }));
  }, []);

  const savePostingFees = useCallback(async () => {
    if (!postingFees) return;
    setBusy('postingFees');
    try {
      const updated = await authorizedRequest((token) =>
        updatePostingFees(token, {
          PHOTO: Number(postingFees.PHOTO),
          VIDEO: Number(postingFees.VIDEO),
          FEATURED: Number(postingFees.FEATURED),
        }),
      );
      setPostingFees(updated);
      flash('postingFees', 'Posting fees saved.');
    } catch (error) {
      flash('postingFees', error instanceof Error ? error.message : 'Save failed.');
    } finally {
      setBusy(null);
    }
  }, [postingFees, authorizedRequest, flash]);

  const saveCommission = useCallback(async () => {
    const percent = Number(commission);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      flash('commission', 'Enter a percent between 0 and 100.');
      return;
    }
    setBusy('commission');
    try {
      const updated = await authorizedRequest((token) => updateTippingCommission(token, percent));
      setCommission(String(updated.tipCommissionPercent));
      flash('commission', 'Tip commission saved.');
    } catch (error) {
      flash('commission', error instanceof Error ? error.message : 'Save failed.');
    } finally {
      setBusy(null);
    }
  }, [commission, authorizedRequest, flash]);

  const saveOrgCommission = useCallback(async () => {
    const percent = Number(orgCommission);
    if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
      flash('orgCommission', 'Enter a percent between 0 and 100.');
      return;
    }
    setBusy('orgCommission');
    try {
      const updated = await authorizedRequest((token) => updateOrgCommerceCommission(token, percent));
      setOrgCommission(String(updated.orgCommerceCommissionPercent));
      flash('orgCommission', 'Institution booking commission saved.');
    } catch (error) {
      flash('orgCommission', error instanceof Error ? error.message : 'Save failed.');
    } finally {
      setBusy(null);
    }
  }, [orgCommission, authorizedRequest, flash]);

  const saveCategoryPercent = useCallback(
    async (category: string, value: string) => {
      const pct = Number(value);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        flash(`cat:${category}`, 'Enter a percent between 0 and 100.');
        return;
      }
      setBusy(`cat:${category}`);
      try {
        const updated = await authorizedRequest((token) =>
          updateCommissionCategory(token, category, pct),
        );
        setCommissionPolicies(updated.commissionPolicies ?? {});
        flash(`cat:${category}`, 'Saved.');
      } catch (error) {
        flash(`cat:${category}`, error instanceof Error ? error.message : 'Save failed.');
      } finally {
        setBusy(null);
      }
    },
    [authorizedRequest, flash],
  );

  const saveCoinConfig = useCallback(async () => {
    if (!coinConfig) return;
    const rate = Number(coinConfig.rate);
    const feePercent = Number(coinConfig.feePercent);
    if (!Number.isFinite(rate) || rate <= 0) {
      flash('coins', 'Rate must be greater than 0.');
      return;
    }
    if (!Number.isFinite(feePercent) || feePercent < 0 || feePercent > 100) {
      flash('coins', 'Fee percent must be between 0 and 100.');
      return;
    }
    setBusy('coins');
    try {
      const updated = await authorizedRequest((token) =>
        updateCoinConversionConfig(token, { rate, feePercent }),
      );
      setCoinConfig(updated);
      flash('coins', 'Coin conversion config saved.');
    } catch (error) {
      flash('coins', error instanceof Error ? error.message : 'Save failed.');
    } finally {
      setBusy(null);
    }
  }, [coinConfig, authorizedRequest, flash]);

  const saveTiers = useCallback(async () => {
    const payload: EscrowFeeTierDto[] = [];
    for (const t of tiers) {
      const minAmount = Number(t.minAmount);
      const feeAmount = Number(t.feeAmount);
      if (!Number.isFinite(minAmount) || minAmount < 0 || !Number.isFinite(feeAmount) || feeAmount < 0) {
        flash('tiers', 'Each tier needs a valid min amount and fee amount.');
        return;
      }
      payload.push({
        ...(t.id ? { id: t.id } : {}),
        minAmount,
        ...(t.maxAmount.trim() === '' ? {} : { maxAmount: Number(t.maxAmount) }),
        feeAmount,
        currency: t.currency.trim() || 'NGN',
        active: t.active,
      });
    }
    setBusy('tiers');
    try {
      const updated = await authorizedRequest((token) => configureEscrowFeeTiers(token, payload));
      setTiers(updated.map(tierToEditable));
      flash('tiers', 'Escrow fee tiers saved.');
    } catch (error) {
      flash('tiers', error instanceof Error ? error.message : 'Save failed.');
    } finally {
      setBusy(null);
    }
  }, [tiers, authorizedRequest, flash]);

  const updateTier = useCallback((index: number, patch: Partial<EditableTier>) => {
    setTiers((prev) => prev.map((t, i) => (i === index ? { ...t, ...patch } : t)));
  }, []);

  const addTier = useCallback(() => {
    setTiers((prev) => [...prev, { minAmount: '', maxAmount: '', feeAmount: '', currency: 'NGN', active: true }]);
  }, []);

  const removeTier = useCallback((index: number) => {
    setTiers((prev) => prev.filter((_, i) => i !== index));
  }, []);

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Finance ops</p>
          <h1 style={titleStyle}>Monetization Config</h1>
          <p style={detailStyle}>
            Platform revenue levers — posting fees, tip commission, coin conversion rate, and escrow fee tiers.
          </p>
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
          {/* Posting fees */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Posting fees</h2>
            <p style={hintStyle}>Charged to creators before content is published. Amount per post type.</p>
            {postingFees && (
              <div style={formGridStyle}>
                <Field label="Photo post">
                  <input style={inputStyle} inputMode="decimal" value={postingFees.PHOTO}
                    onChange={(e) => setPostingFees({ ...postingFees, PHOTO: e.target.value as unknown as number })} />
                </Field>
                <Field label="Video post">
                  <input style={inputStyle} inputMode="decimal" value={postingFees.VIDEO}
                    onChange={(e) => setPostingFees({ ...postingFees, VIDEO: e.target.value as unknown as number })} />
                </Field>
                <Field label="Featured post">
                  <input style={inputStyle} inputMode="decimal" value={postingFees.FEATURED}
                    onChange={(e) => setPostingFees({ ...postingFees, FEATURED: e.target.value as unknown as number })} />
                </Field>
              </div>
            )}
            <SaveRow busy={busy === 'postingFees'} onSave={() => void savePostingFees()} msg={actionMsg.postingFees} />
          </section>

          {/* Tip commission */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Tip commission</h2>
            <p style={hintStyle}>Platform&rsquo;s percentage cut of every appreciation/tip.</p>
            <div style={formGridStyle}>
              <Field label="Commission percent (%)">
                <input style={inputStyle} inputMode="decimal" value={commission}
                  onChange={(e) => setCommission(e.target.value)} />
              </Field>
            </div>
            <SaveRow busy={busy === 'commission'} onSave={() => void saveCommission()} msg={actionMsg.commission} />
          </section>

          {/* Institution booking commission (org-commerce) */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Institution booking commission</h2>
            <p style={hintStyle}>
              Platform&rsquo;s percentage cut of institution service bookings. Drives the reported
              commission/net split; escrow &amp; ledger remain the source of truth for money moved.
            </p>
            <div style={formGridStyle}>
              <Field label="Commission percent (%)">
                <input style={inputStyle} inputMode="decimal" value={orgCommission}
                  onChange={(e) => setOrgCommission(e.target.value)} />
              </Field>
            </div>
            <SaveRow busy={busy === 'orgCommission'} onSave={() => void saveOrgCommission()} msg={actionMsg.orgCommission} />
          </section>

          {/* Commission by category (the take-rate resolver) */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Commission by category</h2>
            <p style={hintStyle}>
              Platform take-rate per economic category, resolved at settlement. Percent categories are
              editable here; capped/flat/none policies (e.g. prescriptions) are shown read-only and set via env.
            </p>
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Category</th>
                  <th style={thStyle}>Policy</th>
                  <th style={thStyle}>Value</th>
                  <th style={thStyle}></th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(commissionPolicies).map(([category, policy]) => (
                  <tr key={category}>
                    <td style={tdStyle}>{category}</td>
                    <td style={tdStyle}>{policy.kind}</td>
                    <td style={tdStyle}>
                      {policy.kind === 'percent' ? (
                        <input
                          style={{ ...cellInputStyle, width: 90 }}
                          inputMode="decimal"
                          defaultValue={policy.pct}
                          onBlur={(e) => {
                            if (Number(e.target.value) !== policy.pct) {
                              void saveCategoryPercent(category, e.target.value);
                            }
                          }}
                        />
                      ) : policy.kind === 'percent_capped' ? (
                        <span>{policy.pct}% · floor {policy.floor} · cap {policy.cap}</span>
                      ) : policy.kind === 'flat' ? (
                        <span>flat {policy.amount}</span>
                      ) : (
                        <span>—</span>
                      )}
                    </td>
                    <td style={tdStyle}>
                      {actionMsg[`cat:${category}`] && (
                        <span style={{ fontSize: 12, color: '#5D665F' }}>{actionMsg[`cat:${category}`]}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Coin conversion */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Coin conversion</h2>
            <p style={hintStyle}>
              Rate = NGN value per coin. Fee = platform cut of the gross conversion. net = coins × rate × (1 − fee%).
            </p>
            {coinConfig && (
              <div style={formGridStyle}>
                <Field label="Rate (NGN per coin)">
                  <input style={inputStyle} inputMode="decimal" value={coinConfig.rate}
                    onChange={(e) => setCoinConfig({ ...coinConfig, rate: e.target.value as unknown as number })} />
                </Field>
                <Field label="Fee percent (%)">
                  <input style={inputStyle} inputMode="decimal" value={coinConfig.feePercent}
                    onChange={(e) => setCoinConfig({ ...coinConfig, feePercent: e.target.value as unknown as number })} />
                </Field>
              </div>
            )}
            <SaveRow busy={busy === 'coins'} onSave={() => void saveCoinConfig()} msg={actionMsg.coins} />
          </section>

          {/* Escrow fee tiers */}
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Escrow fee tiers</h2>
            <p style={hintStyle}>
              Protected-transaction fee schedule. Each tier applies a flat fee for amounts in [min, max). Leave max blank for the top tier.
            </p>
            <table style={tableStyle}>
              <thead>
                <tr>
                  <th style={thStyle}>Min amount</th>
                  <th style={thStyle}>Max amount</th>
                  <th style={thStyle}>Fee amount</th>
                  <th style={thStyle}>Currency</th>
                  <th style={thStyle}>Active</th>
                  <th style={thStyle}></th>
                </tr>
              </thead>
              <tbody>
                {tiers.length === 0 && (
                  <tr><td style={tdStyle} colSpan={6}>No fee tiers configured.</td></tr>
                )}
                {tiers.map((t, i) => (
                  <tr key={t.id ?? `new-${i}`}>
                    <td style={tdStyle}>
                      <input style={cellInputStyle} inputMode="decimal" value={t.minAmount}
                        onChange={(e) => updateTier(i, { minAmount: e.target.value })} />
                    </td>
                    <td style={tdStyle}>
                      <input style={cellInputStyle} inputMode="decimal" placeholder="∞" value={t.maxAmount}
                        onChange={(e) => updateTier(i, { maxAmount: e.target.value })} />
                    </td>
                    <td style={tdStyle}>
                      <input style={cellInputStyle} inputMode="decimal" value={t.feeAmount}
                        onChange={(e) => updateTier(i, { feeAmount: e.target.value })} />
                    </td>
                    <td style={tdStyle}>
                      <input style={{ ...cellInputStyle, width: 70 }} value={t.currency}
                        onChange={(e) => updateTier(i, { currency: e.target.value.toUpperCase() })} />
                    </td>
                    <td style={tdStyle}>
                      <input type="checkbox" checked={t.active}
                        onChange={(e) => updateTier(i, { active: e.target.checked })} />
                    </td>
                    <td style={tdStyle}>
                      <button onClick={() => removeTier(i)} style={linkStyle}>Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 12, flexWrap: 'wrap' }}>
              <button onClick={addTier} style={linkStyle}>+ Add tier</button>
              <button onClick={() => void saveTiers()} disabled={busy === 'tiers'} style={primaryBtnStyle}>
                {busy === 'tiers' ? 'Saving…' : 'Save all tiers'}
              </button>
              {actionMsg.tiers && <span style={{ ...detailStyle, margin: 0, fontSize: 13 }}>{actionMsg.tiers}</span>}
            </div>
          </section>
        </>
      )}
    </main>
  );
}

function SaveRow({ busy, onSave, msg }: { busy: boolean; onSave: () => void; msg?: string }) {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 4, flexWrap: 'wrap' }}>
      <button onClick={onSave} disabled={busy} style={primaryBtnStyle}>{busy ? 'Saving…' : 'Save'}</button>
      {msg && <span style={{ ...detailStyle, margin: 0, fontSize: 13 }}>{msg}</span>}
    </div>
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
const cardTitleStyle = { margin: 0, color: '#17211B', fontSize: 18 } as const;
const detailStyle = { margin: '10px 0 0', color: '#5D665F', fontSize: 15, lineHeight: 1.5 } as const;
const hintStyle = { margin: '6px 0 12px', color: '#637065', fontSize: 13, lineHeight: 1.45 } as const;
const linkStyle = {
  display: 'inline-flex', alignItems: 'center', minHeight: 34, padding: '7px 10px',
  border: '1px solid #B9C8B8', borderRadius: 6, background: '#FFFFFF', color: '#223027',
  fontSize: 13, fontWeight: 800, textDecoration: 'none', cursor: 'pointer',
} as const;
const primaryBtnStyle = { ...linkStyle, background: '#166534', color: '#fff', borderColor: '#166534', minHeight: 38, padding: '9px 16px' } as const;
const formGridStyle = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 12 } as const;
const cardStyle = { marginTop: 20, padding: 18, border: '1px solid #DDE3DA', borderRadius: 8, background: '#FFFFFF' } as const;
const metricLabelStyle = { color: '#637065', fontSize: 12, fontWeight: 800, textTransform: 'uppercase' as const } as const;
const inputStyle = { padding: '8px 10px', border: '1px solid #C9D3C7', borderRadius: 6, fontSize: 14 } as const;
const cellInputStyle = { ...inputStyle, width: 110 } as const;
const errorStyle = { margin: '12px 0', padding: '12px 16px', border: '1px solid #E2B4B4', borderRadius: 8, background: '#FBEAEA', color: '#7C2D12' } as const;
const tableStyle = { width: '100%', marginTop: 8, borderCollapse: 'collapse' as const, background: '#FFFFFF', border: '1px solid #DDE3DA', borderRadius: 8 } as const;
const thStyle = { textAlign: 'left' as const, padding: '10px 12px', borderBottom: '1px solid #DDE3DA', color: '#637065', fontSize: 12, textTransform: 'uppercase' as const } as const;
const tdStyle = { padding: '10px 12px', borderBottom: '1px solid #EEF1ED', fontSize: 14 } as const;
