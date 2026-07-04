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
import type { OrgCapability, OrganizationSummary } from '@lifenest/contracts';
import {
  ConsoleApiError,
  consoleLogin,
  consoleLogout,
  consoleRefresh,
  getOrganization,
  getOrganizationCapabilities,
} from './console-api';
import {
  clearConsoleSession,
  getConsoleDeviceId,
  loadConsoleSession,
  saveConsoleSession,
  toConsoleSession,
  type ConsoleAuthSession,
} from './console-session';

const CONSOLE_LOGIN_ROUTE = '/console/login';
const CONSOLE_ONBOARDING_ROUTE = '/console/onboarding';
const ACCESS_TOKEN_REFRESH_SKEW_MS = 60_000;

type AuthorizedRequest<T> = (token: string) => Promise<T>;

export type ConsolePage<P = Record<string, never>, IP = P> = NextPage<P, IP> & {
  // Public routes (login) render without a session.
  publicRoute?: boolean;
  // Onboarding routes render for a signed-in user who has no organization yet.
  allowWithoutOrg?: boolean;
};

interface ConsoleAuthContextValue {
  readonly session?: ConsoleAuthSession;
  readonly organization?: OrganizationSummary;
  readonly capabilities: readonly OrgCapability[];
  readonly loading: boolean;
  readonly error?: string;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  authorizedRequest: <T>(request: AuthorizedRequest<T>) => Promise<T>;
  // Bind an organization to the session (after onboarding or selection) and
  // hydrate its capability grants.
  selectOrganization: (organizationId: string) => Promise<void>;
  hasCapability: (capability: OrgCapability) => boolean;
}

const ConsoleAuthContext = createContext<ConsoleAuthContextValue | undefined>(undefined);

