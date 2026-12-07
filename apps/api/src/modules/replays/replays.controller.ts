import { Body, Controller, ForbiddenException, Get, Inject, NotFoundException, Optional, Param, Post, Query, forwardRef } from '@nestjs/common';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { ReplayProcessingQueue } from '../../queues/replay-processing.queue';
import { RoomService } from '../rooms/room.service';
import { ReplayService } from './replay.service';
import { ReplayProcessingWorker } from './workers/replay-processing.worker';

class SaveReplayDto {
  @IsString()
  @MaxLength(180)
  roomId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  title?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  sourceUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  sourceType?: string;

  @IsOptional()
  @IsString()
  @MaxLength(180)
  recordingId?: string;
}

@Controller('replays')
export class ReplaysController {
  constructor(
    private readonly replays: ReplayService,
    private readonly queue: ReplayProcessingQueue,
    private readonly worker: ReplayProcessingWorker,
    @Optional() @Inject(forwardRef(() => RoomService)) private readonly rooms?: RoomService,
  ) {}

  @Get()
  async list(@Query('roomId') roomId?: string, @CurrentUser() currentUser?: RequestUser) {
    this.assertSignedIn(currentUser);
    const replays = this.replays.listReplays(roomId);
    const visible = [];
    for (const replay of replays) {
      if (await this.canAccessReplay(replay, currentUser)) {
        visible.push(replay);
      }
    }
    return visible;
  }

  @Post()
  async save(@Body() body: SaveReplayDto, @CurrentUser() currentUser?: RequestUser) {
    this.assertSignedIn(currentUser);
    await this.assertParticipant(body.roomId, currentUser.id);
    return this.replays.saveReplay({
      roomId: body.roomId,
      title: body.title,
      sourceUrl: body.sourceUrl,
      sourceType: body.sourceType,
      recordingId: body.recordingId,
      actorId: currentUser.id,
    });
  }

  @Post(':id/process')
  async process(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    await this.assertReplayActor(id, currentUser);
    return this.replays.processReplay(id);
  }

  @Post(':id/archive')
  async archive(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    await this.assertReplayActor(id, currentUser);
    return this.replays.archiveReplay(id);
  }

  @Post(':id/worker-process')
  async workerProcess(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    await this.assertReplayActor(id, currentUser);
    return this.worker.processReplay(id);
  }

  @Get('jobs')
  jobs(@CurrentUser() currentUser?: RequestUser) {
    this.assertSignedIn(currentUser);
    return this.queue.listReplayJobs().filter((job) => {
      const payload = (job as { payload?: { creatorId?: string; roomId?: string } }).payload;
      return !payload?.creatorId || payload.creatorId === currentUser.id;
    });
  }

  @Get(':id')
  async getOne(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    this.assertSignedIn(currentUser);
    let replay: ReturnType<ReplayService['getReplay']>;
    try {
      replay = this.replays.getReplay(id);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new NotFoundException(`Replay ${id} was not found.`);
    }
    if (!(await this.canAccessReplay(replay, currentUser))) {
      throw new ForbiddenException('You do not have access to this replay.');
    }
    return replay;
  }

  private assertSignedIn(currentUser?: RequestUser): asserts currentUser is RequestUser {
    if (!currentUser?.id) {
      throw new ForbiddenException('Replay access requires a signed-in user.');
    }
  }

  private async assertReplayActor(replayId: string, currentUser?: RequestUser) {
    this.assertSignedIn(currentUser);
    const replay = this.replays.getReplay(replayId);
    if (!(await this.canAccessReplay(replay, currentUser))) {
      throw new ForbiddenException('You do not have access to this replay.');
    }
  }

  private async assertParticipant(roomId: string, userId: string) {
    if (!this.rooms || !(await this.rooms.hasActiveParticipant(roomId, userId))) {
      throw new ForbiddenException('You do not have access to this room replay.');
    }
  }

  private async canAccessReplay(
    replay: { creatorId?: string; roomId?: string },
    currentUser: RequestUser,
  ) {
    if (replay.creatorId && replay.creatorId === currentUser.id) {
      return true;
    }

    return Boolean(
      replay.roomId &&
        this.rooms &&
        (await this.rooms.hasActiveParticipant(replay.roomId, currentUser.id)),
    );
  }
}
