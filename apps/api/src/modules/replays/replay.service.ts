import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ReplayProcessingQueue } from '../../queues/replay-processing.queue';
import {
  LEGACY_REPLAY_READY_EVENT,
  REPLAY_EVENTS,
  REPLAY_READY_EVENT,
} from './replay.events';

type ReplayStatus = 'queued' | 'processing' | 'ready' | 'archived' | 'failed' | 'unavailable';

function hasPlayableSource(value?: string) {
  const url = `${value || ''}`.trim();
  return Boolean(url) && !url.toLowerCase().startsWith('local://');
}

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

  listReplays(roomId?: string) {
    return Array.from(this.replays.values())
      .filter((replay) => !roomId || replay.roomId === roomId)
      .map((replay) => this.toReplayResponse(replay));
  }

  getReplay(replayId: string) {
    return this.toReplayResponse(this.requireReplay(replayId));
  }

  saveReplay(data: any = {}) {
    const roomId = `${data.roomId || ''}`.trim();
    const creatorId = `${data.actorId || data.creatorId || ''}`.trim();
    if (!roomId) {
      throw new BadRequestException('roomId is required.');
    }
    if (!creatorId) {
      throw new BadRequestException('Replay creator is required.');
    }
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

  processReplay(replayId: string, roomId?: string) {
    const replay = this.requireReplay(replayId, roomId);

    this.replayQueue.startReplayJob(replay.jobId);
    replay.status = 'processing';
    replay.updatedAt = timestamp(++this.timeSequence);

    if (!hasPlayableSource(replay.sourceUrl)) {
      this.replayQueue.completeReplayJob(replay.jobId, {
        qualities: [],
        roomId: replay.roomId,
        sourceType: replay.sourceType,
        recordingId: replay.recordingId,
        playback: 'unavailable',
      });
      replay.status = 'unavailable';
      replay.qualities = [];
      replay.updatedAt = timestamp(++this.timeSequence);
      return this.toReplayResponse(replay);
    }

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

  archiveReplay(replayId?: string, roomId?: string) {
    const replay = replayId
      ? this.requireReplay(replayId, roomId)
      : this.getLatestReplayOrCreate();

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
      actorId: 'creator-vively-001',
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
