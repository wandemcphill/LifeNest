import type { AuthUserDto } from '@lifenest/contracts';
import type { ConsoleAuthResponse } from './console-api';

// The institution console is an ORG-SCOPED persona: staff log in with the same
// user credentials as the mobile app, but authorization is by organization
// membership + capability grants — NOT the platform admin/moderator role. This
// session is kept separate from the platform-admin session so the two personas
// never cross-contaminate localStorage.

const CONSOLE_SESSION_KEY = 'lifenest.console.session.v1';

export interface ConsoleAuthSession {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly sessionId: string;
  readonly expiresAt: string;
  readonly user: AuthUserDto;
  // The org the staff member is operating. Resolved after login; may be absent
  // for a brand-new user who has not yet created or joined an organization
  // (they land on the onboarding wizard).
  readonly organizationId?: string;
}

export function toConsoleSession(
  response: ConsoleAuthResponse,
  organizationId?: string,
): ConsoleAuthSession {
  return {
    accessToken: response.accessToken,
    refreshToken: response.refreshToken,
    sessionId: response.session.id,
    expiresAt: response.session.expiresAt,
    user: response.user,
    organizationId,
  };
}

export function loadConsoleSession(): ConsoleAuthSession | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }

  try {
    const raw = window.localStorage.getItem(CONSOLE_SESSION_KEY);
    if (!raw) {
      return undefined;
    }

    const session = JSON.parse(raw) as ConsoleAuthSession;
    if (!session.accessToken || !session.refreshToken || !session.user?.id) {
      clearConsoleSession();
      return undefined;
    }

    return session;
  } catch {
    clearConsoleSession();
    return undefined;
  }
}

export function saveConsoleSession(session: ConsoleAuthSession) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(CONSOLE_SESSION_KEY, JSON.stringify(session));
}

export function clearConsoleSession() {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.removeItem(CONSOLE_SESSION_KEY);
}

export function getConsoleDeviceId() {
  if (typeof window === 'undefined') {
    return 'console-server';
  }

  const key = 'lifenest.console.deviceId';
  const existing = window.localStorage.getItem(key);
  if (existing) {
    return existing;
  }

  const randomId = window.crypto?.randomUUID
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const next = `console-${randomId}`;
  window.localStorage.setItem(key, next);
  return next;
}
