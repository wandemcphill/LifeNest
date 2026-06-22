import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { QueueRegistryService } from '../redis/queue-registry.service';
import { sanitiseJobId } from '../redis/queue-contracts';
import { createEmailProvider } from './email-provider.factory';
import { deliverEmail } from './email-delivery';
import type { EmailDeliveryRow } from './email-delivery';
import {
  renderGenericEmail,
  renderPasswordResetEmail,
  renderVerificationEmail,
  renderWelcomeEmail,
  type EmailTemplateName,
  type RenderedEmail,
} from './email-templates';

export interface EmailRecipient {
  id?: string;
  email: string;
  name?: string;
}

export interface EnqueuedEmail {
  emailId: string;
  to: string;
  template: EmailTemplateName;
  queued: boolean;
}

/**
 * Production transactional email service.
 *
 * Each send: renders a template → persists a durable EmailDelivery row →
 * enqueues a BullMQ `email` job (queue-backed delivery + retry). If the queue is
 * unavailable it falls back to inline delivery so verification/reset are never
 * silently dropped.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly queueRegistry?: QueueRegistryService,
  ) {}

  async sendVerificationEmail(
    recipient: EmailRecipient,
    token: string,
  ): Promise<EnqueuedEmail> {
    return this.dispatch(
      'email_verification',
      recipient,
      renderVerificationEmail({ token, name: recipient.name }),
    );
  }

  async sendPasswordResetEmail(
    recipient: EmailRecipient,
    token: string,
  ): Promise<EnqueuedEmail> {
    return this.dispatch(
      'password_reset',
      recipient,
      renderPasswordResetEmail({ token, name: recipient.name }),
    );
  }

  async sendWelcomeEmail(recipient: EmailRecipient): Promise<EnqueuedEmail> {
    return this.dispatch(
      'welcome',
      recipient,
      renderWelcomeEmail({ name: recipient.name }),
    );
  }

  async sendTransactionalEmail(params: {
    to: EmailRecipient;
    subject: string;
    heading?: string;
    bodyText: string;
    ctaUrl?: string;
    ctaLabel?: string;
    dedupeKey?: string;
  }): Promise<EnqueuedEmail> {
    return this.dispatch(
      'generic',
      params.to,
      renderGenericEmail(params),
      params.dedupeKey,
    );
  }

  private async dispatch(
    template: EmailTemplateName,
    recipient: EmailRecipient,
    rendered: RenderedEmail,
    dedupeKey?: string,
  ): Promise<EnqueuedEmail> {
    if (!this.prisma) {
      this.logger.warn('EmailService has no PrismaService — delivering inline without audit row.');
      await this.deliverInline({
        id: '',
        to: recipient.email,
        template,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        attempts: 0,
      });
      return { emailId: '', to: recipient.email, template, queued: false };
    }

    const row = await this.prisma.emailDelivery.create({
      data: {
        to: recipient.email,
        template,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        provider: 'pending',
        status: 'queued',
        userId: recipient.id,
        dedupeKey: dedupeKey ?? null,
      },
    });

    if (this.queueRegistry) {
      try {
        await this.queueRegistry.enqueue(
          'email',
          undefined,
          {
            emailId: row.id,
            to: recipient.email,
            template,
            requestedAt: new Date().toISOString(),
          },
          { jobId: sanitiseJobId(`email_${row.id}`) },
        );
        return { emailId: row.id, to: recipient.email, template, queued: true };
      } catch (error) {
        this.logger.error(
          `Failed to enqueue email ${row.id}; falling back to inline delivery`,
          error instanceof Error ? error.stack : undefined,
        );
      }
    }

    await this.deliverInline({
      id: row.id,
      to: row.to,
      template: row.template,
      subject: row.subject,
      html: row.html,
      text: row.text,
      attempts: row.attempts,
    });
    return { emailId: row.id, to: recipient.email, template, queued: false };
  }

  private async deliverInline(row: EmailDeliveryRow): Promise<void> {
    const provider = createEmailProvider();
    const prisma = this.prisma;
    await deliverEmail(
      {
        provider,
        loadEmail: async () => row,
        markSent: async (emailId, providerMessageId, providerName) => {
          if (!prisma || !emailId) return;
          await prisma.emailDelivery
            .update({
              where: { id: emailId },
              data: {
                status: 'sent',
                provider: providerName,
                providerMessageId,
                sentAt: new Date(),
                attempts: { increment: 1 },
                error: null,
              },
            })
            .catch(() => undefined);
        },
        markFailed: async (emailId, error, providerName) => {
          if (!prisma || !emailId) return;
          await prisma.emailDelivery
            .update({
              where: { id: emailId },
              data: {
                status: 'failed',
                provider: providerName,
                error: error.slice(0, 1000),
                attempts: { increment: 1 },
              },
            })
            .catch(() => undefined);
        },
      },
      row.id,
    );
  }
}
