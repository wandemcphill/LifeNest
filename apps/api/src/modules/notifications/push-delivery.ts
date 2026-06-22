import type { PushNotificationPayload } from '../redis/queue-contracts';

/**
 * Real push-notification delivery core.
 *
 * This module contains the deterministic, dependency-injected logic that turns a
 * `push-notifications` queue job into an ACTUAL FCM multicast delivery. It is kept
 * free of NestJS decorators and `firebase-admin` imports so it can be unit-tested
 * in isolation and so the BullMQ worker (which runs outside the Nest DI container)
 * can construct its dependencies manually.
 *
 * There is intentionally NO fabricated "delivered" path here: the returned status
 * reflects what FCM actually reported.
 */

export interface FcmDeliveryResult {
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
  providerMessageIds?: string[];
}

export interface PushNotificationContent {
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushDeliveryDeps {
  /** Resolve the stored notification content (title/body) by id. */
  loadContent(notificationId: string): Promise<PushNotificationContent | null>;
  /** Look up the device tokens registered for a user. */
  resolveTokens(userId: string): Promise<string[]>;
  /** Dispatch to FCM. Implemented by FcmService in production. */
  sendToTokens(tokens: string[], content: PushNotificationContent): Promise<FcmDeliveryResult>;
  /** Persist a durable delivery audit row. */
  recordDelivery(record: PushDeliveryRecord): Promise<void>;
  /** True when Firebase credentials are present. */
  isProviderConfigured(): boolean;
}

export type PushDeliveryStatus =
  | 'delivered'
  | 'partially_delivered'
  | 'no_device_tokens'
  | 'provider_failed'
  | 'provider_not_configured';

export interface PushDeliveryRecord {
  notificationId: string;
  userId: string;
  type: string;
  channel: 'push';
  provider: 'fcm';
  status: PushDeliveryStatus;
  attemptedTokenCount: number;
  successCount: number;
  failureCount: number;
  invalidTokensRemoved: number;
  providerMessageIds: string[];
  deliveredAt: string | null;
  error: string | null;
}

export interface PushDeliveryOutcome extends PushDeliveryRecord {
  /**
   * When true the BullMQ processor MUST throw so the job is retried with backoff.
   * Terminal non-retryable states (no tokens, provider unconfigured, fully
   * delivered) resolve cleanly.
   */
  retryable: boolean;
}

/**
 * Derive the FCM-visible title/body honouring the notification's
 * sensitive-preview policy. Health/financial content must never leak into a
 * lock-screen preview when the policy forbids it.
 */
export function buildPushContent(
  payload: PushNotificationPayload,
  stored: PushNotificationContent | null,
): PushNotificationContent {
  const data: Record<string, string> = {
    notificationId: payload.notificationId,
    type: payload.type,
    targetRoute: payload.targetRoute,
    ...(stored?.data ?? {}),
  };

  if (payload.sensitivePreviewPolicy === 'none') {
    return {
      title: 'LifeNest',
      body: 'You have a new notification.',
      data,
    };
  }

  if (payload.sensitivePreviewPolicy === 'generic') {
    return {
      title: stored?.title?.trim() || 'LifeNest',
      body: 'Open LifeNest to view the details.',
      data,
    };
  }

  // 'safe_summary' — full stored content is permitted.
  return {
    title: stored?.title?.trim() || 'LifeNest',
    body: stored?.body?.trim() || 'You have a new notification.',
    data,
  };
}

export async function deliverPushNotification(
  deps: PushDeliveryDeps,
  payload: PushNotificationPayload,
): Promise<PushDeliveryOutcome> {
  const base = {
    notificationId: payload.notificationId,
    userId: payload.userId,
    type: payload.type,
    channel: 'push' as const,
    provider: 'fcm' as const,
    attemptedTokenCount: 0,
    successCount: 0,
    failureCount: 0,
    invalidTokensRemoved: 0,
    providerMessageIds: [] as string[],
    deliveredAt: null as string | null,
    error: null as string | null,
  };

  if (!deps.isProviderConfigured()) {
    const record: PushDeliveryRecord = {
      ...base,
      status: 'provider_not_configured',
      error: 'FIREBASE credentials not configured',
    };
    await safeRecord(deps, record);
    // Not retryable: retrying without credentials would loop forever.
    return { ...record, retryable: false };
  }

  const tokens = await deps.resolveTokens(payload.userId);
  if (tokens.length === 0) {
    const record: PushDeliveryRecord = { ...base, status: 'no_device_tokens' };
    await safeRecord(deps, record);
    // Not retryable: the user simply has no registered devices.
    return { ...record, retryable: false };
  }

  const stored = await deps.loadContent(payload.notificationId);
  const content = buildPushContent(payload, stored);

  let result: FcmDeliveryResult;
  try {
    result = await deps.sendToTokens(tokens, content);
  } catch (error) {
    const record: PushDeliveryRecord = {
      ...base,
      attemptedTokenCount: tokens.length,
      failureCount: tokens.length,
      status: 'provider_failed',
      error: error instanceof Error ? error.message : 'FCM dispatch threw',
    };
    await safeRecord(deps, record);
    // Retryable: a thrown provider error is likely transient.
    return { ...record, retryable: true };
  }

  const delivered = result.successCount > 0;
  const status: PushDeliveryStatus = delivered
    ? result.failureCount > 0
      ? 'partially_delivered'
      : 'delivered'
    : 'provider_failed';

  const record: PushDeliveryRecord = {
    ...base,
    attemptedTokenCount: tokens.length,
    successCount: result.successCount,
    failureCount: result.failureCount,
    invalidTokensRemoved: result.invalidTokens.length,
    providerMessageIds: result.providerMessageIds ?? [],
    status,
    deliveredAt: delivered ? new Date().toISOString() : null,
    error: delivered ? null : 'FCM reported zero successful deliveries',
  };
  await safeRecord(deps, record);

  // Zero successes with live tokens → retry (transient FCM/network issue).
  // The previously-removed invalid tokens won't be retried.
  return { ...record, retryable: !delivered };
}

async function safeRecord(deps: PushDeliveryDeps, record: PushDeliveryRecord): Promise<void> {
  try {
    await deps.recordDelivery(record);
  } catch {
    // Delivery audit persistence must never block or fail the actual send result.
  }
}
