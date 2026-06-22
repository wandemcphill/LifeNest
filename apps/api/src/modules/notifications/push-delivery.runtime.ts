import type {
  FcmDeliveryResult,
  PushDeliveryDeps,
  PushDeliveryRecord,
  PushNotificationContent,
} from './push-delivery';

/**
 * Builds the production {@link PushDeliveryDeps} used by the BullMQ worker.
 *
 * The worker runs OUTSIDE the Nest DI container (see worker-entrypoint.ts), so —
 * exactly like the media-transcoding processor instantiates StorageService — we
 * construct the Firebase/Prisma collaborators by hand here. Heavy modules are
 * `require`d lazily so the API process (which never delivers push) does not pay
 * for firebase-admin initialisation.
 */
export function createProductionPushDeliveryDeps(): PushDeliveryDeps {
  const { PrismaService } = require('../../common/prisma/prisma.service') as typeof import(
    '../../common/prisma/prisma.service'
  );
  const { FirebaseAdminService } = require('../firebase/firebase-admin.service') as typeof import(
    '../firebase/firebase-admin.service'
  );
  const { FcmService } = require('../firebase/fcm.service') as typeof import(
    '../firebase/fcm.service'
  );
  const { DeviceTokenRepository } = require('../firebase/device-token.repository') as typeof import(
    '../firebase/device-token.repository'
  );

  const prisma = new PrismaService();
  const firebaseAdmin = new FirebaseAdminService();
  // FirebaseAdminService normally initialises in onModuleInit; replicate that
  // here since we are outside Nest's lifecycle.
  firebaseAdmin.onModuleInit();
  const deviceTokens = new DeviceTokenRepository(prisma);
  const fcm = new FcmService(firebaseAdmin, deviceTokens);

  return {
    isProviderConfigured: () => firebaseAdmin.isConfigured,

    resolveTokens: (userId) => deviceTokens.getTokensForUser(userId),

    loadContent: async (notificationId): Promise<PushNotificationContent | null> => {
      const row = await prisma.inAppNotification.findUnique({
        where: { id: notificationId },
        select: { title: true, body: true },
      });
      if (!row) return null;
      return { title: row.title, body: row.body };
    },

    sendToTokens: async (tokens, content): Promise<FcmDeliveryResult> => {
      const result = await fcm.sendToTokens(tokens, {
        title: content.title,
        body: content.body,
        data: content.data,
      });
      return {
        successCount: result.successCount,
        failureCount: result.failureCount,
        invalidTokens: result.invalidTokens,
        providerMessageIds: result.messageIds,
      };
    },

    recordDelivery: async (record: PushDeliveryRecord): Promise<void> => {
      await prisma.notificationDelivery.create({
        data: {
          notificationId: record.notificationId,
          userId: record.userId,
          type: record.type,
          channel: record.channel,
          provider: record.provider,
          status: record.status,
          attemptedTokenCount: record.attemptedTokenCount,
          successCount: record.successCount,
          failureCount: record.failureCount,
          invalidTokensRemoved: record.invalidTokensRemoved,
          providerMessageIds: record.providerMessageIds,
          error: record.error,
          deliveredAt: record.deliveredAt ? new Date(record.deliveredAt) : null,
        },
      });

      // Reflect terminal delivery state on the source notification row.
      const status =
        record.status === 'delivered' || record.status === 'partially_delivered'
          ? 'delivered'
          : record.status === 'no_device_tokens'
            ? 'queued'
            : 'failed';
      await prisma.inAppNotification.update({
        where: { id: record.notificationId },
        data: {
          status,
          deliveredAt: record.deliveredAt ? new Date(record.deliveredAt) : undefined,
          failureReason: record.error ?? undefined,
        },
      }).catch(() => undefined);
    },
  };
}
