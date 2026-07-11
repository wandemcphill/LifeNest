import { Body, Controller, ForbiddenException, Get, Param, Post, Query } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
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
  list(@Query('roomId') roomId?: string, @CurrentUser() currentUser?: RequestUser) {
    return this.replays.listReplays(roomId, { currentUser });
  }

  @Post()
  save(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.replays.saveReplay(body, { currentUser });
  }

  @Post(':id/process')
  process(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    return this.replays.processReplay(id, undefined, { currentUser });
  }

  @Post(':id/archive')
  archive(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    return this.replays.archiveReplay(id, undefined, { currentUser });
  }

  @Post(':id/worker-process')
  workerProcess(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    this.assertReplayOperator(currentUser);
    return this.worker.processReplay(id);
  }

  @Get('jobs')
  jobs(@CurrentUser() currentUser?: RequestUser) {
    this.assertReplayOperator(currentUser);
    return this.queue.listReplayJobs();
  }

  // Must stay registered after the 'jobs' literal route above -- Nest
  // matches routes in declaration order, and this dynamic segment would
  // otherwise shadow it (treating "jobs" as an :id).
  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    return this.replays.getReplay(id, { currentUser });
  }

  private assertReplayOperator(currentUser?: RequestUser) {
    if (!currentUser || !canManageSecurity(currentUser.role)) {
      throw new ForbiddenException('Replay operations require security access.');
    }
  }
}
