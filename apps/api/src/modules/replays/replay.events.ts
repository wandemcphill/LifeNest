export const REPLAY_READY_EVENT = 'replay:ready';
export const LEGACY_REPLAY_READY_EVENT = 'replay.ready';

export const REPLAY_EVENTS = {
  JOB_QUEUED: 'replay.job.queued',
  JOB_PROCESSING: 'replay.job.processing',
  READY: REPLAY_READY_EVENT,
  JOB_FAILED: 'replay.job.failed',
  ARCHIVED: 'replay.archived',
} as const;
