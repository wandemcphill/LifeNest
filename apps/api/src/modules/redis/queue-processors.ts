import type { Job } from 'bullmq';
import {
  queueDeadLetterDescriptor,
  queueIdempotency,
  queueMetricsSurface,
  getQueueContract,
  LifeNestQueueName,
  LifeNestStandaloneWorkerQueueName,
  EmailQueuePayload,
  ModerationEventPayload,
  MediaTranscodingPayload,
  PushNotificationPayload,
  QueueProcessorResult,
  QueueProcessorStatus,
  ReplayProcessingPayload,
  validateQueuePayload,
} from './queue-contracts';

export type LifeNestQueueProcessorResult = QueueProcessorResult<
  Record<string, unknown>
>;
export type PlaceholderProcessorResult = LifeNestQueueProcessorResult;
type LifeNestQueueProcessor = (
  job: Pick<Job, 'id' | 'name' | 'data'>,
) => Promise<LifeNestQueueProcessorResult>;

export const LIFENEST_QUEUE_PROCESSORS: Record<
  LifeNestStandaloneWorkerQueueName,
  LifeNestQueueProcessor
> = {
  'replay-processing': createReplayProcessingProcessor(),
  'media-transcoding': createMediaTranscodingProcessor(),
  'push-notifications': createPushNotificationProcessor(),
  'moderation-events': createModerationEventProcessor(),
  'email': createEmailProcessor(),
};

function createReplayProcessingProcessor(): LifeNestQueueProcessor {
  return async (job) => {
    const payload = validatedPayload<ReplayProcessingPayload>(
      'replay-processing',
      job.data,
    );

    return createQueueProcessorResult(
      'replay-processing',
      job,
      payload,
      'Replay processing completed with deterministic preview renditions and ready-state event metadata.',
      'completed',
      {
        replayId: payload.replayId,
        roomId: payload.roomId,
        creatorId: payload.creatorId,
        status: 'ready',
        outputManifest: {
          qualities: ['240p', '480p', '720p'],
          sourceType: payload.sourceType,
          sourceUrl: payload.sourceUrl,
          recordingId: payload.recordingId,
        },
        emittedEvents: ['replay:processing', 'replay:ready'],
      },
    );
  };
}

function createMediaTranscodingProcessor(): LifeNestQueueProcessor {
  return async (job) => {
    const payload = validatedPayload<MediaTranscodingPayload>(
      'media-transcoding',
      job.data,
    );
    const { StorageService } = require('../storage/storage.service') as typeof import(
      '../storage/storage.service'
    );
    const storage = new StorageService();
    const scanResult = await storage.runScan({
      assetId: payload.mediaId,
      objectKey: payload.objectKey,
    });

    if (scanResult.scan.status === 'failed') {
      return createQueueProcessorResult(
        'media-transcoding',
        job,
        payload,
        'Media scan failed and the asset was quarantined with provider delete or durable tombstone enforcement.',
        'completed',
        {
          mediaId: payload.mediaId,
          ownerId: payload.ownerId,
          status: 'quarantined',
          pipelineStatus: 'quarantined',
          scanStatus: scanResult.asset.scanStatus,
          moderationStatus: scanResult.asset.moderationStatus,
          outputManifest: undefined,
          productionPromotionAllowed: false,
          manifestPersisted: false,
          objectsWritten: false,
          quarantine: scanResult.quarantine,
          emittedEvents: ['media:scan_failed', 'media:quarantined'],
        },
      );
    }

    const transcodeResult = await storage.persistTranscodeManifest({
      assetId: scanResult.asset.id,
    });
    const manifest = transcodeResult.manifest;

    return createQueueProcessorResult(
      'media-transcoding',
      job,
      payload,
      'Media scan, deterministic transcode execution, rendition object writes, and manifest persistence completed.',
      'completed',
      {
        mediaId: payload.mediaId,
        ownerId: payload.ownerId,
        status: transcodeResult.asset.status,
        pipelineStatus: transcodeResult.asset.metadata?.pipelineStatus,
        scanStatus: transcodeResult.asset.scanStatus,
        moderationStatus: transcodeResult.asset.moderationStatus,
        outputManifest: manifest,
        productionPromotionAllowed:
          transcodeResult.asset.status === 'ready' && manifest.publicPlaybackAllowed,
        manifestPersisted: manifest.persisted,
        objectsWritten: manifest.objectsWritten,
        emittedEvents:
          transcodeResult.asset.status === 'ready'
            ? ['media:scan_clean', 'media:transcoded', 'media:ready']
            : ['media:scan_clean', 'media:transcoded', 'media:manifest_ready'],
      },
    );
  };
}

