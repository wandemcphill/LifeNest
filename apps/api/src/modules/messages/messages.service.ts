import { randomUUID } from 'crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  DIRECT_MESSAGE_BODY_LIMIT,
  DIRECT_MESSAGE_PARTICIPANT_LIMIT,
  DIRECT_MESSAGE_STORE,
  type DirectMessageStore,
  type StoredDirectMessage,
  type StoredDirectMessageThread,
  compareMessageSequences,
  directMessageParticipantKey,
} from './messages.store';

export interface DirectMessageDto {
  id: string;
  threadId: string;
  senderId: string;
  body: string;
  /** Decimal string so BigInt sequences serialize safely at the API boundary. */
  sequence: string;
  createdAt: string;
}

export interface DirectMessageInboxDto {
  threads: Array<{
    id: string;
    participants: Array<{ userId: string }>;
    lastMessage: DirectMessageDto | null;
    unreadCount: number;
    createdAt: string;
    updatedAt: string;
  }>;
}

export interface DirectMessageThreadDetailDto {
  id: string;
  participants: Array<{ userId: string }>;
  messages: DirectMessageDto[];
  unreadCount: number;
  lastReadAt: string | null;
  lastReadSequence: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OpenDirectMessageThreadDto {
  participantIds?: string[];
  recipientId?: string;
  body?: string;
}

export interface SendDirectMessageDto {
  body?: string;
}

export interface DirectMessageActor {
  id?: string | null;
}

@Injectable()
export class DirectMessagesService {
  constructor(@Inject(DIRECT_MESSAGE_STORE) private readonly store: DirectMessageStore) {}

  async listInbox(actor?: DirectMessageActor | null): Promise<DirectMessageInboxDto> {
    const actorId = this.requireActor(actor);
    const threads = (await this.store.listForUser(actorId))
      .filter((thread) => thread.participantIds.includes(actorId))
      .sort(compareThreadsDescending);

    return {
      threads: threads.map((thread) => ({
        id: thread.id,
        participants: toParticipants(thread.participantIds),
        lastMessage: toMessageDto(latestMessage(thread.messages)),
        unreadCount:
          typeof thread.unreadCountForViewer === 'number'
            ? thread.unreadCountForViewer
            : unreadCountForActor(thread, actorId),
        createdAt: thread.createdAt,
        updatedAt: thread.updatedAt,
      })),
    };
  }

  async unreadTotal(actor?: DirectMessageActor | null): Promise<{ unread: number }> {
    const inbox = await this.listInbox(actor);
    return {
      unread: inbox.threads.reduce((sum, thread) => sum + Math.max(0, thread.unreadCount || 0), 0),
    };
  }

  async getThread(
    actor: DirectMessageActor | null | undefined,
    threadId: string,
  ): Promise<DirectMessageThreadDetailDto> {
    const actorId = this.requireActor(actor);
    const thread = await this.requireParticipantThread(actorId, threadId);

    return toThreadDetail(thread, actorId);
  }

  async markRead(
    actor: DirectMessageActor | null | undefined,
    threadId: string,
  ): Promise<DirectMessageThreadDetailDto> {
    const actorId = this.requireActor(actor);
    const thread = await this.requireParticipantThread(actorId, threadId);
    const latest = latestMessage(thread.messages);
    const nowMs = Date.now();
    const latestMs = latest ? new Date(latest.createdAt).getTime() : Number.NaN;
    const readAt = new Date(
      Number.isFinite(latestMs) ? Math.max(nowMs, latestMs) : nowMs,
    ).toISOString();
    const lastReadSequence = latest?.sequence ?? '0';
    if (!this.store.markRead) {
      throw new BadRequestException('Direct message read receipts are unavailable.');
    }
    await this.store.markRead(thread.id, actorId, readAt, lastReadSequence);
    const refreshed = await this.requireParticipantThread(actorId, thread.id);
    return toThreadDetail(refreshed, actorId);
  }

  async openThread(
    actor: DirectMessageActor | null | undefined,
    input: OpenDirectMessageThreadDto = {},
  ): Promise<DirectMessageThreadDetailDto> {
    const actorId = this.requireActor(actor);
    const participantIds = this.participantIds(input, actorId);
    const participantKey = directMessageParticipantKey(participantIds);
    const body = this.optionalBody(input.body);
    const thread = await this.reuseOrCreate(participantIds, participantKey);

    if (body) {
      const draft = this.newMessageDraft(thread.id, actorId, body);
      await this.store.addMessage(thread.id, draft);
    }

    return this.getThread({ id: actorId }, thread.id);
  }

  async sendMessage(
    actor: DirectMessageActor | null | undefined,
    threadId: string,
    input: SendDirectMessageDto = {},
  ): Promise<DirectMessageDto> {
    const actorId = this.requireActor(actor);
    const thread = await this.requireParticipantThread(actorId, threadId);
    const body = this.requiredBody(input.body);
    const draft = this.newMessageDraft(thread.id, actorId, body);
    const stored = await this.store.addMessage(thread.id, draft);
    const sent = toMessageDto(stored);
    if (!sent) {
      throw new BadRequestException('A direct message needs text.');
    }

    return sent;
  }

