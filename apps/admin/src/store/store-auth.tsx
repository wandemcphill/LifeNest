import type { NextPage } from 'next';
import { useRouter } from 'next/router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { StoreApiError, storeLogin, storeLogout, storeRefresh } from './store-api';
import {
  clearStoreSession,
  getStoreDeviceId,
  loadStoreSession,
  saveStoreSession,
  toStoreSession,
  type StoreAuthSession,
} from './store-session';

const STORE_LOGIN_ROUTE = '/store/login';
const ACCESS_TOKEN_REFRESH_SKEW_MS = 60_000;

type AuthorizedRequest<T> = (token: string) => Promise<T>;

export type StorePage<P = Record<string, never>, IP = P> = NextPage<P, IP> & {
  // Public routes (login) render without a session.
  publicRoute?: boolean;
};

interface StoreAuthContextValue {
  readonly session?: StoreAuthSession;
  readonly loading: boolean;
  readonly error?: string;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  authorizedRequest: <T>(request: AuthorizedRequest<T>) => Promise<T>;
}

const StoreAuthContext = createContext<StoreAuthContextValue | undefined>(undefined);

export function StoreAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<StoreAuthSession | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const replaceSession = useCallback((next?: StoreAuthSession, nextError?: string) => {
    setSession(next);
    setError(nextError);
    if (next) {
      saveStoreSession(next);
    } else {
      clearStoreSession();
    }
  }, []);

  const refreshFromSession = useCallback(
    async (current: StoreAuthSession) => {
      const response = await storeRefresh(current.refreshToken, getStoreDeviceId());
      const next = toStoreSession(response);
      replaceSession(next);
      return next;
    },
    [replaceSession],
  );

  const authorizedRequest = useCallback(
    async <T,>(request: AuthorizedRequest<T>) => {
      if (!session?.accessToken) {
        throw new StoreApiError('A store session is required.', 401);
      }
      const active = shouldRefresh(session.accessToken)
        ? await refreshFromSession(session)
        : session;
      try {
        return await request(active.accessToken);
      } catch (caught) {
        if (caught instanceof StoreApiError && caught.status === 401) {
          const refreshed = await refreshFromSession(active);
          return request(refreshed.accessToken);
        }
        throw caught;
      }
    },
    [refreshFromSession, session],
  );

  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const stored = loadStoreSession();
      if (!stored) {
        if (!cancelled) {
          setLoading(false);
        }
        return;
      }
      try {
        const active = shouldRefresh(stored.accessToken)
          ? await refreshFromSession(stored)
          : stored;
        if (cancelled) {
          return;
        }
        replaceSession(active);
      } catch (caught) {
        if (!cancelled) {
          replaceSession(undefined, authErrorMessage(caught));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await storeLogin(email.trim().toLowerCase(), password, getStoreDeviceId());
      replaceSession(toStoreSession(response));
    },
    [replaceSession],
  );

  const logout = useCallback(async () => {
    const refreshToken = session?.refreshToken;
    replaceSession(undefined);
    if (refreshToken) {
      await storeLogout(refreshToken).catch(() => undefined);
    }
  }, [replaceSession, session?.refreshToken]);

  const value = useMemo<StoreAuthContextValue>(
    () => ({ session, loading, error, login, logout, authorizedRequest }),
    [authorizedRequest, error, loading, login, logout, session],
  );

  return <StoreAuthContext.Provider value={value}>{children}</StoreAuthContext.Provider>;
}

export function useStoreAuth() {
  const context = useContext(StoreAuthContext);
  if (!context) {
    throw new Error('useStoreAuth must be used inside StoreAuthProvider.');
  }
  return context;
}

export function StoreRouteGuard({
  Component,
  children,
}: {
  Component?: StorePage;
  children: ReactNode;
}) {
  const router = useRouter();
  const { session, loading } = useStoreAuth();
  const isPublic = Boolean(Component?.publicRoute) || router.pathname === STORE_LOGIN_ROUTE;

  useEffect(() => {
    if (!router.isReady || loading) {
      return;
    }
    if (!session && !isPublic) {
      void router.replace(buildLoginRedirect(router.asPath));
      return;
    }
    if (session && router.pathname === STORE_LOGIN_ROUTE) {
      void router.replace(getSafeNextPath(router.query.next) || '/store');
    }
  }, [isPublic, loading, router, session]);

  if (isPublic) {
    return <>{children}</>;
  }

  if (loading || !session) {
    return (
      <main style={guardShellStyle}>
        <div style={guardPanelStyle}>Checking store session…</div>
      </main>
    );
  }

  return <>{children}</>;
}

export function getSafeNextPath(value: string | string[] | undefined): string | undefined {
  const nextPath = Array.isArray(value) ? value[0] : value;
  if (!nextPath || !nextPath.startsWith('/store') || nextPath.startsWith('//')) {
    return undefined;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(nextPath) || nextPath.includes('\\')) {
    return undefined;
  }
  if (nextPath.startsWith(STORE_LOGIN_ROUTE)) {
    return undefined;
  }
  return nextPath;
}

function buildLoginRedirect(nextPath: string) {
  const safeNext = getSafeNextPath(nextPath);
  const params = new URLSearchParams();
  if (safeNext) {
    params.set('next', safeNext);
  }
  const query = params.toString();
  return query ? `${STORE_LOGIN_ROUTE}?${query}` : STORE_LOGIN_ROUTE;
}

function shouldRefresh(accessToken: string) {
  const expiresAt = accessTokenExpiresAt(accessToken);
  return !expiresAt || expiresAt - Date.now() <= ACCESS_TOKEN_REFRESH_SKEW_MS;
}

function accessTokenExpiresAt(accessToken: string): number | undefined {
  try {
    const payload = accessToken.split('.')[1];
    if (!payload || typeof window === 'undefined') {
      return undefined;
    }
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const decoded = JSON.parse(window.atob(padded)) as { exp?: unknown };
    return typeof decoded.exp === 'number' ? decoded.exp * 1000 : undefined;
  } catch {
    return undefined;
  }
}

function authErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Store session is invalid or expired.';
}

const guardShellStyle = {
  minHeight: '100vh',
  display: 'grid',
  placeItems: 'center',
  padding: 24,
  background: '#F6F7F4',
  color: '#1F2923',
  fontFamily:
    'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
} as const;

const guardPanelStyle = {
  width: 'min(100%, 420px)',
  padding: 18,
  border: '1px solid #DDE3DA',
  borderRadius: 8,
  background: '#FFFFFF',
  fontSize: 14,
  fontWeight: 700,
} as const;
