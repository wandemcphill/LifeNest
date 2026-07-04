import { useState, type CSSProperties, type FormEvent } from 'react';
import { useConsoleAuth, type ConsolePage } from '../../console/console-auth';

const ConsoleLoginPage: ConsolePage = () => {
  const { login } = useConsoleAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await login(email, password);
      // Navigation is handled by ConsoleRouteGuard once the session lands.
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main style={shellStyle}>
      <form style={cardStyle} onSubmit={submit}>
        <div style={brandStyle}>
          <span style={markStyle}>LN</span>
          <div>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 800 }}>LifeNest</p>
            <p style={{ margin: 0, fontSize: 12, color: '#6B746C' }}>Institution Console</p>
          </div>
        </div>
        <h1 style={titleStyle}>Sign in to your organization</h1>
        <label style={fieldStyle}>
          <span style={labelStyle}>Work email</span>
          <input
            style={inputStyle}
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label style={fieldStyle}>
          <span style={labelStyle}>Password</span>
          <input
            style={inputStyle}
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>
        {error && (
          <p style={errorStyle} role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy} style={submitStyle}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
};

ConsoleLoginPage.publicRoute = true;
export default ConsoleLoginPage;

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
  width: 'min(100%, 400px)',
  display: 'flex',
  flexDirection: 'column',
  gap: 14,
  padding: 24,
  border: '1px solid #DDE3DA',
  borderRadius: 12,
  background: '#FFFFFF',
};
const brandStyle: CSSProperties = { display: 'flex', gap: 10, alignItems: 'center' };
const markStyle: CSSProperties = {
  display: 'grid',
  placeItems: 'center',
  width: 36,
  height: 36,
  borderRadius: 8,
  background: '#1F6E43',
  color: '#FFFFFF',
  fontWeight: 900,
};
const titleStyle: CSSProperties = { margin: 0, fontSize: 20, fontWeight: 800 };
const fieldStyle: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 5 };
const labelStyle: CSSProperties = { fontSize: 12, fontWeight: 700, color: '#6B746C' };
const inputStyle: CSSProperties = {
  minHeight: 40,
  padding: '9px 11px',
  border: '1px solid #C7D0C5',
  borderRadius: 7,
  fontSize: 14,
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
