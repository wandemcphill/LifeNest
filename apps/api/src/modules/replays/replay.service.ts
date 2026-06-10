import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { canManageSecurity } from '../../common/auth/roles';
import { ReplayProcessingQueue } from '../../queues/replay-processing.queue';
import {
  LEGACY_REPLAY_READY_EVENT,
  REPLAY_EVENTS,
  REPLAY_READY_EVENT,
} from './replay.events';

type ReplayStatus = 'queued' | 'processing' | 'ready' | 'archived' | 'failed';

interface ReplayRecord {
  id: string;
  roomId: string;
  creatorId: string;
  title: string;
  status: ReplayStatus;
  jobId: string;
  qualities: string[];
  sourceUrl?: string;
  sourceType?: string;
  recordingId?: string;
  durationSeconds?: number;
  event?: string;
  platform: 'LifeNest';
  createdAt: string;
  updatedAt: string;
  readyAt?: string;
  archivedAt?: string;
}

interface ReplayAccessContext {
  readonly currentUser?: {
    readonly id?: string;
    readonly role?: string;
  };
  readonly actorId?: string;
  readonly userId?: string;
  readonly creatorId?: string;
  readonly actorRole?: string;
  readonly role?: string;
  readonly trustedRoomAccess?: boolean;
}

const BASE_TIME_MS = Date.UTC(2026, 0, 1, 3, 0, 0);
const TIP_PROVIDERS = ['korapay', 'paystack'] as const;

function pad(value: number) {
  return value.toString().padStart(3, '0');
}

function timestamp(sequence: number) {
  return new Date(BASE_TIME_MS + sequence * 1000).toISOString();
}

@Injectable()
export class ReplayService {
  private readonly replays = new Map<string, ReplayRecord>();
  private replaySequence = 0;
  private timeSequence = 0;

  constructor(private readonly replayQueue: ReplayProcessingQueue) {}

  listReplays(roomId?: string, actor?: ReplayAccessContext) {
    this.assertReplayCollectionAccess(roomId, actor);
    return Array.from(this.replays.values())
      .filter((replay) => !roomId || replay.roomId === roomId)
      .filter((replay) => this.canAccessReplay(replay, actor, roomId))
      .map((replay) => this.toReplayResponse(replay));
  }

  getReplay(replayId: string, actor?: ReplayAccessContext) {
    const replay = this.requireReplay(replayId);
    this.assertReplayAccess(replay, actor);
    return this.toReplayResponse(replay);
  }

  saveReplay(data: any = {}, actor?: ReplayAccessContext) {
    this.assertReplayWriteAccess(data.roomId, actor);
    const roomId = data.roomId || 'room-001';
    const creatorId = this.actorId(actor) || data.creatorId || 'creator-vively-001';
    const replayId = `replay-${pad(++this.replaySequence)}`;
    const createdAt = timestamp(++this.timeSequence);
    const job = this.replayQueue.addReplayJob(replayId, {
      roomId,
      creatorId,
      sourceType: data.sourceType || (data.recordingId ? 'local_recording' : 'upload'),
      recordingId: data.recordingId,
      sourceUrl: data.sourceUrl,
    });

    const replay: ReplayRecord = {
      id: replayId,
      roomId,
      creatorId,
      title: data.title || `LifeNest Replay ${pad(this.replaySequence)}`,
      status: 'queued',
      jobId: job.id,
      qualities: [],
      sourceUrl: data.sourceUrl,
      sourceType: data.sourceType || (data.recordingId ? 'local_recording' : 'upload'),
      recordingId: data.recordingId,
      durationSeconds: data.durationSeconds,
      platform: 'LifeNest',
      createdAt,
      updatedAt: createdAt,
    };

    this.replays.set(replay.id, replay);

    return this.toReplayResponse(replay);
  }

  processReplay(replayId: string, roomId?: string, actor?: ReplayAccessContext) {
    const replay = this.requireReplay(replayId, roomId);
    this.assertReplayAccess(replay, actor, roomId);

    this.replayQueue.startReplayJob(replay.jobId);
    replay.status = 'processing';
    replay.updatedAt = timestamp(++this.timeSequence);

    const job = this.replayQueue.completeReplayJob(replay.jobId, {
      qualities: ['240p', '480p', '720p'],
      roomId: replay.roomId,
      sourceType: replay.sourceType,
      recordingId: replay.recordingId,
    });

    replay.status = 'ready';
    replay.qualities = job.payload.qualities || ['240p', '480p', '720p'];
    replay.event = REPLAY_READY_EVENT;
    replay.readyAt = timestamp(++this.timeSequence);
    replay.updatedAt = replay.readyAt;

    return this.toReplayResponse(replay);
  }

