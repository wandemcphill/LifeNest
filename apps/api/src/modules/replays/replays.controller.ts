import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ReplayProcessingQueue } from '../../queues/replay-processing.queue';
import { ReplayService } from './replay.service';
import { ReplayProcessingWorker } from './workers/replay-processing.worker';

@Controller('replays')
export class ReplaysController {
  constructor(
    private readonly replays: ReplayService,
    private readonly queue: ReplayProcessingQueue,
    private readonly worker: ReplayProcessingWorker,
  ) {}

  @Get()
  list(@Query('roomId') roomId?: string) {
    return this.replays.listReplays(roomId);
  }

  @Post()
  save(@Body() body: any) {
    return this.replays.saveReplay(body);
  }

  @Post(':id/process')
  process(@Param('id') id: string) {
    return this.replays.processReplay(id);
  }

  @Post(':id/archive')
  archive(@Param('id') id: string) {
    return this.replays.archiveReplay(id);
  }

  @Post(':id/worker-process')
  workerProcess(@Param('id') id: string) {
    return this.worker.processReplay(id);
  }

  @Get('jobs')
  jobs() {
    return this.queue.listReplayJobs();
  }
}
