export type SessionRevocationReason =
  | 'missing_refresh_session'
  | 'wrong_user'
  | 'refresh_session_revoked'
  | 'refresh_session_rotated'
  | 'refresh_session_expired'
  | 'missing_device_session'
  | 'device_session_revoked';

export interface RefreshSessionRevocationView {
  userId: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  rotatedTo?: string | null;
}

export interface DeviceSessionRevocationView {
  revokedAt?: Date | null;
}

export function refreshSessionRevocationReason(
  session: RefreshSessionRevocationView | null | undefined,
  expectedUserId?: string,
  now = new Date(),
): SessionRevocationReason | null {
  if (!session) {
    return 'missing_refresh_session';
  }
  if (expectedUserId && session.userId !== expectedUserId) {
    return 'wrong_user';
  }
  if (session.revokedAt) {
    return 'refresh_session_revoked';
  }
  if (session.rotatedTo) {
    return 'refresh_session_rotated';
  }
  if (session.expiresAt.getTime() < now.getTime()) {
    return 'refresh_session_expired';
  }
  return null;
}

export function isRefreshSessionActive(
  session: RefreshSessionRevocationView | null | undefined,
  now = new Date(),
): session is RefreshSessionRevocationView {
  return refreshSessionRevocationReason(session, undefined, now) === null;
}

export function isRefreshSessionActiveForUser(
  session: RefreshSessionRevocationView | null | undefined,
  expectedUserId: string,
  now = new Date(),
): session is RefreshSessionRevocationView {
  return refreshSessionRevocationReason(session, expectedUserId, now) === null;
}

export function deviceSessionRevocationReason(
  session: DeviceSessionRevocationView | null | undefined,
): SessionRevocationReason | null {
  if (!session) {
    return 'missing_device_session';
  }
  if (session.revokedAt) {
    return 'device_session_revoked';
  }
  return null;
}

export function isDeviceSessionActive(
  session: DeviceSessionRevocationView | null | undefined,
): session is DeviceSessionRevocationView {
  return deviceSessionRevocationReason(session) === null;
}
