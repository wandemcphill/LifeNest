import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import type { InventoryAlert, InventoryItem } from '@lifenest/contracts';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';
import {
  createInventoryItem,
  getInventoryAlerts,
  listInventory,
  recordInventoryMovement,
} from '../../console/console-api';
import {
  CapabilityGate,
  ConsoleLayout,
  consoleCardStyle,
  consoleInputStyle,
  consoleMetricLabelStyle,
  consolePrimaryButtonStyle,
} from '../../console/console-shell';

type LoadState = 'loading' | 'ready' | 'error';

const ALERT_LABELS: Record<InventoryAlert['kind'], string> = {
  low_stock: 'Low stock',
  expiring: 'Expiring soon',
  expired: 'Expired',
};

const ConsoleInventoryPage: ConsolePage = () => {
  const { organization, authorizedRequest } = useConsoleAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading inventory…');
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [alerts, setAlerts] = useState<InventoryAlert[]>([]);

  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [lowStock, setLowStock] = useState('');
  const [initialStock, setInitialStock] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [busy, setBusy] = useState(false);
  const [formMsg, setFormMsg] = useState<string>();
  const [rowBusy, setRowBusy] = useState<string>();

  const orgId = organization?.id;

  const load = useCallback(async () => {
    if (!orgId) {
      return;
    }
    setState('loading');
    try {
      const [rows, alertRows] = await authorizedRequest((token) =>
        Promise.all([listInventory(token, orgId), getInventoryAlerts(token, orgId)]),
      );
      setItems(rows);
      setAlerts(alertRows);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load inventory.');
    }
  }, [authorizedRequest, orgId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addItem = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!orgId) {
        return;
      }
      const price = Number(unitPrice);
      if (!name.trim() || !Number.isFinite(price) || price < 0) {
        setFormMsg('Name and a valid unit price are required.');
        return;
      }
      setBusy(true);
      setFormMsg(undefined);
      try {
        await authorizedRequest((token) =>
          createInventoryItem(token, orgId, {
            name: name.trim(),
            unitPriceNgn: price,
            sku: sku.trim() || undefined,
            lowStockThreshold: lowStock.trim() ? Number(lowStock) : undefined,
            initialStock: initialStock.trim() ? Number(initialStock) : undefined,
            expiresAt: expiresAt.trim() ? new Date(expiresAt).toISOString() : undefined,
          }),
        );
        setName('');
        setSku('');
        setUnitPrice('');
        setLowStock('');
        setInitialStock('');
        setExpiresAt('');
        setFormMsg('Item added.');
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not add item.');
      } finally {
        setBusy(false);
      }
    },
    [authorizedRequest, expiresAt, initialStock, load, lowStock, name, orgId, sku, unitPrice],
  );

  const move = useCallback(
    async (itemId: string, kind: 'restock' | 'sale', quantity: number) => {
      if (!orgId) {
        return;
      }
      setRowBusy(itemId + kind);
      try {
        const reference = `console-${kind}-${itemId}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}`;
        await authorizedRequest((token) =>
          recordInventoryMovement(token, orgId, itemId, {
            kind,
            quantityDelta: kind === 'restock' ? quantity : -quantity,
            reference,
          }),
        );
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : `Could not ${kind}.`);
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load, orgId],
  );

  return (
    <ConsoleLayout
      title="Inventory"
      eyebrow="Stock"
      description="An append-only movement ledger — quantities merge safely across branches and offline edits."
    >
      <CapabilityGate capability="inventory">
        {alerts.length > 0 && (
          <section style={{ ...consoleCardStyle, borderColor: '#E6C98B', background: '#FDF7EA' }}>
            <h2 style={cardTitleStyle}>Alerts</h2>
            <ul style={alertListStyle}>
              {alerts.map((alert) => (
                <li key={`${alert.itemId}-${alert.kind}`} style={alertRowStyle}>
                  <span style={alertBadgeStyle}>{ALERT_LABELS[alert.kind]}</span>
                  <strong>{alert.itemName}</strong>
                  <span style={mutedStyle}>
                    on hand {alert.onHand}
                    {alert.threshold !== undefined ? ` · threshold ${alert.threshold}` : ''}
                    {alert.expiresAt ? ` · expires ${formatDate(alert.expiresAt)}` : ''}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section style={consoleCardStyle}>
          <h2 style={cardTitleStyle}>Add item</h2>
          <form onSubmit={addItem} style={formStyle}>
            <label style={{ ...fieldStyle, flex: 2 }}>
              <span style={consoleMetricLabelStyle}>Name</span>
              <input style={consoleInputStyle} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label style={fieldStyle}>
              <span style={consoleMetricLabelStyle}>SKU</span>
              <input style={consoleInputStyle} value={sku} onChange={(e) => setSku(e.target.value)} />
            </label>
            <label style={fieldStyle}>
              <span style={consoleMetricLabelStyle}>Unit price (₦)</span>
              <input
                style={consoleInputStyle}
                type="number"
                min="0"
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
              />
            </label>
            <label style={fieldStyle}>
              <span style={consoleMetricLabelStyle}>Low-stock threshold</span>
              <input
                style={consoleInputStyle}
                type="number"
                min="0"
                value={lowStock}
                onChange={(e) => setLowStock(e.target.value)}
              />
            </label>
            <label style={fieldStyle}>
              <span style={consoleMetricLabelStyle}>Initial stock</span>
              <input
                style={consoleInputStyle}
                type="number"
                min="0"
                value={initialStock}
                onChange={(e) => setInitialStock(e.target.value)}
              />
            </label>
            <label style={fieldStyle}>
              <span style={consoleMetricLabelStyle}>Expires</span>
              <input
                style={consoleInputStyle}
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
              />
            </label>
            <button type="submit" disabled={busy} style={consolePrimaryButtonStyle}>
              {busy ? 'Saving…' : 'Add item'}
            </button>
          </form>
          {formMsg && <p style={{ ...mutedStyle, marginTop: 10 }}>{formMsg}</p>}
        </section>

        <section style={consoleCardStyle}>
          <h2 style={cardTitleStyle}>Items</h2>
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
            (items.length === 0 ? (
              <p style={mutedStyle}>No items yet. Add your first stock item above.</p>
            ) : (
              <table style={tableStyle}>
                <thead>
                  <tr>
                    <th style={thStyle}>Item</th>
                    <th style={thStyle}>SKU</th>
                    <th style={thStyle}>On hand</th>
                    <th style={thStyle}>Price</th>
                    <th style={thStyle}>Expires</th>
                    <th style={thStyle}>Stock actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} style={item.lowStock ? lowStockRowStyle : undefined}>
                      <td style={tdStyle}>
                        {item.name}
                        {item.lowStock && <span style={lowStockTagStyle}>low</span>}
                      </td>
                      <td style={tdStyle}>{item.sku ?? '—'}</td>
                      <td style={tdStyle}>{item.onHand}</td>
                      <td style={tdStyle}>₦{item.unitPriceNgn.toLocaleString()}</td>
                      <td style={tdStyle}>{item.expiresAt ? formatDate(item.expiresAt) : '—'}</td>
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            disabled={rowBusy === item.id + 'restock'}
                            onClick={() => void move(item.id, 'restock', 1)}
                            style={stockButtonStyle}
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            disabled={rowBusy === item.id + 'sale' || item.onHand <= 0}
                            onClick={() => void move(item.id, 'sale', 1)}
                            style={stockButtonStyle}
                          >
                            −1 sale
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
        </section>
      </CapabilityGate>
    </ConsoleLayout>
  );
};

export default ConsoleInventoryPage;

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toISOString().slice(0, 10);
}

const cardTitleStyle: CSSProperties = { margin: '0 0 12px', fontSize: 17, fontWeight: 800 };
const formStyle: CSSProperties = { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' };
const fieldStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 5,
  flex: 1,
  minWidth: 130,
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
const alertListStyle: CSSProperties = {
  margin: 0,
  padding: 0,
  listStyle: 'none',
  display: 'flex',
  flexDirection: 'column',
  gap: 8,
};
const alertRowStyle: CSSProperties = { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: 14 };
const alertBadgeStyle: CSSProperties = {
  padding: '3px 9px',
  borderRadius: 999,
  background: '#F0D8A0',
  color: '#7A5310',
  fontSize: 11,
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: 0.4,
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
const lowStockRowStyle: CSSProperties = { background: '#FDF7EA' };
const lowStockTagStyle: CSSProperties = {
  marginLeft: 8,
  padding: '1px 7px',
  borderRadius: 999,
  background: '#F0D8A0',
  color: '#7A5310',
  fontSize: 11,
  fontWeight: 800,
};
const stockButtonStyle: CSSProperties = {
  minHeight: 30,
  padding: '4px 10px',
  border: '1px solid #B9C8B8',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
};