  failReplay(replayId: string, error = 'Replay processing failed.') {
    const replay = this.requireReplay(replayId);
    this.replayQueue.failReplayJob(replay.jobId, error);
    replay.status = 'failed';
    replay.updatedAt = timestamp(++this.timeSequence);

    return this.toReplayResponse(replay);
  }

  archiveReplay(replayId?: string, roomId?: string, actor?: ReplayAccessContext) {
    const replay = replayId
      ? this.requireReplay(replayId, roomId)
      : this.getLatestReplayOrCreate();
    this.assertReplayAccess(replay, actor, roomId);

    replay.status = 'archived';
    replay.event = REPLAY_EVENTS.ARCHIVED;
    replay.archivedAt = timestamp(++this.timeSequence);
    replay.updatedAt = replay.archivedAt;

    return this.toReplayResponse(replay);
  }

  private getLatestReplayOrCreate() {
    const allReplays = Array.from(this.replays.values());
    const latest = allReplays[allReplays.length - 1];

    if (latest) {
      return latest;
    }

    const saved = this.saveReplay({
      roomId: 'room-001',
      creatorId: 'creator-vively-001',
      title: 'LifeNest Replay 001',
    });

    return this.requireReplay(saved.id);
  }

  private requireReplay(replayId: string, roomId?: string) {
    const replay = this.replays.get(replayId);

    if (!replay || (roomId && replay.roomId !== roomId)) {
      throw new NotFoundException(`Replay ${replayId} was not found.`);
    }

    return replay;
  }

  private assertReplayCollectionAccess(roomId?: string, actor?: ReplayAccessContext) {
    if (!actor) {
      return;
    }

    if (canManageSecurity(this.actorRole(actor))) {
      return;
    }

    if (roomId && actor.trustedRoomAccess) {
      return;
    }

    if (!this.actorId(actor)) {
      throw new ForbiddenException('Replay access requires a signed-in room participant.');
    }
  }

  private assertReplayWriteAccess(roomId?: string, actor?: ReplayAccessContext) {
    if (!actor) {
      return;
    }

    if (canManageSecurity(this.actorRole(actor))) {
      return;
    }

    if (roomId && actor.trustedRoomAccess && this.actorId(actor)) {
      return;
    }

    throw new ForbiddenException('Replay writes require room participant access.');
  }

  private assertReplayAccess(
    replay: ReplayRecord,
    actor?: ReplayAccessContext,
    roomId?: string,
  ) {
    if (this.canAccessReplay(replay, actor, roomId)) {
      return;
    }

    throw new ForbiddenException('You do not have access to this replay.');
  }

  private canAccessReplay(
    replay: ReplayRecord,
    actor?: ReplayAccessContext,
    roomId?: string,
  ) {
    if (!actor) {
      return true;
    }

    if (canManageSecurity(this.actorRole(actor))) {
      return true;
    }

    if (roomId && actor.trustedRoomAccess && replay.roomId === roomId) {
      return true;
    }

    const actorId = this.actorId(actor);
    return Boolean(actorId && replay.creatorId === actorId);
  }

  private actorId(actor?: ReplayAccessContext) {
    return `${actor?.currentUser?.id || actor?.actorId || actor?.userId || actor?.creatorId || ''}`.trim();
  }

  private actorRole(actor?: ReplayAccessContext) {
    return actor?.currentUser?.role || actor?.actorRole || actor?.role;
  }

  private toReplayResponse(replay: ReplayRecord) {
    return {
      ...replay,
      qualities: [...replay.qualities],
      replayReadyEvent: REPLAY_READY_EVENT,
      legacyReplayReadyEvent: LEGACY_REPLAY_READY_EVENT,
      tipping: {
        label: 'Tips',
        action: 'Tipping',
        providers: TIP_PROVIDERS,
      },
    };
  }
}
