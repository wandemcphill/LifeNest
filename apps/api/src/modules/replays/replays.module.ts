import { Module } from '@nestjs/common';
import { ReplayProcessingQueue } from '../../queues/replay-processing.queue';
import { ReplaysController } from './replays.controller';
import { ReplayService } from './replay.service';
import { ReplayProcessingWorker } from './workers/replay-processing.worker';

@Module({
  controllers: [ReplaysController],
  providers: [ReplayService, ReplayProcessingQueue, ReplayProcessingWorker],
  exports: [ReplayService, ReplayProcessingQueue, ReplayProcessingWorker],
})
export class ReplaysModule {}
