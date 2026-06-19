import { Injectable } from '@nestjs/common';
import { FcmService } from '../firebase/fcm.service';

@Injectable()
export class PushService {
  constructor(private readonly fcm: FcmService) {}

  async sendPushNotification(userId: string, payload: Record<string, unknown> = {}) {
    const result = await this.fcm.sendToUser(userId, {
      title: String(payload['title'] ?? ''),
      body: String(payload['body'] ?? ''),
      data: payload['data'] as Record<string, string> | undefined,
    });

    return {
      pushed: result.successCount > 0,
      userId,
      payload,
      deliveredAt: new Date().toISOString(),
      successCount: result.successCount,
      failureCount: result.failureCount,
    };
  }
}
