
import { Injectable, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { messagingConfigFromEnv } from '../../config/messaging.config';
import {
  MessagingDeliveryQueue,
  type MessagingDeliveryQueueLike,
} from '../notifications/messaging-delivery.queue';
import { createPushProvider } from './push.providers';
import type {
  PushProviderInterface,
  PushQueuePayload,
  PushSendInput,
  PushSendResult,
} from './push.types';

@Injectable()
export class PushService implements OnModuleInit, OnModuleDestroy {
  private deliveryQueue?: MessagingDeliveryQueue<PushQueuePayload, PushSendResult>;

  constructor(
    @Optional()
    private readonly queueOverride?: MessagingDeliveryQueueLike<PushQueuePayload, PushSendResult>,
    @Optional() private readonly providerOverride?: PushProviderInterface,
  ) {}

  onModuleInit(): void {
    this.getDeliveryQueue().startWorkerIfEnabled();
  }

  async onModuleDestroy(): Promise<void> {
    await this.deliveryQueue?.onModuleDestroy();
  }

  async send(input: PushSendInput): Promise<PushSendResult> {
    if (messagingConfigFromEnv().push.provider === 'disabled') {
      return {
        accepted: false,
        retryable: false,
        failureState: 'provider_disabled',
        provider: 'disabled',
      };
    }

    const payload = this.normalizeInput(input);

    if (!payload.token) {
      return {
        accepted: false,
        retryable: false,
        failureState: 'invalid_payload',
        provider: 'bullmq',
      };
    }

    return this.getQueue().enqueue(payload, payload.messageId);
  }

  sendPushNotification(
    userId: string,
    payload: Record<string, unknown> = {},
  ): Promise<PushSendResult> {
    return this.send({
      userId,
      token: stringValue(payload.deviceToken || payload.token),
      title: stringValue(payload.title),
      body: stringValue(payload.body),
      payload,
      metadata: { template: 'notification' },
    });
  }

  private getQueue(): MessagingDeliveryQueueLike<PushQueuePayload, PushSendResult> {
    return this.queueOverride || this.getDeliveryQueue();
  }

  private getDeliveryQueue(): MessagingDeliveryQueue<PushQueuePayload, PushSendResult> {
    if (!this.deliveryQueue) {
      this.deliveryQueue = new MessagingDeliveryQueue<PushQueuePayload, PushSendResult>({
        channel: 'push',
        queueName: 'messaging-push-delivery',
        jobName: 'send-push',
        processor: (payload) => this.getProvider().send(payload),
        sanitize: (payload) => ({
          messageId: payload.messageId,
          notificationId: payload.notificationId,
          userId: payload.userId,
          requestedAt: payload.requestedAt,
          metadata: safeMetadata(payload.metadata),
        }),
      });
    }

    return this.deliveryQueue;
  }

  private getProvider(): PushProviderInterface {
    return this.providerOverride || createPushProvider();
  }

  private normalizeInput(input: PushSendInput): PushQueuePayload {
    return {
      ...input,
      messageId: input.messageId || `push:${randomUUID()}`,
      requestedAt: new Date().toISOString(),
    };
  }
}

function stringValue(value: unknown): string | undefined {
  const normalized = `${value || ''}`.trim();
  return normalized || undefined;
}

function safeMetadata(metadata?: Record<string, unknown>): Record<string, unknown> | undefined {
  if (!metadata) {
    return undefined;
  }

  const allowed: Record<string, unknown> = {};
  for (const key of ['template', 'notificationType', 'source', 'attempt']) {
    if (metadata[key] !== undefined) {
      allowed[key] = metadata[key];
    }
  }
  return allowed;
}