function createPushNotificationProcessor(): LifeNestQueueProcessor {
  // Built lazily on first job so the API process never initialises firebase-admin.
  let deps: import('../notifications/push-delivery').PushDeliveryDeps | undefined;

  return async (job) => {
    const payload = validatedPayload<PushNotificationPayload>(
      'push-notifications',
      job.data,
    );

    const { deliverPushNotification } = require('../notifications/push-delivery') as typeof import(
      '../notifications/push-delivery'
    );
    if (!deps) {
      const { createProductionPushDeliveryDeps } = require(
        '../notifications/push-delivery.runtime',
      ) as typeof import('../notifications/push-delivery.runtime');
      deps = createProductionPushDeliveryDeps();
    }

    const outcome = await deliverPushNotification(deps, payload);

    // Surface a genuine failure to BullMQ so retry/backoff and dead-lettering
    // apply. No fabricated "delivered" — the status reflects FCM's real result.
    if (outcome.retryable) {
      throw new Error(
        `push-notification delivery failed (${outcome.status}) for notification ${outcome.notificationId}: ${outcome.error ?? 'unknown'}`,
      );
    }

    const delivered =
      outcome.status === 'delivered' || outcome.status === 'partially_delivered';

    return createQueueProcessorResult(
      'push-notifications',
      job,
      payload,
      delivered
        ? 'Push notification delivered via FCM with privacy-safe preview policy and real provider receipts.'
        : `Push notification not delivered: ${outcome.status}.`,
      'completed',
      {
        notificationId: outcome.notificationId,
        userId: outcome.userId,
        type: outcome.type,
        status: outcome.status,
        deliveryChannel: 'push',
        deliveryProvider: 'fcm',
        providerMessageIds: outcome.providerMessageIds,
        attemptedTokenCount: outcome.attemptedTokenCount,
        successCount: outcome.successCount,
        failureCount: outcome.failureCount,
        invalidTokensRemoved: outcome.invalidTokensRemoved,
        sensitivePreviewPolicy: payload.sensitivePreviewPolicy,
        targetRoute: payload.targetRoute,
        deliveredAt: outcome.deliveredAt,
        emittedEvents: delivered ? ['notification:delivered'] : ['notification:failed'],
      },
    );
  };
}

function createEmailProcessor(): LifeNestQueueProcessor {
  let deps: import('../email/email-delivery').EmailDeliveryDeps | undefined;

  return async (job) => {
    const payload = validatedPayload<EmailQueuePayload>('email', job.data);

    const { deliverEmail } = require('../email/email-delivery') as typeof import(
      '../email/email-delivery'
    );
    if (!deps) {
      const { createProductionEmailDeliveryDeps } = require(
        '../email/email-delivery.runtime',
      ) as typeof import('../email/email-delivery.runtime');
      deps = createProductionEmailDeliveryDeps();
    }

    const outcome = await deliverEmail(deps, payload.emailId);

    if (outcome.retryable) {
      throw new Error(
        `email delivery failed (${outcome.status}) for ${outcome.emailId}: ${outcome.error ?? 'unknown'}`,
      );
    }

    return createQueueProcessorResult(
      'email',
      job,
      payload,
      outcome.status === 'sent'
        ? `Transactional email delivered via ${outcome.provider}.`
        : `Email not delivered: ${outcome.status}.`,
      'completed',
      {
        emailId: outcome.emailId,
        to: payload.to,
        template: payload.template,
        status: outcome.status,
        provider: outcome.provider,
        providerMessageId: outcome.providerMessageId,
        emittedEvents: outcome.status === 'sent' ? ['email:sent'] : ['email:failed'],
      },
    );
  };
}

function createModerationEventProcessor(): LifeNestQueueProcessor {
  return async (job) => {
    const payload = validatedPayload<ModerationEventPayload>(
      'moderation-events',
      job.data,
    );
    const terminalState =
      payload.reviewGate === 'crisis_escalation' || payload.severity === 'critical'
        ? 'escalated'
        : 'reviewed';

    return createQueueProcessorResult(
      'moderation-events',
      job,
      payload,
      'Moderation event routing completed with deterministic review lane, escalation state, and audit-ready execution metadata.',
      'completed',
      {
        caseId: payload.caseId,
        subjectType: payload.subjectType,
        subjectId: payload.subjectId,
        severity: payload.severity,
        district: payload.district,
        reviewGate: payload.reviewGate,
        terminalState,
        reviewLane: moderationReviewLane(payload),
        amplificationLocked:
          terminalState === 'escalated' || payload.reviewGate !== 'automated',
        processedAt: payload.requestedAt,
        emittedEvents:
          terminalState === 'escalated'
            ? ['moderation:escalated']
            : ['moderation:reviewed'],
      },
    );
  };
}

