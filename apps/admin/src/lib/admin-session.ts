import type { AdminAuthResponse, AdminRole, AdminUser } from '../types/admin-api';

const SESSION_KEY = 'lifenest.admin.session.v1';

export interface AdminAuthSession {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  expiresAt: string;
  user: AdminUser;
}

export function isAdminRole(role?: string): role is AdminRole {
  return role === 'admin' || role === 'moderator';
}

export function toAdminSession(response: AdminAuthResponse): AdminAuthSession {
  return {
    accessToken: response.accessToken,
    refreshToken: response.refreshToken,
    sessionId: response.session.id,
    expiresAt: response.session.expiresAt,
    user: response.user,
  };
}

export function loadAdminSession(): AdminAuthSession | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }

  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) {
      return undefined;
    }

    const session = JSON.parse(raw) as AdminAuthSession;
    if (!session.accessToken || !session.refreshToken || !isAdminRole(session.user?.role)) {
      clearAdminSession();
      return undefined;
    }

    return session;
  } catch {
    clearAdminSession();
    return undefined;
  }
}

export function saveAdminSession(session: AdminAuthSession) {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function clearAdminSession() {
  if (typeof window === 'undefined') {
    return;
  }

  window.localStorage.removeItem(SESSION_KEY);
}
