import { Injectable, Logger } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { FirebaseAdminService } from './firebase-admin.service';
import { DeviceTokenRepository } from './device-token.repository';

export interface FcmPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
  imageUrl?: string;
}

export interface FcmSendResult {
  successCount: number;
  failureCount: number;
  invalidTokens: string[];
  /** Provider message IDs for the successfully delivered messages. */
  messageIds: string[];
}

@Injectable()
export class FcmService {
  private readonly logger = new Logger(FcmService.name);

  constructor(
    private readonly firebaseAdmin: FirebaseAdminService,
    private readonly deviceTokenRepository: DeviceTokenRepository,
  ) {}

  async sendToUser(userId: string, payload: FcmPayload): Promise<FcmSendResult> {
    const tokens = await this.deviceTokenRepository.getTokensForUser(userId);
    if (tokens.length === 0) {
      return { successCount: 0, failureCount: 0, invalidTokens: [], messageIds: [] };
    }
    return this.sendToTokens(tokens, payload);
  }

  async sendToUsers(userIds: string[], payload: FcmPayload): Promise<FcmSendResult> {
    const tokenMap = await this.deviceTokenRepository.getTokensForUsers(userIds);
    const tokens = Object.values(tokenMap).flat();
    if (tokens.length === 0) {
      return { successCount: 0, failureCount: 0, invalidTokens: [], messageIds: [] };
    }
    return this.sendToTokens(tokens, payload);
  }

  async sendToTopic(topic: string, payload: FcmPayload): Promise<void> {
    const messaging = this.firebaseAdmin.messaging;
    if (!messaging) {
      this.logger.warn('FCM not configured — skipping topic send');
      return;
    }

    const message: admin.messaging.Message = {
      topic,
      notification: {
        title: payload.title,
        body: payload.body,
        imageUrl: payload.imageUrl,
      },
      data: payload.data,
    };

    try {
      const messageId = await messaging.send(message);
      this.logger.debug(`Topic message sent: ${messageId} → topic:${topic}`);
    } catch (err) {
      this.logger.error(`Failed to send to topic ${topic}`, err);
    }
  }

  /**
   * Multicast to an explicit token list. Public so the BullMQ push-notification
   * worker (which resolves tokens itself) can dispatch real FCM deliveries.
   */
  async sendToTokens(tokens: string[], payload: FcmPayload): Promise<FcmSendResult> {
    const messaging = this.firebaseAdmin.messaging;
    if (!messaging) {
      this.logger.warn('FCM not configured — skipping push notification');
      return { successCount: 0, failureCount: tokens.length, invalidTokens: [], messageIds: [] };
    }

    const message: admin.messaging.MulticastMessage = {
      tokens,
      notification: {
        title: payload.title,
        body: payload.body,
        imageUrl: payload.imageUrl,
      },
      data: payload.data,
    };

    try {
      const response = await messaging.sendEachForMulticast(message);
      const invalidTokens: string[] = [];
      const messageIds: string[] = [];

      response.responses.forEach((result, index) => {
        if (result.success) {
          if (result.messageId) messageIds.push(result.messageId);
          return;
        }
        const errorCode = result.error?.code;
        if (
          errorCode === 'messaging/invalid-registration-token' ||
          errorCode === 'messaging/registration-token-not-registered'
        ) {
          invalidTokens.push(tokens[index]);
        } else {
          this.logger.warn(`FCM delivery failed for token ${tokens[index]}: ${errorCode}`);
        }
      });

      if (invalidTokens.length > 0) {
        this.logger.log(`Removing ${invalidTokens.length} stale FCM token(s)`);
        await this.deviceTokenRepository.removeTokens(invalidTokens);
      }

      return {
        successCount: response.successCount,
        failureCount: response.failureCount,
        invalidTokens,
        messageIds,
      };
    } catch (err) {
      this.logger.error('FCM multicast failed', err);
      return { successCount: 0, failureCount: tokens.length, invalidTokens: [], messageIds: [] };
    }
  }
}
