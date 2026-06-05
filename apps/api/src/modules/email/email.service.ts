
import { Injectable, Optional, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  MessagingDeliveryQueue,
  type MessagingDeliveryQueueLike,
} from '../notifications/messaging-delivery.queue';
import { createEmailProvider } from './email.providers';
import type {
  EmailProviderInterface,
  EmailQueuePayload,
  EmailSendInput,
  EmailSendResult,
} from './email.types';

@Injectable()
export class EmailService implements OnModuleInit, OnModuleDestroy {
  private deliveryQueue?: MessagingDeliveryQueue<EmailQueuePayload, EmailSendResult>;

  constructor(
    @Optional()
    private readonly queueOverride?: MessagingDeliveryQueueLike<EmailQueuePayload, EmailSendResult>,
    @Optional() private readonly providerOverride?: EmailProviderInterface,
  ) {}

  onModuleInit(): void {
    this.getDeliveryQueue().startWorkerIfEnabled();
  }

  async onModuleDestroy(): Promise<void> {
    await this.deliveryQueue?.onModuleDestroy();
  }

  async send(input: EmailSendInput): Promise<EmailSendResult> {
    const payload = this.normalizeInput(input);

    if (!payload.to || !payload.subject) {
      return {
        accepted: false,
        retryable: false,
        failureState: 'invalid_payload',
        provider: 'bullmq',
      };
    }

    return this.getQueue().enqueue(payload, payload.messageId);
  }

  sendWelcomeEmail(email: string): Promise<EmailSendResult> {
    return this.send({
      to: email,
      subject: 'Welcome to LifeNest',
      text: 'Welcome to LifeNest. Your account is ready.',
      metadata: { template: 'welcome' },
    });
  }

  private getQueue(): MessagingDeliveryQueueLike<EmailQueuePayload, EmailSendResult> {
    return this.queueOverride || this.getDeliveryQueue();
  }

  private getDeliveryQueue(): MessagingDeliveryQueue<EmailQueuePayload, EmailSendResult> {
    if (!this.deliveryQueue) {
      this.deliveryQueue = new MessagingDeliveryQueue<EmailQueuePayload, EmailSendResult>({
        channel: 'email',
        queueName: 'messaging-email-delivery',
        jobName: 'send-email',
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

  private getProvider(): EmailProviderInterface {
    return this.providerOverride || createEmailProvider();
  }

  private normalizeInput(input: EmailSendInput): EmailQueuePayload {
    return {
      ...input,
      messageId: input.messageId || `email:${randomUUID()}`,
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