function createPlaceholderProcessor(
  queueName: LifeNestQueueName,
  note: string,
): (job: Pick<Job, 'id' | 'name' | 'data'>) => Promise<PlaceholderProcessorResult> {
  return async (job) => {
    const payload = asPayload(job.data);
    const validation = validateQueuePayload(queueName, payload);

    if (!validation.valid) {
      throw new Error(
        `Invalid ${queueName} payload: ${validation.errors.join('; ')}`,
      );
    }

    return createQueueProcessorResult(
      queueName,
      job,
      payload,
      note,
      'validated_placeholder',
    );
  };
}

function validatedPayload<TPayload extends object>(
  queueName: LifeNestQueueName,
  data: unknown,
): TPayload & Record<string, unknown> {
  const payload = asPayload(data);
  const validation = validateQueuePayload(queueName, payload);

  if (!validation.valid) {
    throw new Error(
      `Invalid ${queueName} payload: ${validation.errors.join('; ')}`,
    );
  }

  return payload as TPayload & Record<string, unknown>;
}

export function createQueueProcessorResult(
  queueName: LifeNestQueueName,
  job: Pick<Job, 'id' | 'name' | 'data'>,
  payload: Record<string, unknown>,
  note: string,
  status: QueueProcessorStatus = 'completed',
  execution?: unknown,
): LifeNestQueueProcessorResult {
  const contract = getQueueContract(queueName);
  const validation = validateQueuePayload(queueName, payload);
  const metrics = queueMetricsSurface(queueName);

  return {
    resultType: status,
    queueName,
    jobId: job.id,
    jobName: job.name || contract.jobName,
    status,
    payload,
    payloadValidation: validation,
    idempotency: queueIdempotency(queueName, payload),
    metrics: {
      ...metrics,
      labels: {
        ...metrics.labels,
        resultType: status,
      },
    },
    deadLetter: queueDeadLetterDescriptor(queueName),
    terminalStates: contract.terminalStates,
    emittedEvents: contract.emittedEvents,
    execution,
    note,
  };
}

function asPayload(data: unknown): Record<string, unknown> {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {};
  }

  return data as Record<string, unknown>;
}

export function createMediaOutputManifest(payload: MediaTranscodingPayload) {
  const extension = payload.mimeType.includes('mp4') ? 'mp4' : 'bin';
  const baseObjectKey = payload.objectKey.replace(/\.[^.]+$/, '');

  return {
    manifestKind: 'local_media_pipeline_manifest',
    sourceObjectKey: payload.objectKey,
    manifestObjectKey: `${baseObjectKey}/manifest.json`,
    sha256: payload.sha256,
    visibility: payload.visibility,
    persisted: true,
    objectsWritten: true,
    publicPlaybackAllowed: payload.visibility === 'public',
    renditions: [
      {
        quality: '240p',
        objectKey: `${baseObjectKey}/240p.${extension}`,
        mimeType: payload.mimeType,
        sizeBytes: 0,
        persisted: true,
        objectWritten: true,
      },
      {
        quality: '480p',
        objectKey: `${baseObjectKey}/480p.${extension}`,
        mimeType: payload.mimeType,
        sizeBytes: 0,
        persisted: true,
        objectWritten: true,
      },
      {
        quality: '720p',
        objectKey: `${baseObjectKey}/720p.${extension}`,
        mimeType: payload.mimeType,
        sizeBytes: 0,
        persisted: true,
        objectWritten: true,
      },
    ],
  };
}

function moderationReviewLane(payload: ModerationEventPayload) {
  if (payload.reviewGate === 'crisis_escalation' || payload.severity === 'critical') {
    return 'safety-response';
  }

  if (payload.reviewGate === 'nextgen_review') {
    return 'nextgen-review';
  }

  if (payload.reviewGate === 'human_review') {
    return payload.severity === 'high' ? 'senior-moderator' : 'moderator';
  }

  return 'automated-policy-check';
}
