
import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { EmailService } from '../email/email.service';
import { PushService } from '../push/push.service';
import { SmsService } from '../sms/sms.service';
import { logRuntimeEvent } from '../../common/observability/runtime-logger';
import { NotificationRepository } from './notification.repository';
import type {
  MarkAllReadResult,
  NotificationListOptions,
  NotificationRepositoryLike,
} from './notification.repository';

export type NotificationType =
  | 'chat_message'
  | 'attachment_received'
  | 'consultation_booked'
  | 'consultation_accepted'
  | 'consultation_declined'
  | 'consultation_starting'
  | 'consultation_completed'
  | 'nestreel_appreciation'
  | 'nestreel_comment'
  | 'nestreel_reply'
  | 'nestreel_follow'
  | 'nestreel_mention'
  | 'credential_approved'
  | 'credential_rejected'
  | 'wallet_top_up_success'
  | 'wallet_refund'
  | 'wallet_payout_complete'
  | 'room_invite'
  | 'room_starting'
  | 'room_ended'
  | 'livestream_reminder'
  | 'replay_ready'
  | 'tip_received'
  | 'creator_action'
  | 'moderation_alert'
  | 'consultation_update'
  | 'order_update'
  | 'payout_update'
  | 'support_thread_update';

export type NotificationChannel = 'in_app';
export type NotificationExternalChannel = 'email' | 'sms' | 'push';
export type NotificationRequestedChannel = NotificationChannel | NotificationExternalChannel;
export type NotificationStatus = 'queued' | 'delivered' | 'read' | 'failed';
export type NotificationState = 'unread' | 'read' | 'archived' | 'deleted';
export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';
export type NotificationDeferPolicy =
  | 'send_immediately'
  | 'respect_quiet_hours'
  | 'defer_unless_high_priority'
  | 'defer_unless_safety_critical';
export type NotificationSafetyOverrideReason = 'safety_critical' | 'high_priority';

export type CreatorActionNotificationTag =
  | 'creator_action'
  | 'creator_like'
  | 'creator_save'
  | 'creator_completion'
  | 'creator_tip'
  | 'creator_boost'
  | 'creator_report'
  | 'creator_comment'
  | 'creator_follow'
  | 'creator_replay';

export type NotificationTag =
  | CreatorActionNotificationTag
  | 'livestream'
  | 'replay'
  | 'payment'
  | 'moderation'
  | 'consultation'
  | 'commerce'
  | 'support'
  | 'medical_safety';

export interface NotificationQuietHoursMetadata {
  active: boolean;
  startsAt?: string;
  endsAt?: string;
  timezone?: string;
}

export interface NotificationPacingMetadata {
  priority: NotificationPriority;
  safetyCritical: boolean;
  deferPolicy: NotificationDeferPolicy;
  quietHours: NotificationQuietHoursMetadata;
  deferred: boolean;
  deferUntil?: string;
  overrideReason?: NotificationSafetyOverrideReason;
}

export interface NotificationRecord {
  id: string;
  dedupeKey?: string;
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  channels: NotificationChannel[];
  priority: NotificationPriority;
  tags: NotificationTag[];
  safetyCritical: boolean;
  pacing: NotificationPacingMetadata;
  state: NotificationState;
  status: NotificationStatus;
  metadata?: Record<string, unknown>;
  createdAt: string;
  scheduledFor?: string;
  deliveredAt?: string;
  readAt?: string;
  archivedAt?: string;
  deletedAt?: string;
  failureReason?: string;
}

export interface EnqueueNotificationInput {
  userId?: string;
  type?: NotificationType;
  title?: string;
  body?: string;
  channels?: NotificationRequestedChannel[];
  priority?: NotificationPriority;
  tags?: Array<NotificationTag | string>;
  safetyCritical?: boolean;
  quietHours?: Partial<NotificationQuietHoursMetadata>;
  deferPolicy?: NotificationDeferPolicy;
  deferUntil?: string;
  dedupeKey?: string;
  payload?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  deliverNow?: boolean;
}

interface NotificationOutboxLike {
  enqueueDomainEvent(
    aggregateType: string,
    eventType: string,
    aggregateId: string,
    payload: Record<string, unknown>,
    options?: Record<string, unknown>,
  ): Promise<unknown>;
}

interface NotificationRealtimeLike {
  publish(event: {
    domain: string;
    event: string;
    userIds: string[];
    aggregateType: string;
    aggregateId: string;
    idempotencyKey: string;
    correlationId: string;
    payload: Record<string, unknown>;
  }): unknown;
}

