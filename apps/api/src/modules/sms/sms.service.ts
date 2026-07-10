
import { Injectable, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  MessagingDeliveryQueue,
  type MessagingDeliveryQueueLike,
} from '../notifications/messaging-delivery.queue';
import { createSmsProvider } from './sms.providers';
import type {
  SmsProviderInterface,
  SmsQueuePayload,
  SmsSendInput,
  SmsSendResult,
} from './sms.types';

@Injectable()
export class SmsService implements OnModuleInit, OnModuleDestroy {
  private deliveryQueue?: MessagingDeliveryQueue<SmsQueuePayload, SmsSendResult>;

  constructor(
    @Optional()
    private readonly queueOverride?: MessagingDeliveryQueueLike<SmsQueuePayload, SmsSendResult>,
    @Optional() private readonly providerOverride?: SmsProviderInterface,
  ) {}

  onModuleInit(): void {
    this.getDeliveryQueue().startWorkerIfEnabled();
  }

  async onModuleDestroy(): Promise<void> {
    await this.deliveryQueue?.onModuleDestroy();
  }

  async send(input: SmsSendInput): Promise<SmsSendResult> {
    const payload = this.normalizeInput(input);

    if (!payload.to || !payload.body) {
      return {
        accepted: false,
        retryable: false,
        failureState: 'invalid_payload',
        provider: 'bullmq',
      };
    }

    return this.getQueue().enqueue(payload, payload.messageId);
  }

  sendOtp(phone: string, otp?: string): Promise<SmsSendResult> {
    return this.send({
      to: phone,
      body: otp
        ? `Your LifeNest verification code is ${otp}.`
        : 'Your LifeNest verification code is ready.',
      metadata: { template: 'otp' },
    });
  }

  private getQueue(): MessagingDeliveryQueueLike<SmsQueuePayload, SmsSendResult> {
    return this.queueOverride || this.getDeliveryQueue();
  }

  private getDeliveryQueue(): MessagingDeliveryQueue<SmsQueuePayload, SmsSendResult> {
    if (!this.deliveryQueue) {
      this.deliveryQueue = new MessagingDeliveryQueue<SmsQueuePayload, SmsSendResult>({
        channel: 'sms',
        queueName: 'messaging-sms-delivery',
        jobName: 'send-sms',
        processor: (payload) => this.getProvider().send(payload),
        sanitize: (payload) => ({
          messageId: payload.messageId,
          notificationId: payload.notificationId,
          requestedAt: payload.requestedAt,
          metadata: safeMetadata(payload.metadata),
        }),
      });
    }

    return this.deliveryQueue;
  }

  private getProvider(): SmsProviderInterface {
    return this.providerOverride || createSmsProvider();
  }

  private normalizeInput(input: SmsSendInput): SmsQueuePayload {
    return {
      ...input,
      // BullMQ rejects custom job IDs containing ':' (Job.validateOptions),
      // so this can't reuse the 'channel:uuid' convention used elsewhere.
      messageId: input.messageId || `sms-${randomUUID()}`,
      requestedAt: new Date().toISOString(),
    };
  }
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
