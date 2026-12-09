import type { NextPage } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { AdminShell } from '../ui/admin-shell';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { API_ENDPOINTS } from '@lifenest/contracts';
import { resolveAdminApiBaseUrl } from '../../lib/admin-runtime-config';
import {
  clearAdminSession,
  isAdminRole,
  loadAdminSession,
  saveAdminSession,
  toAdminSession,
  type AdminAuthSession,
} from '../../lib/admin-session';
import type { AdminAuthResponse, AdminRole } from '../../types/admin-api';

const ADMIN_LOGIN_ROUTE = '/auth/login';
const ADMIN_ROUTE_ROLES: readonly AdminRole[] = ['admin', 'moderator'];
const ACCESS_TOKEN_REFRESH_SKEW_MS = 60_000;

type AuthorizedRequest<T> = (token: string) => Promise<T>;

export class AdminApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status: number, details?: unknown) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.details = details;
  }
}

export type GuardedAdminPage<P = Record<string, never>, IP = P> = NextPage<P, IP> & {
  publicRoute?: boolean;
  requiredRoles?: readonly AdminRole[];
};

interface BackendRefreshSession {
  id: string;
  userId: string;
  deviceId?: string;
  expiresAt: string;
  createdAt: string;
  revokedAt?: string;
  rotatedTo?: string;
  active: boolean;
}

interface AdminAuthContextValue {
  session?: AdminAuthSession;
  loading: boolean;
  error?: string;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<AdminAuthSession>;
  authorizedRequest: <T>(request: AuthorizedRequest<T>) => Promise<T>;
}

const AdminAuthContext = createContext<AdminAuthContextValue | undefined>(undefined);

function getDeviceId() {
  if (typeof window === 'undefined') {
    return 'admin-server';
  }

  const key = 'lifenest.admin.deviceId';
  const existing = window.localStorage.getItem(key);
  if (existing) {
    return existing;
  }

  const randomId = window.crypto?.randomUUID
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const next = `admin-${randomId}`;
  window.localStorage.setItem(key, next);
  return next;
}

