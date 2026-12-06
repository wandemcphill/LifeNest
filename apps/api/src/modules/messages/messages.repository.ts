import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  DIRECT_MESSAGE_HISTORY_LIMIT,
  DIRECT_MESSAGE_THREAD_LIMIT,
  type DirectMessageStore,
  type StoredDirectMessage,
  type StoredDirectMessageThread,
  serializeMessageSequence,
  toIsoTimestamp,
} from './messages.store';

const threadInclude = {
  participants: true,
  messages: {
    orderBy: [{ sequence: 'desc' as const }, { createdAt: 'desc' as const }, { id: 'desc' as const }],
    take: DIRECT_MESSAGE_HISTORY_LIMIT,
  },
};

@Injectable()
export class DirectMessageRepository implements DirectMessageStore {
  constructor(private readonly prisma: PrismaService) {}

  async listForUser(userId: string): Promise<StoredDirectMessageThread[]> {
    const rows = await this.prisma.directMessageThread.findMany({
      where: {
        participants: {
          some: { userId },
        },
      },
      include: {
        participants: true,
        messages: {
          orderBy: [{ sequence: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
        },
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: DIRECT_MESSAGE_THREAD_LIMIT,
    });

    const mapped = [];
    for (const row of rows) {
      const thread = this.mapThread(row);
      mapped.push({
        ...thread,
        unreadCountForViewer: await this.countUnread(thread.id, userId, row.participants),
      });
    }
    return mapped;
  }

  async findById(threadId: string, viewerId?: string): Promise<StoredDirectMessageThread | undefined> {
    const row = await this.prisma.directMessageThread.findUnique({
      where: { id: threadId },
      include: threadInclude,
    });

    if (!row) {
      return undefined;
    }

    const thread = this.mapThread(row);
    if (!viewerId) {
      return thread;
    }

    return {
      ...thread,
      unreadCountForViewer: await this.countUnread(thread.id, viewerId, row.participants),
    };
  }

  async findByParticipantKey(participantKey: string): Promise<StoredDirectMessageThread | undefined> {
    const row = await this.prisma.directMessageThread.findUnique({
      where: { participantKey },
      include: threadInclude,
    });

    return row ? this.mapThread(row) : undefined;
  }

  async createThread(thread: StoredDirectMessageThread): Promise<StoredDirectMessageThread> {
    const row = await this.prisma.directMessageThread.create({
      data: {
        id: thread.id,
        participantKey: thread.participantKey,
        nextSequence: BigInt(1),
        createdAt: new Date(thread.createdAt),
        updatedAt: new Date(thread.updatedAt),
        participants: {
          create: thread.participantIds.map((userId) => ({ userId })),
        },
      },
      include: threadInclude,
    });

    return this.mapThread(row);
  }

  async addMessage(threadId: string, message: StoredDirectMessage): Promise<StoredDirectMessage> {
    const maxAttempts = 2;
    let lastError: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const created = await this.prisma.$transaction(async (tx) => {
          // Atomic allocate: increment nextSequence and use the prior value.
          const allocated = await tx.$queryRaw<Array<{ nextSequence: bigint }>>`
            UPDATE "DirectMessageThread"
            SET "nextSequence" = "nextSequence" + 1,
                "updatedAt" = ${new Date(message.createdAt)}
            WHERE "id" = ${threadId}
            RETURNING "nextSequence"
          `;
          if (!allocated.length) {
            throw new Error('Direct message thread was not found.');
          }
          const sequence = allocated[0].nextSequence - BigInt(1);
          return tx.directMessage.create({
            data: {
              id: message.id,
              threadId,
              senderId: message.senderId,
              body: message.body,
              sequence,
              createdAt: new Date(message.createdAt),
            },
          });
        });
        return this.mapMessage(created);
      } catch (error) {
        lastError = error;
        if (!this.isUniqueSequenceConflict(error) || attempt + 1 >= maxAttempts) {
          throw error;
        }
      }
    }
    throw lastError instanceof Error ? lastError : new Error('Direct message sequence allocation failed.');
  }

  private isUniqueSequenceConflict(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const code = `${(error as { code?: string }).code || ''}`;
    const message = `${(error as { message?: string }).message || ''}`.toLowerCase();
    return (
      code === 'P2002' ||
      message.includes('directmessage_threadid_sequence') ||
      (message.includes('unique') && message.includes('sequence'))
    );
  }

  async markRead(
    threadId: string,
    userId: string,
    readAt: string,
    lastReadSequence: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const latest = await tx.directMessage.findFirst({
        where: { threadId },
        orderBy: [{ sequence: 'desc' }, { id: 'desc' }],
        select: { sequence: true },
      });
      const requested = BigInt(lastReadSequence);
      const durable = latest && latest.sequence > requested ? latest.sequence : requested;
      await tx.directMessageParticipant.update({
        where: { threadId_userId: { threadId, userId } },
        data: {
          lastReadAt: new Date(readAt),
          lastReadSequence: durable,
        },
      });
    });
  }

  private async countUnread(
    threadId: string,
    userId: string,
    participants: ReadonlyArray<{ userId?: string | null; lastReadSequence?: bigint | null }>,
  ): Promise<number> {
    const participant = participants.find((item) => `${item?.userId || ''}`.trim() === userId);
    const cursor =
      participant?.lastReadSequence === null || participant?.lastReadSequence === undefined
        ? null
        : participant.lastReadSequence;

    return this.prisma.directMessage.count({
      where: {
        threadId,
        senderId: { not: userId },
        ...(cursor === null ? {} : { sequence: { gt: cursor } }),
      },
    });
  }

  private mapThread(row: any): StoredDirectMessageThread {
    const participants = Array.isArray(row?.participants) ? row.participants : [];
    const messages = Array.isArray(row?.messages) ? row.messages : [];
    const lastReadAtByUserId: Record<string, string | null> = {};
    const lastReadSequenceByUserId: Record<string, string | null> = {};
    for (const participant of participants) {
      const userId = `${participant?.userId || ''}`.trim();
      if (!userId) continue;
      lastReadAtByUserId[userId] = participant?.lastReadAt
        ? toIsoTimestamp(participant.lastReadAt)
        : null;
      lastReadSequenceByUserId[userId] =
        participant?.lastReadSequence === null || participant?.lastReadSequence === undefined
          ? null
          : serializeMessageSequence(participant.lastReadSequence);
    }

    return {
      id: `${row.id}`,
      participantKey: `${row.participantKey || ''}`,
      participantIds: participants
        .map((participant: any) => `${participant?.userId || ''}`.trim())
        .filter((userId: string) => userId.length > 0)
        .sort(),
      lastReadAtByUserId,
      lastReadSequenceByUserId,
      messages: messages.map((message: any) => this.mapMessage(message)),
      createdAt: toIsoTimestamp(row.createdAt),
      updatedAt: toIsoTimestamp(row.updatedAt),
    };
  }

  private mapMessage(row: any): StoredDirectMessage {
    return {
      id: `${row.id}`,
      threadId: `${row.threadId}`,
      senderId: `${row.senderId}`,
      body: `${row.body || ''}`,
      sequence: serializeMessageSequence(row.sequence),
      createdAt: toIsoTimestamp(row.createdAt),
    };
  }
}
