import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import type {
  NotificationRecord,
  NotificationState,
  NotificationStatus,
} from './notification.service';

export interface NotificationListOptions {
  userId?: string;
  state?: NotificationState;
  status?: NotificationStatus;
  includeDeleted?: boolean;
  limit?: number;
}

export interface MarkAllReadResult {
  userId: string;
  updated: number;
}

export interface NotificationRepositoryLike {
  create(notification: NotificationRecord): Promise<NotificationRecord>;
  findById(notificationId: string): Promise<NotificationRecord | undefined>;
  findByDedupeKey(dedupeKey: string): Promise<NotificationRecord | undefined>;
  list(options?: NotificationListOptions): Promise<NotificationRecord[]>;
  unreadCount(userId: string): Promise<number>;
  updateState(
    notificationId: string,
    state: NotificationState,
    patch?: Partial<NotificationRecord>,
  ): Promise<NotificationRecord>;
  markAllRead(userId: string, readAt: string): Promise<MarkAllReadResult>;
  updateStatus(
    notificationId: string,
    status: NotificationStatus,
    patch?: Partial<NotificationRecord>,
  ): Promise<NotificationRecord>;
}

@Injectable()
export class NotificationRepository implements NotificationRepositoryLike {
  constructor(private readonly prisma: PrismaService) {}

  async create(notification: NotificationRecord): Promise<NotificationRecord> {
    const row = await this.prisma.inAppNotification.create({
      data: this.toCreateData(notification),
    });

    return this.fromRow(row);
  }

  async findById(notificationId: string): Promise<NotificationRecord | undefined> {
    const row = await this.prisma.inAppNotification.findUnique({
      where: { id: notificationId },
    });

    return row ? this.fromRow(row) : undefined;
  }

  async findByDedupeKey(dedupeKey: string): Promise<NotificationRecord | undefined> {
    const normalized = `${dedupeKey || ''}`.trim();

    if (!normalized) {
      return undefined;
    }

    const row = await this.prisma.inAppNotification.findUnique({
      where: { dedupeKey: normalized },
    });

    return row ? this.fromRow(row) : undefined;
  }

  async list(options: NotificationListOptions = {}): Promise<NotificationRecord[]> {
    const where: Record<string, unknown> = {};

    if (options.userId) {
      where.userId = options.userId;
    }

    if (options.state) {
      where.state = options.state;
    } else if (!options.includeDeleted) {
      where.state = { not: 'deleted' };
    }

    if (options.status) {
      where.status = options.status;
    }

    const rows = await this.prisma.inAppNotification.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: Math.max(1, Math.min(100, Math.floor(options.limit || 50))),
    });

    return rows.map((row: any) => this.fromRow(row));
  }

  async unreadCount(userId: string): Promise<number> {
    return this.prisma.inAppNotification.count({
      where: {
        userId,
        state: 'unread',
      },
    });
  }

  async updateState(
    notificationId: string,
    state: NotificationState,
    patch: Partial<NotificationRecord> = {},
  ): Promise<NotificationRecord> {
    const row = await this.prisma.inAppNotification.update({
      where: { id: notificationId },
      data: this.toUpdateData({ ...patch, state }),
    });

    return this.fromRow(row);
  }

  async markAllRead(userId: string, readAt: string): Promise<MarkAllReadResult> {
    const result = await this.prisma.inAppNotification.updateMany({
      where: {
        userId,
        state: 'unread',
      },
      data: {
        state: 'read',
        status: 'read',
        readAt: new Date(readAt),
      },
    });

    return { userId, updated: Number(result?.count || 0) };
  }

  async updateStatus(
    notificationId: string,
    status: NotificationStatus,
    patch: Partial<NotificationRecord> = {},
  ): Promise<NotificationRecord> {
    const row = await this.prisma.inAppNotification.update({
      where: { id: notificationId },
      data: this.toUpdateData({ ...patch, status }),
    });

    return this.fromRow(row);
  }

  private toCreateData(notification: NotificationRecord) {
    return {
      id: notification.id,
      dedupeKey: notification.dedupeKey,
      userId: notification.userId,
      type: notification.type,
      title: notification.title,
      body: notification.body,
      payload: notification.payload || {},
      metadata: notification.metadata,
      channels: notification.channels,
      priority: notification.priority,
      tags: notification.tags,
      safetyCritical: notification.safetyCritical,
      pacing: notification.pacing,
      state: notification.state,
      status: notification.status,
      scheduledFor: this.optionalDate(notification.scheduledFor),
      deliveredAt: this.optionalDate(notification.deliveredAt),
      readAt: this.optionalDate(notification.readAt),
      archivedAt: this.optionalDate(notification.archivedAt),
      deletedAt: this.optionalDate(notification.deletedAt),
      failureReason: notification.failureReason,
      createdAt: new Date(notification.createdAt),
    };
  }

  private toUpdateData(patch: Partial<NotificationRecord>) {
    const data: Record<string, unknown> = {};

    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || key === 'id' || key === 'createdAt') {
        continue;
      }

      if (
        key === 'scheduledFor' ||
        key === 'deliveredAt' ||
        key === 'readAt' ||
        key === 'archivedAt' ||
        key === 'deletedAt'
      ) {
        data[key] = this.optionalDate(value as string);
        continue;
      }

      data[key] = value;
    }

    return data;
  }

  private fromRow(row: any): NotificationRecord {
    return {
      id: row.id,
      dedupeKey: row.dedupeKey || undefined,
      userId: row.userId,
      type: row.type,
      title: row.title,
      body: row.body,
      payload: this.objectValue(row.payload),
      channels: this.arrayValue(row.channels),
      priority: row.priority,
      tags: this.arrayValue(row.tags),
      safetyCritical: row.safetyCritical === true,
      pacing: this.objectValue(row.pacing) as unknown as NotificationRecord['pacing'],
      state: row.state,
      status: row.status,
      metadata: row.metadata ? this.objectValue(row.metadata) : undefined,
      createdAt: this.iso(row.createdAt),
      scheduledFor: this.optionalIso(row.scheduledFor),
      deliveredAt: this.optionalIso(row.deliveredAt),
      readAt: this.optionalIso(row.readAt),
      archivedAt: this.optionalIso(row.archivedAt),
      deletedAt: this.optionalIso(row.deletedAt),
      failureReason: row.failureReason || undefined,
    };
  }

  private arrayValue(value: unknown): any[] {
    return Array.isArray(value) ? [...value] : [];
  }

  private objectValue(value: unknown): Record<string, unknown> {
    return value && typeof value === 'object' && !Array.isArray(value)
      ? { ...(value as Record<string, unknown>) }
      : {};
  }

  private optionalDate(value?: string) {
    return value ? new Date(value) : undefined;
  }

  private iso(value: Date | string) {
    return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
  }

  private optionalIso(value?: Date | string | null) {
    return value ? this.iso(value) : undefined;
  }
}
