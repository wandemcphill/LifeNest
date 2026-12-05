
import {
  MediaTranscodingPayload,
  queueDeadLetterDescriptor,
  queueIdempotency,
  queueMetricsSurface,
  validateQueuePayload,
} from '../../redis/queue-contracts';

export class TranscodingWorker {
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

  process(payload: Partial<MediaTranscodingPayload>) {
    const payloadValidation = validateQueuePayload(
      'media-transcoding',
      payload as Record<string, unknown>,
    );

    return {
      resultType: 'validated_placeholder',
      queueName: 'media-transcoding',
      status: 'validated_placeholder',
      payloadValidation,
      idempotency: payloadValidation.valid
        ? queueIdempotency('media-transcoding', payload as Record<string, unknown>)
        : undefined,
      metrics: queueMetricsSurface('media-transcoding'),
      deadLetter: queueDeadLetterDescriptor('media-transcoding'),
      outputManifest: undefined,
      note: 'Phase 2 media transcoding placeholder; no media files are read or written.',
    };
  }
}
