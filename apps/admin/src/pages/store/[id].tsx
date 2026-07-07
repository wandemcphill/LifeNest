import Link from 'next/link';
import { useRouter } from 'next/router';
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { useStoreAuth, type StorePage } from '../../store/store-auth';
import {
  addProduct,
  getStorefront,
  listCatalog,
  listOrders,
  updateInventory,
  updateOrderLogistics,
  updateOrderStatus,
  updateProductApproval,
  type StorefrontDto,
  type StorefrontOrderDto,
  type StorefrontOrderStatus,
  type StorefrontProductDto,
} from '../../store/store-api';

type LoadState = 'loading' | 'ready' | 'error';

// Any status can follow any other server-side (no rigid transition graph like
// org-commerce bookings); this is just the sensible next-step set to offer.
const NEXT_STATUSES: Record<StorefrontOrderStatus, StorefrontOrderStatus[]> = {
  pending_payment: ['paid', 'cancelled'],
  paid: ['processing', 'cancelled'],
  processing: ['fulfilled', 'cancelled'],
  fulfilled: [],
  cancelled: [],
};

const StoreDetailPage: StorePage = () => {
  const router = useRouter();
  const storefrontId = typeof router.query.id === 'string' ? router.query.id : undefined;
  const { authorizedRequest } = useStoreAuth();

  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading…');
  const [storefront, setStorefront] = useState<StorefrontDto>();
  const [products, setProducts] = useState<StorefrontProductDto[]>([]);
  const [orders, setOrders] = useState<StorefrontOrderDto[]>([]);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [busy, setBusy] = useState(false);
  const [formMsg, setFormMsg] = useState<string>();
  const [rowBusy, setRowBusy] = useState<string>();

  const load = useCallback(async () => {
    if (!storefrontId) {
      return;
    }
    setState('loading');
    try {
      const [sf, catalog, orderList] = await authorizedRequest((token) =>
        Promise.all([
          getStorefront(token, storefrontId),
          listCatalog(token, storefrontId),
          listOrders(token, storefrontId),
        ]),
      );
      setStorefront(sf);
      setProducts(catalog);
      setOrders(orderList);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load this storefront.');
    }
  }, [authorizedRequest, storefrontId]);

  useEffect(() => {
    void load();
  }, [load]);

  const addNewProduct = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!storefrontId) {
        return;
      }
      const priceNgn = Number(price);
      const stockCount = stock.trim() ? Number(stock) : undefined;
      if (!name.trim() || !Number.isFinite(priceNgn) || priceNgn < 0) {
        setFormMsg('Name and a valid price are required.');
        return;
      }
      setBusy(true);
      setFormMsg(undefined);
      try {
        await authorizedRequest((token) =>
          addProduct(token, storefrontId, { name: name.trim(), price: priceNgn, stock: stockCount }),
        );
        setName('');
        setPrice('');
        setStock('');
        setFormMsg('Product added — approve it below to make it visible.');
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not add product.');
      } finally {
        setBusy(false);
      }
    },
    [authorizedRequest, load, name, price, stock, storefrontId],
  );

  const approve = useCallback(
    async (product: StorefrontProductDto) => {
      if (!storefrontId) {
        return;
      }
      setRowBusy(product.id);
      try {
        await authorizedRequest((token) =>
          updateProductApproval(token, storefrontId, product.id, 'approved'),
        );
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not approve product.');
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load, storefrontId],
  );

  const adjustStock = useCallback(
    async (product: StorefrontProductDto, delta: number) => {
      if (!storefrontId) {
        return;
      }
      setRowBusy(product.id);
      try {
        await authorizedRequest((token) =>
          updateInventory(token, storefrontId, product.id, { stockDelta: delta }),
        );
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not update stock.');
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load, storefrontId],
  );

  const advanceOrder = useCallback(
    async (orderId: string, status: StorefrontOrderStatus) => {
      setRowBusy(orderId);
      try {
        await authorizedRequest((token) => updateOrderStatus(token, orderId, status));
        if (status === 'processing') {
          await authorizedRequest((token) => updateOrderLogistics(token, orderId, { status: 'packing' }));
        }
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not update order.');
      } finally {
        setRowBusy(undefined);
      }
    },
    [authorizedRequest, load],
  );

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <Link href="/store" style={backLinkStyle}>
            ← Your storefronts
          </Link>
          <h1 style={titleStyle}>{storefront?.name ?? 'Storefront'}</h1>
        </div>
      </header>

      {state === 'loading' && <p style={mutedStyle}>{message}</p>}
      {state === 'error' && (
        <p style={errorStyle} role="alert">
          {message}{' '}
          <button type="button" onClick={() => void load()} style={inlineButtonStyle}>
            Retry
          </button>
        </p>
      )}

      {state === 'ready' && (
        <>
          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Add a product</h2>
            <form onSubmit={addNewProduct} style={formStyle}>
              <label style={{ ...fieldStyle, flex: 2 }}>
                <span style={labelStyle}>Name</span>
                <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label style={fieldStyle}>
                <span style={labelStyle}>Price (₦)</span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </label>
              <label style={fieldStyle}>
                <span style={labelStyle}>Initial stock</span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                />
              </label>
              <button type="submit" disabled={busy} style={primaryButtonStyle}>
                {busy ? 'Adding…' : 'Add product'}
              </button>
            </form>
            {formMsg && <p style={{ ...mutedStyle, marginTop: 8 }}>{formMsg}</p>}
          </section>

          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Products</h2>
            {products.length === 0 ? (
              <p style={mutedStyle}>No products yet. Add one above.</p>
            ) : (
              <table style={tableStyle}>
                <thead>
                  <tr>
                    <th style={thStyle}>Product</th>
                    <th style={thStyle}>Price</th>
                    <th style={thStyle}>Stock</th>
                    <th style={thStyle}>Status</th>
                    <th style={thStyle}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td style={tdStyle}>{product.name}</td>
                      <td style={tdStyle}>₦{product.price.toLocaleString()}</td>
                      <td style={tdStyle}>{product.stock}</td>
                      <td style={tdStyle}>
                        <span style={approvalTagStyle(product.approvalStatus)}>
                          {product.approvalStatus}
                        </span>
                      </td>
                      <td style={tdStyle}>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {product.approvalStatus !== 'approved' && (
                            <button
                              type="button"
                              disabled={rowBusy === product.id}
                              onClick={() => void approve(product)}
                              style={smallButtonStyle}
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={rowBusy === product.id}
                            onClick={() => void adjustStock(product, 1)}
                            style={smallButtonStyle}
                          >
                            +1 stock
                          </button>
                          <button
                            type="button"
                            disabled={rowBusy === product.id || product.stock <= 0}
                            onClick={() => void adjustStock(product, -1)}
                            style={smallButtonStyle}
                          >
                            −1 stock
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>

          <section style={cardStyle}>
            <h2 style={cardTitleStyle}>Orders</h2>
            {orders.length === 0 ? (
              <p style={mutedStyle}>No orders yet.</p>
            ) : (
              <table style={tableStyle}>
                <thead>
                  <tr>
                    <th style={thStyle}>Order</th>
                    <th style={thStyle}>Items</th>
                    <th style={thStyle}>Total</th>
                    <th style={thStyle}>Status</th>
                    <th style={thStyle}>Advance</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const next = NEXT_STATUSES[order.status] ?? [];
                    return (
                      <tr key={order.id}>
                        <td style={tdStyle}>{order.id.slice(0, 8)}</td>
                        <td style={tdStyle}>
                          {order.items.reduce((sum, item) => sum + item.quantity, 0)} item(s)
                        </td>
                        <td style={tdStyle}>₦{order.totalAmount.toLocaleString()}</td>
                        <td style={tdStyle}>
                          <span style={statusTagStyle}>{order.status.replace(/_/g, ' ')}</span>
                        </td>
                        <td style={tdStyle}>
                          {next.length === 0 ? (
                            <span style={mutedStyle}>—</span>
                          ) : (
                            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                              {next.map((status) => (
                                <button
                                  key={status}
                                  type="button"
                                  disabled={rowBusy === order.id}
                                  onClick={() => void advanceOrder(order.id, status)}
                                  style={smallButtonStyle}
                                >
                                  {status.replace(/_/g, ' ')}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </main>
  );
};

export default StoreDetailPage;

function approvalTagStyle(status: string): CSSProperties {
  const palette: Record<string, { bg: string; fg: string }> = {
    approved: { bg: '#E7F0E9', fg: '#1F6E43' },
    pending: { bg: '#FDF3D6', fg: '#8A6D1D' },
    rejected: { bg: '#FBE4E1', fg: '#8A2318' },
  };
  const { bg, fg } = palette[status] ?? palette.pending;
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

const FONT =
  'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const pageStyle: CSSProperties = {
  minHeight: '100vh',
  padding: 32,
  background: '#F6F7F4',
  color: '#1F2923',
  fontFamily: FONT,
  maxWidth: 1000,
  margin: '0 auto',
};
const headerStyle: CSSProperties = { marginBottom: 20 };
const backLinkStyle: CSSProperties = {
  color: '#1F6E43',
  fontWeight: 700,
  fontSize: 13,
  textDecoration: 'none',
};
const titleStyle: CSSProperties = { margin: '8px 0 0', fontSize: 26, fontWeight: 800 };
const cardStyle: CSSProperties = {
  padding: 18,
  border: '1px solid #DDE3DA',
  borderRadius: 10,
  background: '#FFFFFF',
  marginBottom: 18,
};
const cardTitleStyle: CSSProperties = { margin: '0 0 12px', fontSize: 17, fontWeight: 800 };
const formStyle: CSSProperties = { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' };
const fieldStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 5, flex: 1, minWidth: 130 };
const labelStyle: CSSProperties = { fontSize: 12, fontWeight: 700, color: '#6B746C' };
const inputStyle: CSSProperties = {
  minHeight: 38,
  padding: '8px 10px',
  border: '1px solid #C9D3C7',
  borderRadius: 6,
  fontSize: 14,
};
const primaryButtonStyle: CSSProperties = {
  minHeight: 38,
  padding: '8px 16px',
  border: '1px solid #1F6E43',
  borderRadius: 6,
  background: '#1F6E43',
  color: '#FFFFFF',
  fontSize: 14,
  fontWeight: 800,
  cursor: 'pointer',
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
const tdStyle: CSSProperties = { padding: '9px 10px', borderBottom: '1px solid #EDF1EC' };
const smallButtonStyle: CSSProperties = {
  minHeight: 30,
  padding: '4px 10px',
  border: '1px solid #B9C8B8',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  textTransform: 'capitalize',
};
const statusTagStyle: CSSProperties = {
  padding: '2px 8px',
  borderRadius: 999,
  background: '#EAF2EC',
  color: '#40493F',
  fontSize: 11,
  fontWeight: 800,
  textTransform: 'capitalize',
};
