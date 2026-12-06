export const DIRECT_MESSAGE_STORE = Symbol('DIRECT_MESSAGE_STORE');

export const DIRECT_MESSAGE_BODY_LIMIT = 4000;
export const DIRECT_MESSAGE_PARTICIPANT_LIMIT = 8;
export const DIRECT_MESSAGE_THREAD_LIMIT = 50;
export const DIRECT_MESSAGE_HISTORY_LIMIT = 100;

const PARTICIPANT_SEPARATOR = '\u001f';

export interface StoredDirectMessage {
  id: string;
  threadId: string;
  senderId: string;
  body: string;
  /** Per-thread monotonic sequence serialized as a decimal string for BigInt safety. */
  sequence: string;
  createdAt: string;
}

export interface StoredDirectMessageThread {
  id: string;
  participantKey: string;
  participantIds: string[];
  /** ISO last-read timestamps keyed by userId when known. */
  lastReadAtByUserId?: Readonly<Record<string, string | null | undefined>>;
  /** Monotonic read cursors keyed by userId when known. */
  lastReadSequenceByUserId?: Readonly<Record<string, string | null | undefined>>;
  /**
   * When list/detail queries only hydrate a message window, repositories may
   * attach a precomputed unread count for a specific viewer.
   */
  unreadCountForViewer?: number;
  messages: StoredDirectMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface DirectMessageStore {
  listForUser(userId: string): Promise<StoredDirectMessageThread[]>;
  findById(threadId: string, viewerId?: string): Promise<StoredDirectMessageThread | undefined>;
  findByParticipantKey(participantKey: string): Promise<StoredDirectMessageThread | undefined>;
  createThread(thread: StoredDirectMessageThread): Promise<StoredDirectMessageThread>;
  addMessage(threadId: string, message: StoredDirectMessage): Promise<StoredDirectMessage>;
  markRead?(threadId: string, userId: string, readAt: string, lastReadSequence: string): Promise<void>;
}

export function directMessageParticipantKey(userIds: readonly string[]): string {
  return [...userIds].sort().join(PARTICIPANT_SEPARATOR);
}

export function toIsoTimestamp(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }

  const text = `${value ?? ''}`.trim();
  const parsed = new Date(text);
  if (!text || Number.isNaN(parsed.getTime())) {
    throw new Error('Direct message timestamp is missing.');
  }

  return parsed.toISOString();
}

export function serializeMessageSequence(value: unknown): string {
  if (typeof value === 'bigint') {
    return value.toString(10);
  }
  if (typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value) && value >= 0) {
    return String(value);
  }
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) {
    return value.trim();
  }
  throw new Error('Direct message sequence is missing.');
}

export function compareMessageSequences(left: string, right: string): number {
  const leftValue = BigInt(left);
  const rightValue = BigInt(right);
  if (leftValue === rightValue) {
    return 0;
  }
  return leftValue < rightValue ? -1 : 1;
}
