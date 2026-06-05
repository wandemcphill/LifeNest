export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;

export type OtpAttemptBlockReason = 'missing' | 'consumed' | 'expired' | 'locked' | 'max_attempts';

export interface OtpAttemptState {
  expiresAt: Date;
  attempts: number;
  consumedAt?: Date;
  lockedAt?: Date;
  maxAttempts?: number;
}

export function otpExpiresAt(now = Date.now(), ttlMs = OTP_TTL_MS): Date {
  return new Date(now + ttlMs);
}

export function isOtpExpired(challenge: Pick<OtpAttemptState, 'expiresAt'>, now = Date.now()): boolean {
  return challenge.expiresAt.getTime() <= now;
}

export function otpAttemptsRemaining(challenge: Pick<OtpAttemptState, 'attempts' | 'maxAttempts'>): number {
  return Math.max((challenge.maxAttempts ?? OTP_MAX_ATTEMPTS) - challenge.attempts, 0);
}

export function getOtpAttemptBlockReason(
  challenge: OtpAttemptState | undefined,
  now = Date.now(),
): OtpAttemptBlockReason | undefined {
  if (!challenge) {
    return 'missing';
  }

  if (challenge.consumedAt) {
    return 'consumed';
  }

  if (challenge.lockedAt) {
    return 'locked';
  }

  if (isOtpExpired(challenge, now)) {
    return 'expired';
  }

  if (otpAttemptsRemaining(challenge) <= 0) {
    return 'max_attempts';
  }

  return undefined;
}
