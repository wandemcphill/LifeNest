import { Injectable } from '@nestjs/common';
import { deliverChannel } from '../notifications/channel-delivery';

@Injectable()
export class PushService {
  async sendPushNotification(userId: string, payload: Record<string, unknown> = {}) {
    const delivery = await deliverChannel('push', {
      deviceToken: `${payload.deviceToken || payload.token || ''}`,
      title: `${payload.title || 'LifeNest'}`,
      body: `${payload.body || ''}`,
    });
    return {
      pushed: delivery.sent,
      userId,
      provider: delivery.provider,
      reason: delivery.reason,
      deliveredAt: delivery.sent ? new Date().toISOString() : undefined,
    };
  }
}