export function ConsoleAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<ConsoleAuthSession | undefined>();
  const [organization, setOrganization] = useState<OrganizationSummary | undefined>();
  const [capabilities, setCapabilities] = useState<readonly OrgCapability[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();

  const replaceSession = useCallback((next?: ConsoleAuthSession, nextError?: string) => {
    setSession(next);
    setError(nextError);
    if (next) {
      saveConsoleSession(next);
    } else {
      clearConsoleSession();
      setOrganization(undefined);
      setCapabilities([]);
    }
  }, []);

  const refreshFromSession = useCallback(
    async (current: ConsoleAuthSession) => {
      const response = await consoleRefresh(current.refreshToken, getConsoleDeviceId());
      const next = toConsoleSession(response, current.organizationId);
      replaceSession(next);
      return next;
    },
    [replaceSession],
  );

  const authorizedRequest = useCallback(
    async <T,>(request: AuthorizedRequest<T>) => {
      if (!session?.accessToken) {
        throw new ConsoleApiError('Console session is required.', 401);
      }

      const active = shouldRefresh(session.accessToken)
        ? await refreshFromSession(session)
        : session;

      try {
        return await request(active.accessToken);
      } catch (caught) {
        if (caught instanceof ConsoleApiError && caught.status === 401) {
          const refreshed = await refreshFromSession(active);
          return request(refreshed.accessToken);
        }
        throw caught;
      }
    },
    [refreshFromSession, session],
  );

  const hydrateOrganization = useCallback(
    async (current: ConsoleAuthSession) => {
      if (!current.organizationId) {
        setOrganization(undefined);
        setCapabilities([]);
        return;
      }
      const token = current.accessToken;
      const [org, caps] = await Promise.all([
        getOrganization(token, current.organizationId),
        getOrganizationCapabilities(token, current.organizationId),
      ]);
      setOrganization(org);
      setCapabilities(caps.capabilities);
    },
    [],
  );

  // Initial hydration from storage.
  useEffect(() => {
    let cancelled = false;

    async function hydrate() {
      const stored = loadConsoleSession();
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
        await hydrateOrganization(active);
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
      const response = await consoleLogin(
        email.trim().toLowerCase(),
        password,
        getConsoleDeviceId(),
      );
      const next = toConsoleSession(response);
      replaceSession(next);
      await hydrateOrganization(next);
    },
    [hydrateOrganization, replaceSession],
  );

  const logout = useCallback(async () => {
    const refreshToken = session?.refreshToken;
    replaceSession(undefined);
    if (refreshToken) {
      await consoleLogout(refreshToken).catch(() => undefined);
    }
  }, [replaceSession, session?.refreshToken]);

  const selectOrganization = useCallback(
    async (organizationId: string) => {
      if (!session) {
        throw new ConsoleApiError('Console session is required.', 401);
      }
      const next: ConsoleAuthSession = { ...session, organizationId };
      replaceSession(next);
      await hydrateOrganization(next);
    },
    [hydrateOrganization, replaceSession, session],
  );

  const hasCapability = useCallback(
    (capability: OrgCapability) => capabilities.includes(capability),
    [capabilities],
  );

  const value = useMemo<ConsoleAuthContextValue>(
    () => ({
      session,
      organization,
      capabilities,
      loading,
      error,
      login,
      logout,
      authorizedRequest,
      selectOrganization,
      hasCapability,
    }),
    [
      authorizedRequest,
      capabilities,
      error,
      hasCapability,
      loading,
      login,
      logout,
      organization,
      selectOrganization,
      session,
    ],
  );

  return <ConsoleAuthContext.Provider value={value}>{children}</ConsoleAuthContext.Provider>;
}

export function useConsoleAuth() {
  const context = useContext(ConsoleAuthContext);
  if (!context) {
    throw new Error('useConsoleAuth must be used inside ConsoleAuthProvider.');
  }
  return context;
}

export function ConsoleRouteGuard({
  Component,
  children,
}: {
  Component?: ConsolePage;
  children: ReactNode;
}) {
  const router = useRouter();
  const { session, organization, loading } = useConsoleAuth();
  const isPublic = Boolean(Component?.publicRoute) || router.pathname === CONSOLE_LOGIN_ROUTE;
  const allowWithoutOrg = Boolean(Component?.allowWithoutOrg);

  useEffect(() => {
    if (!router.isReady || loading) {
      return;
    }

    if (!session && !isPublic) {
      void router.replace(buildLoginRedirect(router.asPath));
      return;
    }

    if (session && router.pathname === CONSOLE_LOGIN_ROUTE) {
      void router.replace(getSafeNextPath(router.query.next) || '/console');
      return;
    }

    // Signed in but no organization yet → force the onboarding wizard.
    if (session && !session.organizationId && !allowWithoutOrg && !isPublic) {
      void router.replace(CONSOLE_ONBOARDING_ROUTE);
    }
  }, [allowWithoutOrg, isPublic, loading, organization, router, session]);

  if (isPublic) {
    return <>{children}</>;
  }

  if (loading || !session) {
    return (
      <main style={guardShellStyle}>
        <div style={guardPanelStyle}>Checking console session…</div>
      </main>
    );
  }

  if (!session.organizationId && !allowWithoutOrg) {
    return (
      <main style={guardShellStyle}>
        <div style={guardPanelStyle}>Redirecting to onboarding…</div>
      </main>
    );
  }

  return <>{children}</>;
}

export function getSafeNextPath(value: string | string[] | undefined): string | undefined {
  const nextPath = Array.isArray(value) ? value[0] : value;
  if (!nextPath || !nextPath.startsWith('/console') || nextPath.startsWith('//')) {
    return undefined;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(nextPath) || nextPath.includes('\\')) {
    return undefined;
  }
  if (nextPath.startsWith(CONSOLE_LOGIN_ROUTE)) {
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
  return query ? `${CONSOLE_LOGIN_ROUTE}?${query}` : CONSOLE_LOGIN_ROUTE;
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
  return 'Console session is invalid or expired.';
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
