import { useRouter } from 'next/router';
import { type FormEvent, useEffect, useMemo, useState } from 'react';
import {
  AdminApiError,
  getSafeAdminNextPath,
  type GuardedAdminPage,
  useAdminAuth,
} from '../../modules/auth/admin-auth';

const Login: GuardedAdminPage = () => {
  const router = useRouter();
  const { login, session, loading, error: sessionError } = useAdminAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>();
  const nextPath = useMemo(() => getSafeAdminNextPath(router.query.next), [router.query.next]);
  const sessionMessage = router.query.reason === 'session' ? 'Your session expired. Sign in again.' : undefined;
  const visibleError = error || sessionError || sessionMessage;

  useEffect(() => {
    if (router.isReady && session) {
      void router.replace(nextPath || '/');
    }
  }, [nextPath, router, session]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail || !password) {
      setError('Email and password are required.');
      return;
    }

    setSubmitting(true);
    setError(undefined);

    try {
      await login(normalizedEmail, password);
      await router.replace(nextPath || '/');
    } catch (caught) {
      setPassword('');
      setError(loginErrorMessage(caught));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main style={pageStyle}>
      <form onSubmit={onSubmit} style={panelStyle}>
        <p style={eyebrowStyle}>LifeNest Admin</p>
        <h1 style={titleStyle}>Sign In</h1>

        <label style={labelStyle}>
          Email
          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            inputMode="email"
            required
            style={inputStyle}
          />
        </label>

        <label style={labelStyle}>
          Password
          <input
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            type="password"
            required
            style={inputStyle}
          />
        </label>

        {visibleError ? (
          <div role="alert" style={errorStyle}>
            {visibleError}
          </div>
        ) : null}

        <button type="submit" disabled={submitting || loading} style={buttonStyle}>
          {submitting ? 'Signing in...' : 'Sign in'}
        </button>
      </form>
    </main>
  );
};

Login.publicRoute = true;

export default Login;

const pageStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: '100vh',
  padding: 24,
  background: '#F7F5F2',
  color: '#1F2923',
  fontFamily:
    'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

const panelStyle = {
  width: 'min(100%, 420px)',
  padding: 32,
  border: '1px solid #DDE3DA',
  borderRadius: 8,
  background: 'white',
  boxShadow: '0 1px 2px rgba(22, 33, 27, 0.05)',
};

const eyebrowStyle = {
  margin: '0 0 8px',
  color: '#647067',
  fontSize: 13,
  fontWeight: 800,
  textTransform: 'uppercase' as const,
};

const titleStyle = {
  margin: '0 0 24px',
  color: '#17211B',
  fontSize: 30,
  lineHeight: 1.15,
};

const labelStyle = {
  display: 'grid',
  gap: 8,
  marginTop: 16,
  color: '#344139',
  fontSize: 13,
  fontWeight: 800,
};

const inputStyle = {
  width: '100%',
  minHeight: 42,
  boxSizing: 'border-box' as const,
  padding: '10px 12px',
  border: '1px solid #C9D3C7',
  borderRadius: 6,
  color: '#1F2923',
  fontSize: 15,
};

const buttonStyle = {
  width: '100%',
  minHeight: 42,
  marginTop: 22,
  border: '1px solid #223027',
  borderRadius: 6,
  background: '#223027',
  color: '#FFFFFF',
  fontSize: 14,
  fontWeight: 800,
  cursor: 'pointer',
};

const errorStyle = {
  marginTop: 16,
  padding: 12,
  border: '1px solid #EDB8B8',
  borderRadius: 6,
  background: '#FCE8E8',
  color: '#991B1B',
  fontSize: 13,
  fontWeight: 700,
  lineHeight: 1.4,
};

function loginErrorMessage(error: unknown) {
  if (error instanceof AdminApiError && error.status === 401) {
    return 'Invalid email or password.';
  }

  if (error instanceof AdminApiError || error instanceof Error) {
    return error.message;
  }

  return 'Unable to sign in.';
}