export interface CreatorActionNotificationInput {
  userId?: string;
  actorId?: string;
  creatorId?: string;
  action?: string;
  actionId?: string;
  reelId?: string;
  amountCoins?: number;
  status?: string;
  safetyReview?: boolean;
  safetyReason?: string;
  quietHours?: Partial<NotificationQuietHoursMetadata>;
  metadata?: Record<string, unknown>;
}

export type CreatorActionNotificationPayload = EnqueueNotificationInput & {
  userId: string;
  type: 'creator_action';
  title: string;
  body: string;
  channels: NotificationChannel[];
  priority: NotificationPriority;
  tags: NotificationTag[];
  safetyCritical: boolean;
  deferPolicy: NotificationDeferPolicy;
  metadata: Record<string, unknown>;
};

export function creatorActionNotificationTag(
  action?: unknown,
): CreatorActionNotificationTag | undefined {
  const normalized = `${action || ''}`.trim().toLowerCase();

  switch (normalized) {
    case 'like':
      return 'creator_like';
    case 'save':
      return 'creator_save';
    case 'completion':
    case 'complete':
    case 'completed':
      return 'creator_completion';
    case 'tip':
      return 'creator_tip';
    case 'boost':
      return 'creator_boost';
    case 'report':
      return 'creator_report';
    case 'comment':
      return 'creator_comment';
    case 'follow':
      return 'creator_follow';
    case 'replay':
    case 'replay_ready':
      return 'creator_replay';
    default:
      return undefined;
  }
}

export function buildCreatorActionNotificationPayload(
  input: CreatorActionNotificationInput,
): CreatorActionNotificationPayload | undefined {
  const userId = `${input.userId || input.creatorId || ''}`.trim();

  if (!userId) {
    return undefined;
  }

  const action = `${input.action || ''}`.trim().toLowerCase() || 'action';
  const actionTag = creatorActionNotificationTag(action);
  const safetyReview = input.safetyReview === true;
  const priority = safetyReview
    ? 'urgent'
    : action === 'tip' || action === 'boost'
      ? 'high'
      : 'normal';
  const tags = new Set<NotificationTag>(['creator_action']);

  if (actionTag) {
    tags.add(actionTag);
  }

  if (safetyReview) {
    tags.add('moderation');
    tags.add('medical_safety');
  }

  return {
    userId,
    type: 'creator_action',
    title: safetyReview ? 'Creator safety review' : creatorActionTitle(action),
    body: safetyReview
      ? 'A creator action needs safety review before it can affect visibility.'
      : creatorActionBody(action),
    channels: ['in_app'],
    priority,
    tags: [...tags],
    safetyCritical: safetyReview,
    quietHours: input.quietHours,
    deferPolicy: safetyReview
      ? 'defer_unless_safety_critical'
      : 'respect_quiet_hours',
    metadata: {
      ...(input.metadata || {}),
      source: 'nestpulse',
      action,
      creatorAction: action,
      actorId: input.actorId,
      creatorId: input.creatorId || userId,
      reelId: input.reelId,
      actionId: input.actionId,
      amountCoins: input.amountCoins,
      status: input.status,
      safetyReview,
      safetyReason: input.safetyReason,
    },
  };
}

function creatorActionTitle(action: string) {
  switch (action) {
    case 'tip':
      return 'NestPulse tip';
    case 'boost':
      return 'NestPulse boost';
    case 'like':
      return 'NestPulse like';
    case 'save':
      return 'NestPulse save';
    case 'completion':
      return 'NestPulse completion';
    case 'report':
      return 'NestPulse report';
    default:
      return 'Creator activity';
  }
}

function creatorActionBody(action: string) {
  switch (action) {
    case 'tip':
      return 'Your reel received a NestPulse tip.';
    case 'boost':
      return 'Your reel received a NestPulse boost.';
    case 'like':
      return 'Someone liked your reel.';
    case 'save':
      return 'Someone saved your reel.';
    case 'completion':
      return 'Someone watched your reel to completion.';
    case 'report':
      return 'A report was recorded for creator safety review.';
    default:
      return 'Your creator activity has a new NestPulse update.';
  }
}

@Injectable()
export class NotificationService {
  constructor(
    @Optional() private readonly outbox?: NotificationOutboxLike,
    @Optional() private readonly repository?: NotificationRepository,
    @Optional() private readonly realtime?: NotificationRealtimeLike,
    @Optional() private readonly email?: EmailService,
    @Optional() private readonly sms?: SmsService,
    @Optional() private readonly push?: PushService,
  ) {}