async function adminApiRequest<T>(
  path: string,
  {
    method = 'GET',
    body,
    token,
  }: {
    method?: 'GET' | 'POST';
    body?: unknown;
    token?: string;
    retries?: number;
  } = {},
): Promise<T> {
  const response = await fetch(`${apiBaseUrl()}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'include',
    cache: 'no-store',
  });
  const payload = await parseResponse(response);

  if (!response.ok) {
    throw new AdminApiError(apiErrorMessage(payload, response.status), response.status, payload);
  }

  return payload as T;
}

function loginAdmin(email: string, password: string, deviceId: string) {
  return adminApiRequest<AdminAuthResponse>(API_ENDPOINTS.auth.login, {
    method: 'POST',
    body: { email, password, deviceId },
  });
}

export function requestAdminOtp(email: string) {
  return adminApiRequest<{ email: string; purpose: string; expiresAt: string }>(
    API_ENDPOINTS.auth.otpRequest,
    {
      method: 'POST',
      body: { email, purpose: 'admin_login' },
    },
  );
}

export function verifyAdminOtp(email: string, code: string) {
  return adminApiRequest<{ verified: boolean; email: string; purpose: string }>(
    API_ENDPOINTS.auth.otpVerify,
    {
      method: 'POST',
      body: { email, code, purpose: 'admin_login' },
    },
  );
}

function refreshAdminSession(refreshToken: string, deviceId?: string) {
  return adminApiRequest<AdminAuthResponse>(API_ENDPOINTS.auth.refresh, {
    method: 'POST',
    body: { refreshToken, deviceId },
  });
}

function logoutAdmin(refreshToken: string) {
  return adminApiRequest<{ loggedOut: boolean }>(API_ENDPOINTS.auth.logout, {
    method: 'POST',
    body: { refreshToken },
  });
}

function apiBaseUrl() {
  return resolveAdminApiBaseUrl();
}

async function parseResponse(response: Response) {
  const contentType = response.headers.get('content-type') ?? '';

  if (!contentType.includes('application/json')) {
    return response.text();
  }

  return response.json();
}

function apiErrorMessage(payload: unknown, status: number) {
  const message = findMessage(payload);
  if (message) {
    return message;
  }

  if (status === 401) {
    return 'Your admin session is invalid or expired.';
  }

  if (status === 403) {
    return 'You do not have access to this admin resource.';
  }

  return `Admin API request failed with ${status}`;
}

function findMessage(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(findMessage).filter(Boolean).join(' ');
  }

  if (!isRecord(value)) {
    return undefined;
  }

  return findMessage(value.message) || findMessage(value.error);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AdminAuthSession | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const replaceSession = useCallback((nextSession?: AdminAuthSession, nextError?: string) => {
    setSession(nextSession);
    setError(nextError);

    if (nextSession) {
      saveAdminSession(nextSession);
      return;
    }

    clearAdminSession();
  }, []);

  const refreshFromSession = useCallback(
    async (currentSession: AdminAuthSession) => {
      if (!currentSession.refreshToken) {
        throw new AdminApiError('Admin session is missing.', 401);
      }

      const response = await refreshAdminSession(currentSession.refreshToken, getDeviceId());

      if (!isAdminRole(response.user.role)) {
        await logoutAdmin(response.refreshToken).catch(() => undefined);
        throw new AdminApiError('This account no longer has admin console access.', 403);
      }

      const nextSession = toAdminSession(response);
      replaceSession(nextSession);
      return nextSession;
    },
    [replaceSession],
  );

  const validateOrRefreshSession = useCallback(
    async (currentSession: AdminAuthSession) => {
      assertAdminSession(currentSession);

      const candidate = shouldRefreshAccessToken(currentSession.accessToken)
        ? await refreshFromSession(currentSession)
        : currentSession;

      try {
        return await validateBackendSession(candidate);
      } catch (caught) {
        if (!(caught instanceof AdminApiError) || caught.status !== 401) {
          throw caught;
        }

        const refreshed = await refreshFromSession(candidate);
        return validateBackendSession(refreshed);
      }
    },
    [refreshFromSession],
  );

  useEffect(() => {
    let cancelled = false;

    async function hydrateSession() {
      const storedSession = loadAdminSession();

      if (!storedSession) {
        if (!cancelled) {
          replaceSession(undefined);
          setLoading(false);
        }
        return;
      }

      try {
        const activeSession = await validateOrRefreshSession(storedSession);
        if (!cancelled) {
          replaceSession(activeSession);
        }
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

    void hydrateSession();

    return () => {
      cancelled = true;
    };
  }, [replaceSession, validateOrRefreshSession]);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await loginAdmin(email.trim().toLowerCase(), password, getDeviceId());

      if (!isAdminRole(response.user.role)) {
        await logoutAdmin(response.refreshToken).catch(() => undefined);
        throw new AdminApiError('This account does not have admin console access.', 403);
      }

      const nextSession = await validateBackendSession(toAdminSession(response));
      replaceSession(nextSession);
    },
    [replaceSession],
  );

  const logout = useCallback(async () => {
    const refreshToken = session?.refreshToken;
    replaceSession(undefined);

    if (refreshToken) {
      await logoutAdmin(refreshToken).catch(() => undefined);
    }
  }, [replaceSession, session?.refreshToken]);

  const refresh = useCallback(async () => {
    if (!session) {
      replaceSession(undefined, 'Admin session is missing.');
      throw new AdminApiError('Admin session is missing.', 401);
    }

    try {
      const nextSession = await refreshFromSession(session);
      return await validateBackendSession(nextSession);
    } catch (caught) {
      replaceSession(undefined, authErrorMessage(caught));
      throw caught;
    }
  }, [refreshFromSession, replaceSession, session]);

  const authorizedRequest = useCallback(
    async <T,>(request: AuthorizedRequest<T>) => {
      if (!session?.accessToken) {
        throw new AdminApiError('Admin session is required.', 401);
      }

      const activeSession = shouldRefreshAccessToken(session.accessToken)
        ? await refresh()
        : session;

      try {
        return await request(activeSession.accessToken);
      } catch (caught) {
        if (caught instanceof AdminApiError && caught.status === 401) {
          const refreshed = await refresh();
          return request(refreshed.accessToken);
        }

        throw caught;
      }
    },
    [refresh, session],
  );

  const value = useMemo(
    () => ({
      session,
      loading,
      error,
      login,
      logout,
      refresh,
      authorizedRequest,
    }),
    [authorizedRequest, error, loading, login, logout, refresh, session],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);

  if (!context) {
    throw new Error('useAdminAuth must be used inside AdminAuthProvider.');
  }

  return context;
}

export function AdminRouteGuard({
  Component,
  children,
}: {
  Component?: GuardedAdminPage;
  children: ReactNode;
}) {
  const router = useRouter();
  const { session, loading, error, logout } = useAdminAuth();
  const isAuthRoute = Boolean(Component?.publicRoute || router.pathname.startsWith('/auth'));
  const requiredRoles = Component?.requiredRoles ?? ADMIN_ROUTE_ROLES;
  const hasAccess = session ? hasRequiredRole(session.user.role, requiredRoles) : false;

  useEffect(() => {
    if (!router.isReady || loading) {
      return;
    }

    if (!session && !isAuthRoute) {
      void router.replace(buildLoginRedirect(router.asPath, error));
      return;
    }

    if (session && router.pathname === ADMIN_LOGIN_ROUTE) {
      void router.replace(getSafeAdminNextPath(router.query.next) || '/');
    }
  }, [error, isAuthRoute, loading, router, session]);

  if (isAuthRoute) {
    return <>{children}</>;
  }

  if (loading || !session) {
    return (
      <main className="ln-auth-main" style={{ minHeight: '100vh' }}>
        <div className="ln-panel" style={{ width: 'min(100%, 400px)', marginBottom: 0 }}>
          <div className="ln-panel-title">Checking session</div>
          <p className="ln-panel-meta">Verifying operator credentials with the LifeNest API.</p>
          <div className="ln-skeleton" style={{ marginTop: 14, width: '75%' }} />
        </div>
      </main>
    );
  }

  if (!hasAccess) {
    return (
      <AdminShell email={session.user.email} role={session.user.role} onLogout={() => void logout()}>
        <main className="ln-page">
          <section className="ln-panel" style={{ maxWidth: 520 }}>
            <h1 className="ln-panel-title">Admin role required</h1>
            <p className="ln-panel-meta" style={{ marginTop: 8 }}>
              Your account ({session.user.role}) does not have permission to open this console.
            </p>
            <div className="ln-toolbar" style={{ marginTop: 16, marginBottom: 0 }}>
              <Link href="/" className="ln-btn" data-variant="primary">
                Return to Dashboard
              </Link>
              <button type="button" onClick={() => void logout()} className="ln-btn">
                Sign out
              </button>
            </div>
          </section>
        </main>
      </AdminShell>
    );
  }

  return (
    <AdminShell email={session.user.email} role={session.user.role} onLogout={() => void logout()}>
      {children}
    </AdminShell>
  );
}

export function getSafeAdminNextPath(value: string | string[] | undefined): string | undefined {
  const nextPath = Array.isArray(value) ? value[0] : value;

  if (!nextPath || !nextPath.startsWith('/') || nextPath.startsWith('//')) {
    return undefined;
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(nextPath) || nextPath.includes('\\')) {
    return undefined;
  }

  if (nextPath.startsWith(ADMIN_LOGIN_ROUTE)) {
    return undefined;
  }

  return nextPath;
}

async function validateBackendSession(session: AdminAuthSession): Promise<AdminAuthSession> {
  const sessions = await adminApiRequest<BackendRefreshSession[]>(
    API_ENDPOINTS.auth.userSessions.replace(':userId', encodeURIComponent(session.user.id)),
    {
      token: session.accessToken,
      retries: 0,
    },
  );
  const activeSession = sessions.find((candidate) => candidate.id === session.sessionId);

  if (!isActiveRefreshSession(activeSession)) {
    throw new AdminApiError('Admin session is invalid or expired.', 401, activeSession);
  }

  return {
    ...session,
    expiresAt: activeSession.expiresAt,
  };
}

function assertAdminSession(session: AdminAuthSession) {
  if (!isAdminRole(session.user?.role)) {
    throw new AdminApiError('This account does not have admin console access.', 403);
  }

  if (!isActiveRefreshSession({ expiresAt: session.expiresAt, active: true })) {
    throw new AdminApiError('Admin session is expired.', 401);
  }
}

function isActiveRefreshSession(session?: Pick<BackendRefreshSession, 'active' | 'expiresAt' | 'revokedAt'>) {
  if (!session?.active || session.revokedAt) {
    return false;
  }

  const expiresAt = Date.parse(session.expiresAt);
  return Number.isFinite(expiresAt) && expiresAt > Date.now();
}

function hasRequiredRole(role: string | undefined, requiredRoles: readonly AdminRole[]) {
  return requiredRoles.length === 0 || Boolean(role && requiredRoles.includes(role as AdminRole));
}

function shouldRefreshAccessToken(accessToken: string) {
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

function buildLoginRedirect(nextPath: string, reason?: string) {
  const params = new URLSearchParams();
  const safeNext = getSafeAdminNextPath(nextPath);

  if (safeNext) {
    params.set('next', safeNext);
  }

  if (reason) {
    params.set('reason', 'session');
  }

  const query = params.toString();
  return query ? `${ADMIN_LOGIN_ROUTE}?${query}` : ADMIN_LOGIN_ROUTE;
}

function authErrorMessage(error: unknown) {
  if (error instanceof AdminApiError || error instanceof Error) {
    return error.message;
  }

  return 'Admin session is invalid or expired.';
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
};

const guardPanelStyle = {
  width: 'min(100%, 420px)',
  padding: 18,
  border: '1px solid #DDE3DA',
  borderRadius: 8,
  background: '#FFFFFF',
  fontSize: 14,
  fontWeight: 700,
};

const sessionBarStyle = {
  position: 'sticky' as const,
  top: 0,
  zIndex: 20,
  minHeight: 42,
  padding: '8px 32px',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 12,
  borderBottom: '1px solid #DDE3DA',
  background: '#FFFFFF',
  color: '#344139',
  fontSize: 13,
  fontWeight: 700,
  fontFamily:
    'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
};

const sessionButtonStyle = {
  minHeight: 30,
  padding: '5px 10px',
  border: '1px solid #B9C8B8',
  borderRadius: 6,
  background: '#FFFFFF',
  color: '#223027',
  fontSize: 13,
  fontWeight: 800,
  cursor: 'pointer',
};

const deniedButtonStyle = {
  ...sessionButtonStyle,
  marginTop: 12,
};
