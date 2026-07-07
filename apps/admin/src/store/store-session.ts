import type { AuthUserDto } from '@lifenest/contracts';
import type { StoreAuthResponse } from './store-api';

// The storefront-owner persona: any signed-in user managing their own
// storefront(s) (a creator/vendor shop — NOT institution-scoped, unlike the
// Console). Same login endpoint as console/mobile, kept in its own localStorage
// key so the three personas never cross-contaminate.

const STORE_SESSION_KEY = 'lifenest.store.session.v1';

export interface StoreAuthSession {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly sessionId: string;
  readonly expiresAt: string;
  readonly user: AuthUserDto;
}

export function toStoreSession(response: StoreAuthResponse): StoreAuthSession {
  return {
    accessToken: response.accessToken,
    refreshToken: response.refreshToken,
    sessionId: response.session.id,
    expiresAt: response.session.expiresAt,
    user: response.user,
  };
}

export function loadStoreSession(): StoreAuthSession | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  try {
    const raw = window.localStorage.getItem(STORE_SESSION_KEY);
    if (!raw) {
      return undefined;
    }
    const session = JSON.parse(raw) as StoreAuthSession;
    if (!session.accessToken || !session.refreshToken || !session.user?.id) {
      clearStoreSession();
      return undefined;
    }
    return session;
  } catch {
    clearStoreSession();
    return undefined;
  }
}

export function saveStoreSession(session: StoreAuthSession) {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(STORE_SESSION_KEY, JSON.stringify(session));
}

export function clearStoreSession() {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.removeItem(STORE_SESSION_KEY);
}

export function getStoreDeviceId() {
  if (typeof window === 'undefined') {
    return 'store-server';
  }
  const key = 'lifenest.store.deviceId';
  const existing = window.localStorage.getItem(key);
  if (existing) {
    return existing;
  }
  const randomId = window.crypto?.randomUUID
    ? window.crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const next = `store-${randomId}`;
  window.localStorage.setItem(key, next);
  return next;
}
