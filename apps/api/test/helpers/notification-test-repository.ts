import type {
  MarkAllReadResult,
  NotificationListOptions,
  NotificationRepositoryLike,
} from '../../src/modules/notifications/notification.repository';
import type {
  NotificationRecord,
  NotificationState,
  NotificationStatus,
} from '../../src/modules/notifications/notification.service';

export class TestNotificationRepository implements NotificationRepositoryLike {
  private readonly rows: NotificationRecord[];

  constructor(rows: NotificationRecord[] = []) {
    this.rows = rows;
  }

  async create(notification: NotificationRecord): Promise<NotificationRecord> {
    if (notification.dedupeKey) {
      const existing = await this.findByDedupeKey(notification.dedupeKey);
      if (existing) {
        return existing;
      }
    }

    const stored = this.clone(notification);
    this.rows.push(stored);
    return this.clone(stored);
  }

  async findById(notificationId: string): Promise<NotificationRecord | undefined> {
    const row = this.rows.find((notification) => notification.id === notificationId);
    return row ? this.clone(row) : undefined;
  }

  async findByDedupeKey(dedupeKey: string): Promise<NotificationRecord | undefined> {
    const row = this.rows.find((notification) => notification.dedupeKey === dedupeKey);
    return row ? this.clone(row) : undefined;
  }

  async list(options: NotificationListOptions = {}): Promise<NotificationRecord[]> {
    return this.rows
      .filter((notification) => !options.userId || notification.userId === options.userId)
      .filter((notification) => {
        if (options.state) {
          return notification.state === options.state;
        }

        return options.includeDeleted === true || notification.state !== 'deleted';
      })
      .filter((notification) => !options.status || notification.status === options.status)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
      .slice(0, Math.max(1, Math.min(100, Math.floor(options.limit || 50))))
      .map((notification) => this.clone(notification));
  }

  async unreadCount(userId: string): Promise<number> {
    return this.rows.filter(
      (notification) => notification.userId === userId && notification.state === 'unread',
    ).length;
  }

  async updateState(
    notificationId: string,
    state: NotificationState,
    patch: Partial<NotificationRecord> = {},
  ): Promise<NotificationRecord> {
    return this.update(notificationId, { ...patch, state });
  }

  async markAllRead(userId: string, readAt: string): Promise<MarkAllReadResult> {
    let updated = 0;

    for (const notification of this.rows) {
      if (notification.userId !== userId || notification.state !== 'unread') {
        continue;
      }

      notification.state = 'read';
      notification.status = 'read';
      notification.readAt = notification.readAt || readAt;
      updated += 1;
    }

    return { userId, updated };
  }

  async updateStatus(
    notificationId: string,
    status: NotificationStatus,
    patch: Partial<NotificationRecord> = {},
  ): Promise<NotificationRecord> {
    return this.update(notificationId, { ...patch, status });
  }

  private update(
    notificationId: string,
    patch: Partial<NotificationRecord>,
  ): NotificationRecord {
    const index = this.rows.findIndex((notification) => notification.id === notificationId);

    if (index < 0) {
      throw new Error('Notification was not found.');
    }

    this.rows[index] = this.clone({ ...this.rows[index], ...patch });
    return this.clone(this.rows[index]);
  }

  private clone(notification: NotificationRecord): NotificationRecord {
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

export function createTestNotificationService(
  NotificationService: new (...args: any[]) => any,
  repository = new TestNotificationRepository(),
  queueRegistry?: any,
) {
  return new NotificationService(undefined, repository, undefined, queueRegistry);
}