  sendLivestreamReminder(userId: string, metadata: Record<string, unknown> = {}) {
    return this.enqueueDurable({
      userId,
      type: 'livestream_reminder',
      title: 'Livestream starting soon',
      body: 'Your LifeNest room is about to begin.',
      channels: ['in_app'],
      metadata,
      deliverNow: true,
      tags: ['livestream'],
    });
  }

  enqueue(input: EnqueueNotificationInput): NotificationRecord {
    const notification = this.buildNotification(input);

    void this.persistCreatedNotification(
      notification,
      this.normalizeExternalChannels(input.channels),
    ).catch(() => undefined);
    return this.cloneNotification(notification);
  }

  async enqueueDurable(input: EnqueueNotificationInput): Promise<NotificationRecord> {
    return this.persistCreatedNotification(
      this.buildNotification(input),
      this.normalizeExternalChannels(input.channels),
    );
  }

  buildCreatorActionNotification(input: CreatorActionNotificationInput) {
    return buildCreatorActionNotificationPayload(input);
  }

  async enqueueCreatorAction(input: CreatorActionNotificationInput) {
    const payload = this.buildCreatorActionNotification(input);
    return payload ? this.enqueueDurable(payload) : undefined;
  }

  async getNotification(notificationId: string) {
    const notification = await this.requireRepository().findById(notificationId);

    if (!notification) {
      throw new BadRequestException('Notification was not found.');
    }

    return this.cloneNotification(notification);
  }

  async markDelivered(notificationId: string) {
    return this.updateStatus(notificationId, 'delivered');
  }

  async markRead(notificationId: string) {
    const notification = await this.getNotification(notificationId);
    const now = new Date().toISOString();
    const updated = await this.requireRepository().updateState(notificationId, 'read', {
      state: 'read',
      status: 'read',
      deliveredAt: notification.deliveredAt || now,
      readAt: notification.readAt || now,
    });

    await this.emitNotificationOutbox('state.read', updated, {
      previousState: notification.state,
      previousStatus: notification.status,
    });
    return this.cloneNotification(updated);
  }

  async markAllRead(userId: string): Promise<MarkAllReadResult> {
    const normalizedUserId = `${userId || ''}`.trim();

    if (!normalizedUserId) {
      throw new BadRequestException('Notification userId is required.');
    }

    const result = await this.requireRepository().markAllRead(
      normalizedUserId,
      new Date().toISOString(),
    );

    await this.outbox?.enqueueDomainEvent('notification', 'state.read_all', normalizedUserId, {
      userId: normalizedUserId,
      updated: result.updated,
      emittedAt: new Date().toISOString(),
    }, {
      aggregateType: 'notification',
      idempotencyKey: `notification:${normalizedUserId}:read_all:${Date.now()}`,
      correlationId: normalizedUserId,
    });
    return result;
  }

  async archive(notificationId: string) {
    const notification = await this.getNotification(notificationId);
    const now = new Date().toISOString();
    const updated = await this.requireRepository().updateState(notificationId, 'archived', {
      archivedAt: notification.archivedAt || now,
    });

    await this.emitNotificationOutbox('state.archived', updated, {
      previousState: notification.state,
    });
    return this.cloneNotification(updated);
  }

  async softDelete(notificationId: string) {
    const notification = await this.getNotification(notificationId);
    const now = new Date().toISOString();
    const updated = await this.requireRepository().updateState(notificationId, 'deleted', {
      deletedAt: notification.deletedAt || now,
    });

    await this.emitNotificationOutbox('state.deleted', updated, {
      previousState: notification.state,
    });
    return this.cloneNotification(updated);
  }

  async markFailed(notificationId: string, failureReason?: string) {
    return this.updateStatus(notificationId, 'failed', failureReason);
  }

  async listNotifications(
    userId?: string,
    statusOrState?: NotificationStatus | NotificationState,
    options: Omit<NotificationListOptions, 'userId' | 'status' | 'state'> = {},
  ) {
    const state = this.isNotificationState(statusOrState) ? statusOrState : undefined;
    const status = state
      ? undefined
      : this.isNotificationStatus(statusOrState)
        ? statusOrState
        : undefined;
    const notifications = await this.requireRepository().list({
      ...options,
      userId,
      status,
      state,
    });

    return notifications.map((notification) => this.cloneNotification(notification));
  }

  async unreadCount(userId: string) {
    const normalizedUserId = `${userId || ''}`.trim();

    if (!normalizedUserId) {
      throw new BadRequestException('Notification userId is required.');
    }

    return {
      userId: normalizedUserId,
      unread: await this.requireRepository().unreadCount(normalizedUserId),
    };
  }

