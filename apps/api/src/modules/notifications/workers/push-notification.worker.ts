import { Injectable } from '@nestjs/common';
import { deliverChannel } from '../channel-delivery';

@Injectable()
export class PushNotificationWorker {
  async sendNotification(userId: string, payload: Record<string, unknown> = {}) {
    const delivery = await deliverChannel('push', {
      deviceToken: `${payload.deviceToken || payload.token || ''}`,
      title: `${payload.title || 'LifeNest'}`,
      body: `${payload.body || ''}`,
    });
    return {
      delivered: delivery.sent,
      userId,
      provider: delivery.provider,
      reason: delivery.reason,
      worker: delivery.sent ? delivery.provider : 'push-not-sent',
      deliveredAt: delivery.sent ? new Date().toISOString() : undefined,
    };
  }
}
