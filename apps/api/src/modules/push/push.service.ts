
import { Injectable } from '@nestjs/common';

@Injectable()
export class PushService {
  sendPushNotification(userId: string, payload: Record<string, unknown> = {}) {
    return {
      pushed: true,
      userId,
      payload,
      deliveredAt: new Date().toISOString(),
    };
  }
}