  createChatMessage(userId: string, payload: Record<string, unknown> = {}) {
    return this.enqueueDurable(this.domainNotification(userId, 'chat_message', {
      title: 'New message',
      body: 'You have a new LifeNest message.',
      tags: ['support'],
      payload,
    }));
  }

  createAttachmentReceived(userId: string, payload: Record<string, unknown> = {}) {
    return this.enqueueDurable(this.domainNotification(userId, 'attachment_received', {
      title: 'Attachment received',
      body: 'A new attachment is available in LifeNest.',
      tags: ['support'],
      payload,
    }));
  }

  createConsultationNotification(
    userId: string,
    stage: 'booked' | 'accepted' | 'declined' | 'starting' | 'completed',
    payload: Record<string, unknown> = {},
  ) {
    const type = `consultation_${stage}` as NotificationType;
    return this.enqueueDurable(this.domainNotification(userId, type, {
      title: 'Consultation update',
      body: this.consultationBody(stage),
      tags: ['consultation'],
      payload,
    }));
  }

  createNestReelNotification(
    userId: string,
    action: 'appreciation' | 'comment' | 'reply' | 'follow' | 'mention',
    payload: Record<string, unknown> = {},
  ) {
    const type = `nestreel_${action}` as NotificationType;
    return this.enqueueDurable(this.domainNotification(userId, type, {
      title: 'NestReel update',
      body: this.nestReelBody(action),
      tags: ['creator_action'],
      payload,
    }));
  }

  createCredentialNotification(
    userId: string,
    outcome: 'approved' | 'rejected',
    payload: Record<string, unknown> = {},
  ) {
    const type = `credential_${outcome}` as NotificationType;
    return this.enqueueDurable(this.domainNotification(userId, type, {
      title: outcome === 'approved' ? 'Credential approved' : 'Credential review complete',
      body:
        outcome === 'approved'
          ? 'A LifeNest credential has been approved.'
          : 'A LifeNest credential needs attention before it can be approved.',
      tags: ['medical_safety'],
      payload,
    }));
  }

  createWalletNotification(
    userId: string,
    event: 'top_up_success' | 'refund' | 'payout_complete',
    payload: Record<string, unknown> = {},
  ) {
    const type = `wallet_${event}` as NotificationType;
    return this.enqueueDurable(this.domainNotification(userId, type, {
      title: 'Wallet update',
      body: this.walletBody(event),
      tags: ['payment'],
      payload,
    }));
  }

  createRoomNotification(
    userId: string,
    event: 'invite' | 'starting' | 'ended',
    payload: Record<string, unknown> = {},
  ) {
    const type = `room_${event}` as NotificationType;
    return this.enqueueDurable(this.domainNotification(userId, type, {
      title: 'Room update',
      body: this.roomBody(event),
      tags: ['consultation'],
      payload,
    }));
  }

  private updateStatus(
    notificationId: string,
    status: NotificationStatus,
    failureReason?: string,
  ) {
    return this.updateDeliveryStatus(notificationId, status, failureReason);
  }

  private async updateDeliveryStatus(
    notificationId: string,
    status: NotificationStatus,
    failureReason?: string,
  ) {
    const notification = await this.getNotification(notificationId);
    const now = new Date().toISOString();
    const patch: Partial<NotificationRecord> = {
      status,
      deliveredAt:
        status === 'delivered' || status === 'read'
          ? notification.deliveredAt || now
          : notification.deliveredAt,
      readAt: status === 'read' ? now : notification.readAt,
      state: status === 'read' ? 'read' : notification.state,
      failureReason: status === 'failed' ? failureReason : notification.failureReason,
    };
    const updated = await this.requireRepository().updateStatus(notificationId, status, patch);

    await this.publishNotificationRealtime(`notification:status.${status}`, updated, {
      failureReason,
      previousStatus: notification.status,
    });
    await this.emitNotificationOutbox(`status.${status}`, updated, {
      failureReason,
      previousStatus: notification.status,
    });
    return this.cloneNotification(updated);
  }