  private async reuseOrCreate(
    participantIds: string[],
    participantKey: string,
  ): Promise<StoredDirectMessageThread> {
    const existing = await this.store.findByParticipantKey(participantKey);
    if (existing) {
      return existing;
    }

    const now = new Date().toISOString();
    const draft: StoredDirectMessageThread = {
      id: randomUUID(),
      participantKey,
      participantIds: [...participantIds].sort(),
      messages: [],
      createdAt: now,
      updatedAt: now,
    };

    try {
      return await this.store.createThread(draft);
    } catch (error) {
      const raced = await this.store.findByParticipantKey(participantKey);
      if (raced) {
        return raced;
      }

      throw error;
    }
  }

  private async requireParticipantThread(
    actorId: string,
    threadId: string,
  ): Promise<StoredDirectMessageThread> {
    const id = `${threadId || ''}`.trim();
    if (!id) {
      throw new NotFoundException('Direct message thread was not found.');
    }

    const thread = await this.store.findById(id, actorId);
    if (!thread || !thread.participantIds.includes(actorId)) {
      throw new NotFoundException('Direct message thread was not found.');
    }

    return thread;
  }

  private requireActor(actor?: DirectMessageActor | null): string {
    const id = `${actor?.id || ''}`.trim();
    if (!id) {
      throw new UnauthorizedException('Direct messages require a signed-in user.');
    }

    return id;
  }

  private participantIds(input: OpenDirectMessageThreadDto, actorId: string): string[] {
    const raw = [
      ...(Array.isArray(input.participantIds) ? input.participantIds : []),
      input.recipientId,
    ];
    const ids = new Set<string>([actorId]);

    for (const value of raw) {
      const id = `${value || ''}`.trim();
      if (id) {
        ids.add(id);
      }
    }

    if (ids.size < 2) {
      throw new BadRequestException('A direct message needs another participant.');
    }

    if (ids.size > DIRECT_MESSAGE_PARTICIPANT_LIMIT) {
      throw new BadRequestException('A direct message thread can include at most 8 participants.');
    }

    return [...ids];
  }

  private optionalBody(value: unknown): string | undefined {
    const body = `${value ?? ''}`.trim();
    if (!body) {
      return undefined;
    }

    return this.boundedBody(body);
  }

  private requiredBody(value: unknown): string {
    const body = `${value ?? ''}`.trim();
    if (!body) {
      throw new BadRequestException('A direct message needs text.');
    }

    return this.boundedBody(body);
  }

  private boundedBody(body: string): string {
    if (body.length > DIRECT_MESSAGE_BODY_LIMIT) {
      throw new BadRequestException('A direct message is too long.');
    }

    return body;
  }

  private newMessageDraft(
    threadId: string,
    senderId: string,
    body: string,
  ): StoredDirectMessage {
    // Sequence is allocated authoritatively by the store/repository.
    return {
      id: randomUUID(),
      threadId,
      senderId,
      body,
      sequence: '0',
      createdAt: new Date().toISOString(),
    };
  }
}

function toParticipants(userIds: readonly string[]) {
  return [...userIds].sort().map((userId) => ({ userId }));
}

function toMessageDto(message: StoredDirectMessage | null): DirectMessageDto | null {
  if (!message) {
    return null;
  }

  return {
    id: message.id,
    threadId: message.threadId,
    senderId: message.senderId,
    body: message.body,
    sequence: message.sequence,
    createdAt: message.createdAt,
  };
}

function latestMessage(messages: readonly StoredDirectMessage[]): StoredDirectMessage | null {
  if (messages.length === 0) {
    return null;
  }

  return [...messages].sort(compareMessagesAscending).at(-1) ?? null;
}

function toThreadDetail(
  thread: StoredDirectMessageThread,
  actorId: string,
): DirectMessageThreadDetailDto {
  const lastReadAt = thread.lastReadAtByUserId?.[actorId] || null;
  const lastReadSequence = thread.lastReadSequenceByUserId?.[actorId] || null;
  return {
    id: thread.id,
    participants: toParticipants(thread.participantIds),
    messages: [...thread.messages].sort(compareMessagesAscending).map((message) => toMessageDto(message)!),
    unreadCount:
      typeof thread.unreadCountForViewer === 'number'
        ? thread.unreadCountForViewer
        : unreadCountForActor(thread, actorId),
    lastReadAt: typeof lastReadAt === 'string' ? lastReadAt : null,
    lastReadSequence: typeof lastReadSequence === 'string' ? lastReadSequence : null,
    createdAt: thread.createdAt,
    updatedAt: thread.updatedAt,
  };
}

function unreadCountForActor(thread: StoredDirectMessageThread, actorId: string): number {
  const rawCursor = thread.lastReadSequenceByUserId?.[actorId];
  const cursor = typeof rawCursor === 'string' && /^\d+$/.test(rawCursor.trim()) ? rawCursor.trim() : null;
  return thread.messages.filter((message) => {
    if (message.senderId === actorId) {
      return false;
    }
    if (!cursor) {
      return true;
    }
    return compareMessageSequences(message.sequence, cursor) > 0;
  }).length;
}

function compareThreadsDescending(left: StoredDirectMessageThread, right: StoredDirectMessageThread): number {
  const byTime = right.updatedAt.localeCompare(left.updatedAt);
  if (byTime !== 0) {
    return byTime;
  }

  return right.id.localeCompare(left.id);
}

function compareMessagesAscending(left: StoredDirectMessage, right: StoredDirectMessage): number {
  const bySequence = compareMessageSequences(left.sequence, right.sequence);
  if (bySequence !== 0) {
    return bySequence;
  }

  const byTime = left.createdAt.localeCompare(right.createdAt);
  if (byTime !== 0) {
    return byTime;
  }

  return left.id.localeCompare(right.id);
}
