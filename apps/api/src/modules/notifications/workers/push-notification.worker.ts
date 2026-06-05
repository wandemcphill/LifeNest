
import { Injectable } from '@nestjs/common';

@Injectable()
export class PushNotificationWorker {
  sendNotification(userId: string, payload: Record<string, unknown> = {}) {
    return {
      delivered: true,
      userId,
      payload,
      worker: 'local-push-notification-worker',
      deliveredAt: new Date().toISOString(),
    };
  }
}