  private buildNotification(input: EnqueueNotificationInput): NotificationRecord {
    const userId = `${input.userId || ''}`.trim();

    if (!userId) {
      throw new BadRequestException('Notification userId is required.');
    }

    const type = input.type || 'support_thread_update';
    const safetyCritical = input.safetyCritical === true;
    const priority = this.normalizePriority(input.priority, safetyCritical);
    const pacing = this.resolvePacing({
      priority,
      safetyCritical,
      quietHours: input.quietHours,
      deferPolicy: input.deferPolicy,
      deferUntil: input.deferUntil,
    });
    const now = new Date().toISOString();
    const deliveredNow = input.deliverNow === true && !pacing.deferred;
    const payload = input.payload ? { ...input.payload } : { ...(input.metadata || {}) };

    return {
      id: `notification-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      dedupeKey: this.normalizeOptionalString(input.dedupeKey),
      userId,
      type,
      title: input.title || this.defaultTitle(type),
      body: input.body || 'You have a new LifeNest update.',
      payload,
      channels: this.normalizeChannels(input.channels),
      priority,
      tags: this.normalizeTags(input.tags, type, input.metadata || payload),
      safetyCritical,
      pacing,
      state: 'unread',
      status: deliveredNow ? 'delivered' : 'queued',
      metadata: input.metadata ? { ...input.metadata } : undefined,
      createdAt: now,
      scheduledFor: pacing.deferred ? pacing.deferUntil : undefined,
      deliveredAt: deliveredNow ? now : undefined,
    };
  }

  private async persistCreatedNotification(
    notification: NotificationRecord,
    externalChannels: NotificationExternalChannel[] = [],
  ): Promise<NotificationRecord> {
    const repository = this.requireRepository();
    const existing = notification.dedupeKey
      ? await repository.findByDedupeKey(notification.dedupeKey)
      : undefined;

    if (existing) {
      return this.cloneNotification(existing);
    }

    try {
      const stored = await repository.create(notification);
      await this.publishNotificationRealtime('notification:created', stored);
      await this.emitNotificationOutbox('enqueued', stored);
      await this.enqueueExternalChannels(stored, externalChannels);
      return this.cloneNotification(stored);
    } catch (error) {
      const replay = notification.dedupeKey
        ? await repository.findByDedupeKey(notification.dedupeKey)
        : undefined;

      if (replay) {
        return this.cloneNotification(replay);
      }

      throw error;
    }
  }

  private requireRepository(): NotificationRepositoryLike {
    if (!this.repository) {
      throw new BadRequestException('Durable notification repository is required.');
    }

    return this.repository;
  }

  private domainNotification(
    userId: string,
    type: NotificationType,
    input: {
      title: string;
      body: string;
      tags?: NotificationTag[];
      payload?: Record<string, unknown>;
      dedupeKey?: string;
      priority?: NotificationPriority;
    },
  ): EnqueueNotificationInput {
    return {
      userId,
      type,
      title: input.title,
      body: input.body,
      channels: ['in_app'],
      tags: input.tags,
      payload: input.payload,
      metadata: input.payload,
      dedupeKey: input.dedupeKey,
      priority: input.priority || 'normal',
      deferPolicy: 'respect_quiet_hours',
    };
  }

  private isNotificationStatus(value?: string): value is NotificationStatus {
    return value === 'queued' || value === 'delivered' || value === 'read' || value === 'failed';
  }

  private isNotificationState(value?: string): value is NotificationState {
    return value === 'unread' || value === 'read' || value === 'archived' || value === 'deleted';
  }

  private normalizeOptionalString(value: unknown) {
    const normalized = `${value || ''}`.trim();
    return normalized || undefined;
  }

  private consultationBody(stage: 'booked' | 'accepted' | 'declined' | 'starting' | 'completed') {
    switch (stage) {
      case 'booked':
        return 'Your consultation has been booked.';
      case 'accepted':
        return 'Your consultation has been accepted.';
      case 'declined':
        return 'A consultation request was declined.';
      case 'starting':
        return 'Your consultation is starting soon.';
      case 'completed':
        return 'Your consultation has been completed.';
    }
  }

  private nestReelBody(action: 'appreciation' | 'comment' | 'reply' | 'follow' | 'mention') {
    switch (action) {
      case 'appreciation':
        return 'Your reel received an appreciation.';
      case 'comment':
        return 'Your reel has a new comment.';
      case 'reply':
        return 'You have a new NestReel reply.';
      case 'follow':
        return 'Someone followed your NestReel profile.';
      case 'mention':
        return 'You were mentioned on NestReel.';
    }
  }

  private walletBody(event: 'top_up_success' | 'refund' | 'payout_complete') {
    switch (event) {
      case 'top_up_success':
        return 'Your wallet top-up is complete.';
      case 'refund':
        return 'A wallet refund has been recorded.';
      case 'payout_complete':
        return 'Your payout is complete.';
    }
  }

  private roomBody(event: 'invite' | 'starting' | 'ended') {
    switch (event) {
      case 'invite':
        return 'You have been invited to a LifeNest room.';
      case 'starting':
        return 'Your LifeNest room is starting soon.';
      case 'ended':
        return 'Your LifeNest room has ended.';
    }
  }

  private async emitNotificationOutbox(
    action: string,
    notification: NotificationRecord,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    await this.outbox?.enqueueDomainEvent('notification', action, notification.id, {
      notificationId: notification.id,
      dedupeKey: notification.dedupeKey,
      userId: notification.userId,
      type: notification.type,
      state: notification.state,
      status: notification.status,
      priority: notification.priority,
      channels: notification.channels,
      safetyCritical: notification.safetyCritical,
      payload: notification.payload,
      scheduledFor: notification.scheduledFor,
      deliveredAt: notification.deliveredAt,
      readAt: notification.readAt,
      archivedAt: notification.archivedAt,
      deletedAt: notification.deletedAt,
      tags: notification.tags,
      metadata: {
        ...(notification.metadata || {}),
        ...metadata,
      },
      emittedAt: new Date().toISOString(),
    }, {
      aggregateType: 'notification',
      idempotencyKey: `notification:${notification.id}:${action}:${notification.status}`,
      correlationId: notification.id,
    });
  }

  private async publishNotificationRealtime(
    event: string,
    notification: NotificationRecord,
    metadata: Record<string, unknown> = {},
  ): Promise<void> {
    try {
      const unread = (await this.unreadCount(notification.userId)).unread;
      this.realtime?.publish({
        domain: 'notification',
        event,
        userIds: [notification.userId],
        aggregateType: 'notification',
        aggregateId: notification.id,
        idempotencyKey: `notification:${notification.id}:${event}:${notification.status}`,
        correlationId: notification.id,
        payload: {
          notification: this.cloneNotification(notification),
          unread,
          badge: {
            unread,
            refresh: true,
          },
          metadata,
        },
      });
    } catch {
      // Notification REST state remains authoritative if realtime fanout fails.
    }
  }

  private normalizeChannels(channels?: NotificationRequestedChannel[]): NotificationChannel[] {
    const requested: NotificationChannel[] =
      channels?.filter((channel): channel is NotificationChannel => channel === 'in_app') || [];
    const allowed = new Set<NotificationChannel>(['in_app']);
    const normalized = [...new Set(requested.filter((channel) => allowed.has(channel)))];
    return normalized.length > 0 ? normalized : ['in_app'];
  }

  private normalizeExternalChannels(
    channels?: NotificationRequestedChannel[],
  ): NotificationExternalChannel[] {
    const allowed = new Set<NotificationExternalChannel>(['email', 'sms', 'push']);
    return [
      ...new Set(
        (channels || []).filter((channel): channel is NotificationExternalChannel =>
          allowed.has(channel as NotificationExternalChannel),
        ),
      ),
    ];
  }

  private async enqueueExternalChannels(
    notification: NotificationRecord,
    externalChannels: NotificationExternalChannel[],
  ): Promise<void> {
    await Promise.all([
      this.enqueueEmailChannel(notification, externalChannels),
      this.enqueueSmsChannel(notification, externalChannels),
      this.enqueuePushChannel(notification, externalChannels),
    ]);
  }

  private async enqueueEmailChannel(
    notification: NotificationRecord,
    externalChannels: NotificationExternalChannel[],
  ): Promise<void> {
    if (!externalChannels.includes('email') || !this.email) {
      return;
    }

    const to = this.contactString(notification, ['email', 'emailAddress', 'toEmail']);
    if (!to) {
      this.logExternalChannelSkipped(notification, 'email', 'missing_destination');
      return;
    }

    try {
      await this.email.send({
        messageId: `notification:${notification.id}:email`,
        notificationId: notification.id,
        to,
        subject: notification.title,
        text: notification.body,
        metadata: this.externalMetadata(notification),
        correlation: { correlationId: notification.id },
      });
    } catch {
      this.logExternalChannelSkipped(notification, 'email', 'queue_error', 'error');
    }
  }

  private async enqueueSmsChannel(
    notification: NotificationRecord,
    externalChannels: NotificationExternalChannel[],
  ): Promise<void> {
    if (!externalChannels.includes('sms') || !this.sms) {
      return;
    }

    const to = this.contactString(notification, ['phone', 'phoneNumber', 'toPhone']);
    if (!to) {
      this.logExternalChannelSkipped(notification, 'sms', 'missing_destination');
      return;
    }

    try {
      await this.sms.send({
        messageId: `notification:${notification.id}:sms`,
        notificationId: notification.id,
        to,
        body: notification.body,
        metadata: this.externalMetadata(notification),
        correlation: { correlationId: notification.id },
      });
    } catch {
      this.logExternalChannelSkipped(notification, 'sms', 'queue_error', 'error');
    }
  }

  private async enqueuePushChannel(
    notification: NotificationRecord,
    externalChannels: NotificationExternalChannel[],
  ): Promise<void> {
    if (!externalChannels.includes('push') || !this.push) {
      return;
    }

    const token = this.contactString(notification, ['deviceToken', 'pushToken', 'fcmToken']);
    if (!token) {
      this.logExternalChannelSkipped(notification, 'push', 'missing_destination');
      return;
    }

    try {
      await this.push.send({
        messageId: `notification:${notification.id}:push`,
        notificationId: notification.id,
        userId: notification.userId,
        token,
        title: notification.title,
        body: notification.body,
        payload: notification.payload,
        metadata: this.externalMetadata(notification),
        correlation: { correlationId: notification.id },
      });
    } catch {
      this.logExternalChannelSkipped(notification, 'push', 'queue_error', 'error');
    }
  }

  private contactString(notification: NotificationRecord, keys: string[]): string | undefined {
    const sources = [notification.metadata, notification.payload].filter(Boolean) as Array<
      Record<string, unknown>
    >;

    for (const source of sources) {
      for (const key of keys) {
        const normalized = `${source[key] || ''}`.trim();
        if (normalized) {
          return normalized;
        }
      }
    }

    return undefined;
  }

  private externalMetadata(notification: NotificationRecord): Record<string, unknown> {
    return {
      template: 'notification',
      notificationType: notification.type,
      source: 'notification_service',
    };
  }

  private logExternalChannelSkipped(
    notification: NotificationRecord,
    channel: NotificationExternalChannel,
    status: string,
    level: 'warn' | 'error' = 'warn',
  ): void {
    logRuntimeEvent({
      level,
      event: 'notification.external_channel.skipped',
      correlation: { correlationId: notification.id },
      metadata: {
        notificationId: notification.id,
        userId: notification.userId,
        channel,
        status,
      },
    });
  }

  private normalizePriority(
    priority?: NotificationPriority,
    safetyCritical = false,
  ): NotificationPriority {
    const requested = `${priority || ''}` as NotificationPriority;
    const allowed = new Set<NotificationPriority>(['low', 'normal', 'high', 'urgent']);

    if (safetyCritical && (!allowed.has(requested) || requested === 'low' || requested === 'normal')) {
      return 'urgent';
    }

    return allowed.has(requested) ? requested : 'normal';
  }

  private resolvePacing(input: {
    priority: NotificationPriority;
    safetyCritical: boolean;
    quietHours?: Partial<NotificationQuietHoursMetadata>;
    deferPolicy?: NotificationDeferPolicy;
    deferUntil?: string;
  }): NotificationPacingMetadata {
    const quietHours = this.normalizeQuietHours(input.quietHours);
    const deferPolicy = this.normalizeDeferPolicy(input.deferPolicy);
    const highPriority = input.priority === 'high' || input.priority === 'urgent';
    const deferWindowPresent = quietHours.active || Boolean(input.deferUntil);
    const highPriorityOverride =
      deferPolicy === 'defer_unless_high_priority' && highPriority;
    const safetyOverride = input.safetyCritical;
    const deferred =
      deferWindowPresent &&
      deferPolicy !== 'send_immediately' &&
      !highPriorityOverride &&
      !safetyOverride;

    const overrideReason: NotificationSafetyOverrideReason | undefined =
      deferWindowPresent && !deferred && deferPolicy !== 'send_immediately'
        ? safetyOverride
          ? 'safety_critical'
          : highPriorityOverride
            ? 'high_priority'
            : undefined
        : undefined;

    return {
      priority: input.priority,
      safetyCritical: input.safetyCritical,
      deferPolicy,
      quietHours,
      deferred,
      deferUntil: deferred ? input.deferUntil || quietHours.endsAt : undefined,
      overrideReason,
    };
  }

  private normalizeQuietHours(
    quietHours?: Partial<NotificationQuietHoursMetadata>,
  ): NotificationQuietHoursMetadata {
    return {
      active: quietHours?.active === true,
      startsAt: quietHours?.startsAt,
      endsAt: quietHours?.endsAt,
      timezone: quietHours?.timezone,
    };
  }

  private normalizeDeferPolicy(
    deferPolicy?: NotificationDeferPolicy,
  ): NotificationDeferPolicy {
    const requested = `${deferPolicy || ''}` as NotificationDeferPolicy;
    const allowed = new Set<NotificationDeferPolicy>([
      'send_immediately',
      'respect_quiet_hours',
      'defer_unless_high_priority',
      'defer_unless_safety_critical',
    ]);

    return allowed.has(requested) ? requested : 'respect_quiet_hours';
  }

  private normalizeTags(
    tags: Array<NotificationTag | string> = [],
    type: NotificationType,
    metadata?: Record<string, unknown>,
  ): NotificationTag[] {
    const allowed = new Set<NotificationTag>([
      'creator_action',
      'creator_like',
      'creator_save',
      'creator_completion',
      'creator_tip',
      'creator_boost',
      'creator_report',
      'creator_comment',
      'creator_follow',
      'creator_replay',
      'livestream',
      'replay',
      'payment',
      'moderation',
      'consultation',
      'commerce',
      'support',
      'medical_safety',
    ]);
    const normalized = new Set<NotificationTag>(
      tags.filter((tag): tag is NotificationTag => allowed.has(tag as NotificationTag)),
    );

    for (const tag of this.defaultTags(type, metadata)) {
      normalized.add(tag);
    }

    return [...normalized];
  }

  private defaultTags(
    type: NotificationType,
    metadata?: Record<string, unknown>,
  ): NotificationTag[] {
    switch (type) {
      case 'chat_message':
      case 'attachment_received':
        return ['support'];
      case 'consultation_booked':
      case 'consultation_accepted':
      case 'consultation_declined':
      case 'consultation_starting':
      case 'consultation_completed':
      case 'room_invite':
      case 'room_starting':
      case 'room_ended':
        return ['consultation'];
      case 'nestreel_appreciation':
        return ['creator_action', 'creator_tip'];
      case 'nestreel_comment':
        return ['creator_action', 'creator_comment'];
      case 'nestreel_reply':
      case 'nestreel_follow':
      case 'nestreel_mention':
        return ['creator_action'];
      case 'credential_approved':
      case 'credential_rejected':
        return ['medical_safety'];
      case 'wallet_top_up_success':
      case 'wallet_refund':
      case 'wallet_payout_complete':
        return ['payment'];
      case 'livestream_reminder':
        return ['livestream'];
      case 'replay_ready':
        return ['replay', 'creator_replay'];
      case 'tip_received':
        return ['payment', 'creator_tip'];
      case 'creator_action': {
        const actionTag = this.creatorActionTag(metadata);
        return actionTag ? ['creator_action', actionTag] : ['creator_action'];
      }
      case 'moderation_alert':
        return ['moderation'];
      case 'consultation_update':
        return ['consultation'];
      case 'order_update':
        return ['commerce'];
      case 'payout_update':
        return ['payment'];
      case 'support_thread_update':
        return ['support'];
      default:
        return [];
    }
  }

  private creatorActionTag(
    metadata?: Record<string, unknown>,
  ): CreatorActionNotificationTag | undefined {
    return creatorActionNotificationTag(
      metadata?.action || metadata?.creatorAction,
    );
  }

  private defaultTitle(type?: NotificationType) {
    switch (type) {
      case 'chat_message':
        return 'New message';
      case 'attachment_received':
        return 'Attachment received';
      case 'consultation_booked':
      case 'consultation_accepted':
      case 'consultation_declined':
      case 'consultation_starting':
      case 'consultation_completed':
        return 'Consultation update';
      case 'nestreel_appreciation':
      case 'nestreel_comment':
      case 'nestreel_reply':
      case 'nestreel_follow':
      case 'nestreel_mention':
        return 'NestReel update';
      case 'credential_approved':
        return 'Credential approved';
      case 'credential_rejected':
        return 'Credential review complete';
      case 'wallet_top_up_success':
      case 'wallet_refund':
      case 'wallet_payout_complete':
        return 'Wallet update';
      case 'room_invite':
      case 'room_starting':
      case 'room_ended':
        return 'Room update';
      case 'replay_ready':
        return 'Replay ready';
      case 'tip_received':
        return 'Appreciation received';
      case 'creator_action':
        return 'Creator activity';
      case 'moderation_alert':
        return 'Moderation alert';
      case 'consultation_update':
        return 'Consultation update';
      case 'order_update':
        return 'Order update';
      case 'payout_update':
        return 'Payout update';
      case 'livestream_reminder':
        return 'Livestream reminder';
      default:
        return 'LifeNest update';
    }
  }

  private cloneNotification(notification: NotificationRecord): NotificationRecord {
    return {
      ...notification,
      payload: { ...notification.payload },
      channels: [...notification.channels],
      tags: [...notification.tags],
      pacing: {
        ...notification.pacing,
        quietHours: { ...notification.pacing.quietHours },
      },
      metadata: notification.metadata ? { ...notification.metadata } : undefined,
    };
  }
}
