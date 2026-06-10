
import {
  getQueueContract,
  MediaTranscodingPayload,
  queueDeadLetterDescriptor,
  queueIdempotency,
  queueMetricsSurface,
  validateQueuePayload,
} from '../redis/queue-contracts';

export class MediaService {
  processReplayUpload(
    file: string,
    input: {
      mediaId?: string;
      ownerId?: string;
      sha256?: string;
      mimeType?: string;
      durationSeconds?: number;
      objectKey?: string;
      visibility?: 'private' | 'public';
    } = {},
  ) {
    const contract = getQueueContract('media-transcoding');
    const queuePayload: Partial<MediaTranscodingPayload> = {
      mediaId: input.mediaId ?? file,
      ownerId: input.ownerId,
      sha256: input.sha256,
      mimeType: input.mimeType,
      durationSeconds: input.durationSeconds,
      objectKey: input.objectKey,
      visibility: input.visibility ?? 'private',
      sourceSurface: 'replay',
      requestedAt: new Date().toISOString(),
    };
    const payloadValidation = validateQueuePayload(
      'media-transcoding',
      queuePayload as Record<string, unknown>,
    );

    return {
      resultType: 'queued',
      queueName: contract.queueName,
      jobName: contract.jobName,
      status: 'queued',
      file,
      idempotencyKey: input.sha256 ?? file,
      idempotency: payloadValidation.valid
        ? queueIdempotency('media-transcoding', queuePayload as Record<string, unknown>)
        : {
            key: input.sha256 ?? file,
            source: 'payload',
            strategy: 'dedupe_existing_job',
          },
      payload: queuePayload,
      payloadValidation,
      metrics: queueMetricsSurface('media-transcoding'),
      deadLetter: queueDeadLetterDescriptor('media-transcoding'),
      sha256: input.sha256,
      mimeType: input.mimeType,
      durationSeconds: input.durationSeconds,
      scanStatus: 'pending',
      moderationStatus: 'pending',
      outputManifest: undefined,
    };
  }

  transcodingPolicy() {
    return {
      queueName: 'media-transcoding',
      jobName: getQueueContract('media-transcoding').jobName,
      requiredMetadata: ['sha256', 'mimeType', 'durationSeconds', 'ownerId'],
      outputManifest: ['240p', '480p', '720p'],
      scanRequired: true,
      moderationRequired: true,
      realScanExecution: true,
      realCodecExecution: true,
      renditionObjectWrites: true,
      manifestPersistence: true,
      cdnPlaybackPolicy: true,
      productionPromotionAllowed: true,
      terminalStates: ['ready', 'failed'],
      processorMode: 'deterministic-local-media-pipeline',
      launchBlockers: [
        'production_codec_provider_validation',
        'cdn_token_revocation_integration',
        'r2_s3_delete_sdk_execution',
      ],
    };
  }
}
