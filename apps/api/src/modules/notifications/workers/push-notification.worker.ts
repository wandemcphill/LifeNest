
import { Injectable, Optional } from '@nestjs/common';
import { PushService } from '../../push/push.service';

@Injectable()
export class PushNotificationWorker {
  constructor(@Optional() private readonly push?: PushService) {}

  async sendNotification(userId: string, payload: Record<string, unknown> = {}) {
    return this.push?.sendPushNotification(userId, payload) ?? {
      accepted: false,
      retryable: false,
      failureState: 'provider_disabled',
      provider: 'disabled',
    };
  }
}
