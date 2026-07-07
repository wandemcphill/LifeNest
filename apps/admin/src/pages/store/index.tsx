import Link from 'next/link';
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { useStoreAuth, type StorePage } from '../../store/store-auth';
import { createStorefront, myStorefronts, type StorefrontDto } from '../../store/store-api';

type LoadState = 'loading' | 'ready' | 'error';

const StoreHomePage: StorePage = () => {
  const { session, logout, authorizedRequest } = useStoreAuth();
  const [state, setState] = useState<LoadState>('loading');
  const [message, setMessage] = useState('Loading your storefronts…');
  const [storefronts, setStorefronts] = useState<StorefrontDto[]>([]);

  const [name, setName] = useState('');
  const [type, setType] = useState('pharmacy');
  const [busy, setBusy] = useState(false);
  const [formMsg, setFormMsg] = useState<string>();

  const load = useCallback(async () => {
    setState('loading');
    try {
      const list = await authorizedRequest((token) => myStorefronts(token));
      setStorefronts(list);
      setState('ready');
    } catch (error) {
      setState('error');
      setMessage(error instanceof Error ? error.message : 'Failed to load your storefronts.');
    }
  }, [authorizedRequest]);

  useEffect(() => {
    void load();
  }, [load]);

  const create = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      if (!name.trim()) {
        setFormMsg('A store name is required.');
        return;
      }
      setBusy(true);
      setFormMsg(undefined);
      try {
        await authorizedRequest((token) => createStorefront(token, { name: name.trim(), type }));
        setName('');
        await load();
      } catch (error) {
        setFormMsg(error instanceof Error ? error.message : 'Could not create storefront.');
      } finally {
        setBusy(false);
      }
    },
    [authorizedRequest, load, name, type],
  );

  return (
    <main style={pageStyle}>
      <header style={headerStyle}>
        <div>
          <p style={eyebrowStyle}>Storefront owner</p>
          <h1 style={titleStyle}>Your storefronts</h1>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span style={mutedStyle}>{session?.user.email}</span>
          <button type="button" onClick={() => void logout()} style={logoutButtonStyle}>
            Sign out
          </button>
        </div>
      </header>

      <section style={cardStyle}>
        <h2 style={cardTitleStyle}>Create a storefront</h2>
        <form onSubmit={create} style={formStyle}>
          <label style={fieldStyle}>
            <span style={labelStyle}>Name</span>
            <input style={inputStyle} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label style={fieldStyle}>
            <span style={labelStyle}>Type</span>
            <select style={inputStyle} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="pharmacy">Pharmacy</option>
              <option value="wellness">Wellness store</option>
              <option value="herbal">Herbal store</option>
              <option value="general">General</option>
            </select>
          </label>
          <button type="submit" disabled={busy} style={primaryButtonStyle}>
            {busy ? 'Creating…' : 'Create'}
          </button>
        </form>
        {formMsg && <p style={{ ...mutedStyle, marginTop: 8 }}>{formMsg}</p>}
      </section>

      <section style={cardStyle}>
        <h2 style={cardTitleStyle}>Your storefronts</h2>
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
          (storefronts.length === 0 ? (
            <p style={mutedStyle}>No storefronts yet. Create one above.</p>
          ) : (
            <ul style={listStyle}>
              {storefronts.map((storefront) => (
                <li key={storefront.id} style={listItemStyle}>
                  <Link href={`/store/${storefront.id}`} style={linkStyle}>
                    {storefront.name}
                  </Link>
                  <span style={mutedStyle}>
                    {storefront.type} · {storefront.followerCount} followers
                  </span>
                </li>
              ))}
            </ul>
          ))}
      </section>
    </main>
  );
};

export default StoreHomePage;

const FONT =
  'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const pageStyle: CSSProperties = {
  minHeight: '100vh',
  padding: 32,
  background: '#F6F7F4',
  color: '#1F2923',
  fontFamily: FONT,
  maxWidth: 900,
  margin: '0 auto',
};
const headerStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  marginBottom: 24,
  flexWrap: 'wrap',
  gap: 12,
};
const eyebrowStyle: CSSProperties = {
  margin: 0,
  fontSize: 12,
  fontWeight: 800,
  letterSpacing: 0.6,
  textTransform: 'uppercase',
  color: '#1F6E43',
};
const titleStyle: CSSProperties = { margin: '4px 0 0', fontSize: 26, fontWeight: 800 };
const cardStyle: CSSProperties = {
  padding: 18,
  border: '1px solid #DDE3DA',
  borderRadius: 10,
  background: '#FFFFFF',
  marginBottom: 18,
};
const cardTitleStyle: CSSProperties = { margin: '0 0 12px', fontSize: 17, fontWeight: 800 };
const formStyle: CSSProperties = { display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' };
const fieldStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 5, minWidth: 160 };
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
const logoutButtonStyle: CSSProperties = {
  minHeight: 32,
  border: '1px solid #B9C8B8',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 13,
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
const listStyle: CSSProperties = { listStyle: 'none', margin: 0, padding: 0 };
const listItemStyle: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  padding: '10px 0',
  borderBottom: '1px solid #EDF1EC',
};
const linkStyle: CSSProperties = { color: '#1F6E43', fontWeight: 800, textDecoration: 'none' };
