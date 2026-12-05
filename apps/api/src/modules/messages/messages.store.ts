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
  createdAt: string;
}

export interface StoredDirectMessageThread {
  id: string;
  participantKey: string;
  participantIds: string[];
  /** ISO last-read timestamps keyed by userId when known. */
  lastReadAtByUserId?: Readonly<Record<string, string | null | undefined>>;
  /**
   * When list queries only hydrate the latest message, repositories may
   * attach a precomputed unread count for a specific viewer.
   */
  unreadCountForViewer?: number;
  messages: StoredDirectMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface DirectMessageStore {
  listForUser(userId: string): Promise<StoredDirectMessageThread[]>;
  findById(threadId: string): Promise<StoredDirectMessageThread | undefined>;
  findByParticipantKey(participantKey: string): Promise<StoredDirectMessageThread | undefined>;
  createThread(thread: StoredDirectMessageThread): Promise<StoredDirectMessageThread>;
  addMessage(threadId: string, message: StoredDirectMessage): Promise<void>;
  markRead?(threadId: string, userId: string, readAt: string): Promise<void>;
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
