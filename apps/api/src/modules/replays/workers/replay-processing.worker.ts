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

    return this.replayQueue.completeReplayJob(job.id, {
      qualities: ['240p', '480p', '720p'],
      worker: 'vively-replay-worker',
    });
  }
}
