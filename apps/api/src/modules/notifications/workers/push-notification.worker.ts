import { Injectable } from '@nestjs/common';
import { FcmService } from '../../firebase/fcm.service';

/**
 * Thin Nest-DI wrapper around real FCM delivery.
 *
 * The production delivery path is the BullMQ `push-notifications` queue
 * processor (see queue-processors.ts → push-delivery.ts). This service exists
 * for in-process callers and delegates to {@link FcmService} — it no longer
 * fabricates a `delivered: true` response.
 */
@Injectable()
export class PushNotificationWorker {
  constructor(private readonly fcm: FcmService) {}

  async sendNotification(userId: string, payload: Record<string, unknown> = {}) {
    const result = await this.fcm.sendToUser(userId, {
      title: String(payload['title'] ?? 'LifeNest'),
      body: String(payload['body'] ?? 'You have a new notification.'),
      data: payload['data'] as Record<string, string> | undefined,
    });

    return {
      delivered: result.successCount > 0,
      userId,
      successCount: result.successCount,
      failureCount: result.failureCount,
      providerMessageIds: result.messageIds,
      provider: 'fcm',
      attemptedAt: new Date().toISOString(),
    };
  }
}
