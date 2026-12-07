import { Injectable } from '@nestjs/common';
import { ReplayProcessingQueue } from '../../../queues/replay-processing.queue';

@Injectable()
export class ReplayProcessingWorker {
  constructor(private readonly replayQueue: ReplayProcessingQueue) {}

  processReplay(replayId: string) {
    const existingJob = this.replayQueue.findJobByReplayId(replayId);
    const job =
      existingJob ||
      this.replayQueue.addReplayJob(replayId, {
        source: 'worker',
      });

    this.replayQueue.startReplayJob(job.id);
    const sourceUrl = `${(job.payload as { sourceUrl?: string } | undefined)?.sourceUrl || ''}`.trim();
    const playable = Boolean(sourceUrl) && !sourceUrl.toLowerCase().startsWith('local://');

    return this.replayQueue.completeReplayJob(job.id, {
      qualities: playable ? ['240p', '480p', '720p'] : [],
      playback: playable ? 'ready' : 'unavailable',
      worker: 'vively-replay-worker',
    });
  }
}
