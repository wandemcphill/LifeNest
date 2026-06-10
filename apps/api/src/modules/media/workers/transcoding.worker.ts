
import {
  createQueueProcessorResult,
} from '../../redis/queue-processors';
import {
  MediaTranscodingPayload,
  validateQueuePayload,
} from '../../redis/queue-contracts';
import { StorageService } from '../../storage/storage.service';

export class TranscodingWorker {
  constructor(private readonly storage = new StorageService()) {}

  transcode(fileId: string) {
    return {
      fileId,
      quality: [
        '240p',
        '480p',
        '720p',
      ],
    };
  }

  async process(payload: Partial<MediaTranscodingPayload>) {
    const payloadRecord = payload as Record<string, unknown>;
    const payloadValidation = validateQueuePayload('media-transcoding', payloadRecord);

    if (!payloadValidation.valid) {
      throw new Error(
        `Invalid media-transcoding payload: ${payloadValidation.errors.join('; ')}`,
      );
    }

    const completePayload = payloadRecord as MediaTranscodingPayload &
      Record<string, unknown>;

    const scanResult = await this.storage.runScan({
      assetId: completePayload.mediaId,
      objectKey: completePayload.objectKey,
    });

    if (scanResult.scan.status === 'failed') {
      return createQueueProcessorResult(
        'media-transcoding',
        {
          id: completePayload.mediaId,
          name: 'transcode-media',
          data: completePayload,
        },
        completePayload,
        'Media scan failed and the asset was quarantined with provider delete or durable tombstone enforcement.',
        'completed',
        {
          mediaId: completePayload.mediaId,
          ownerId: completePayload.ownerId,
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

    const transcodeResult = await this.storage.persistTranscodeManifest({
      assetId: scanResult.asset.id,
    });
    const pipelineStatus = transcodeResult.asset.metadata?.pipelineStatus;

    return createQueueProcessorResult(
      'media-transcoding',
      {
        id: completePayload.mediaId,
        name: 'transcode-media',
        data: completePayload,
      },
      completePayload,
      'Media scan, deterministic transcode execution, rendition object writes, and manifest persistence completed.',
      'completed',
      {
        mediaId: completePayload.mediaId,
        ownerId: completePayload.ownerId,
        status: transcodeResult.asset.status,
        pipelineStatus,
        scanStatus: transcodeResult.asset.scanStatus,
        moderationStatus: transcodeResult.asset.moderationStatus,
        outputManifest: transcodeResult.manifest,
        productionPromotionAllowed:
          transcodeResult.asset.status === 'ready' &&
          transcodeResult.manifest.publicPlaybackAllowed,
        manifestPersisted: transcodeResult.manifest.persisted,
        objectsWritten: transcodeResult.manifest.objectsWritten,
        emittedEvents:
          transcodeResult.asset.status === 'ready'
            ? ['media:scan_clean', 'media:transcoded', 'media:ready']
            : ['media:scan_clean', 'media:transcoded', 'media:manifest_ready'],
      },
    );
  }
}
