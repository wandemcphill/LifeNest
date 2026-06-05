import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { REPLAY_EVENTS } from '../modules/replays/replay.events';

export type ReplayJobStatus = 'queued' | 'processing' | 'ready' | 'failed';

export interface ReplayJob {
  id: string;
  replayId: string;
  status: ReplayJobStatus;
  attempts: number;
  maxAttempts: number;
  idempotencyKey: string;
  payload: Record<string, any>;
  events: string[];
  createdAt: string;
  updatedAt: string;
  error?: string;
  deadLetter?: boolean;
}

const BASE_TIME_MS = Date.UTC(2026, 0, 1, 2, 0, 0);
const MAX_REPLAY_ATTEMPTS = 3;
const terminalStatuses = new Set<ReplayJobStatus>(['ready', 'failed']);
const allowedTransitions: Record<ReplayJobStatus, ReplayJobStatus[]> = {
  queued: ['processing', 'failed'],
  processing: ['ready', 'failed'],
  ready: [],
  failed: [],
};

function pad(value: number) {
  return value.toString().padStart(3, '0');
}

function timestamp(sequence: number) {
  return new Date(BASE_TIME_MS + sequence * 1000).toISOString();
}

@Injectable()
export class ReplayProcessingQueue {
  private static readonly jobs = new Map<string, ReplayJob>();
  private static jobSequence = 0;
  private static timeSequence = 0;

  addReplayJob(replayId: string, payload: Record<string, any> = {}) {
    if (!replayId) {
      throw new BadRequestException('replayId is required.');
    }

    const idempotencyKey = this.replayIdempotencyKey(replayId);
    const existingJob = Array.from(ReplayProcessingQueue.jobs.values()).find(
      (item) => item.idempotencyKey === idempotencyKey,
    );

    if (existingJob) {
      return this.toJobResponse(existingJob);
    }

    const job: ReplayJob = {
      id: `replay-job-${pad(++ReplayProcessingQueue.jobSequence)}`,
      replayId,
      status: 'queued',
      attempts: 0,
      maxAttempts: MAX_REPLAY_ATTEMPTS,
      idempotencyKey,
      payload,
      events: [REPLAY_EVENTS.JOB_QUEUED],
      createdAt: timestamp(++ReplayProcessingQueue.timeSequence),
      updatedAt: timestamp(ReplayProcessingQueue.timeSequence),
    };

    ReplayProcessingQueue.jobs.set(job.id, job);

    return this.toJobResponse(job);
  }

  listReplayJobs() {
    return Array.from(ReplayProcessingQueue.jobs.values()).map((job) =>
      this.toJobResponse(job),
    );
  }

  getReplayJob(jobId: string) {
    return this.toJobResponse(this.requireJob(jobId));
  }

  findJobByReplayId(replayId: string) {
    const job = Array.from(ReplayProcessingQueue.jobs.values()).find(
      (item) => item.replayId === replayId,
    );

    return job ? this.toJobResponse(job) : undefined;
  }

  startReplayJob(jobId: string) {
    const job = this.requireJob(jobId);
    this.assertTransition(job, 'processing');
    if (job.attempts >= MAX_REPLAY_ATTEMPTS) {
      job.deadLetter = true;
      throw new BadRequestException(`Replay job ${jobId} exceeded the maximum attempts.`);
    }

    job.status = 'processing';
    job.attempts += 1;
    job.events.push(REPLAY_EVENTS.JOB_PROCESSING);
    job.updatedAt = timestamp(++ReplayProcessingQueue.timeSequence);

    return this.toJobResponse(job);
  }

  completeReplayJob(jobId: string, payload: Record<string, any> = {}) {
    const job = this.requireJob(jobId);
    this.assertTransition(job, 'ready');
    job.status = 'ready';
    job.payload = {
      ...job.payload,
      ...payload,
    };
    job.events.push(REPLAY_EVENTS.READY);
    job.updatedAt = timestamp(++ReplayProcessingQueue.timeSequence);

    return this.toJobResponse(job);
  }

  failReplayJob(jobId: string, error: string) {
    const job = this.requireJob(jobId);
    this.assertTransition(job, 'failed');
    job.status = 'failed';
    job.error = error;
    job.deadLetter = job.attempts >= MAX_REPLAY_ATTEMPTS;
    job.events.push(REPLAY_EVENTS.JOB_FAILED);
    job.updatedAt = timestamp(++ReplayProcessingQueue.timeSequence);

    return this.toJobResponse(job);
  }

  private requireJob(jobId: string) {
    const job = ReplayProcessingQueue.jobs.get(jobId);

    if (!job) {
      throw new NotFoundException(`Replay job ${jobId} was not found.`);
    }

    return job;
  }

  private assertTransition(job: ReplayJob, nextStatus: ReplayJobStatus) {
    if (terminalStatuses.has(job.status)) {
      throw new BadRequestException(`Replay job ${job.id} is already terminal.`);
    }

    if (!allowedTransitions[job.status].includes(nextStatus)) {
      throw new BadRequestException(`Replay job ${job.id} cannot move from ${job.status} to ${nextStatus}.`);
    }
  }

  private replayIdempotencyKey(replayId: string) {
    return `replay:${replayId}`;
  }

  private toJobResponse(job: ReplayJob) {
    return {
      ...job,
      payload: {
        ...job.payload,
      },
      events: [...job.events],
    };
  }
}
