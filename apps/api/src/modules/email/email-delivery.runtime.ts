import type { EmailDeliveryDeps, EmailDeliveryRow } from './email-delivery';

/**
 * Production {@link EmailDeliveryDeps} for the BullMQ `email` worker, constructed
 * outside Nest DI (mirrors the push-notification worker pattern).
 */
export function createProductionEmailDeliveryDeps(): EmailDeliveryDeps {
  const { PrismaService } = require('../../common/prisma/prisma.service') as typeof import(
    '../../common/prisma/prisma.service'
  );
  const { createEmailProvider } = require('./email-provider.factory') as typeof import(
    './email-provider.factory'
  );

  const prisma = new PrismaService();
  const provider = createEmailProvider();

  return {
    provider,

    loadEmail: async (emailId): Promise<EmailDeliveryRow | null> => {
      const row = await prisma.emailDelivery.findUnique({ where: { id: emailId } });
      if (!row) return null;
      return {
        id: row.id,
        to: row.to,
        template: row.template,
        subject: row.subject,
        html: row.html,
        text: row.text,
        attempts: row.attempts,
      };
    },

    markSent: async (emailId, providerMessageId, providerName) => {
      await prisma.emailDelivery.update({
        where: { id: emailId },
        data: {
          status: 'sent',
          provider: providerName,
          providerMessageId,
          sentAt: new Date(),
          attempts: { increment: 1 },
          error: null,
        },
      });
    },

    markFailed: async (emailId, error, providerName) => {
      await prisma.emailDelivery.update({
        where: { id: emailId },
        data: {
          status: 'failed',
          provider: providerName,
          error: error.slice(0, 1000),
          attempts: { increment: 1 },
        },
      });
    },
  };
}
