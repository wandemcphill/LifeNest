import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import {
  DIRECT_MESSAGE_HISTORY_LIMIT,
  DIRECT_MESSAGE_THREAD_LIMIT,
  type DirectMessageStore,
  type StoredDirectMessage,
  type StoredDirectMessageThread,
  toIsoTimestamp,
} from './messages.store';

const threadInclude = {
  participants: true,
  messages: {
    orderBy: { createdAt: 'desc' as const },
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
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      take: DIRECT_MESSAGE_THREAD_LIMIT,
    });

    return rows.map((row: unknown) => this.mapThread(row));
  }

  async findById(threadId: string): Promise<StoredDirectMessageThread | undefined> {
    const row = await this.prisma.directMessageThread.findUnique({
      where: { id: threadId },
      include: threadInclude,
    });

    return row ? this.mapThread(row) : undefined;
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

  async addMessage(threadId: string, message: StoredDirectMessage): Promise<void> {
    await this.prisma.directMessage.create({
      data: {
        id: message.id,
        threadId,
        senderId: message.senderId,
        body: message.body,
        createdAt: new Date(message.createdAt),
      },
    });
    await this.prisma.directMessageThread.update({
      where: { id: threadId },
      data: { updatedAt: new Date(message.createdAt) },
    });
  }

  private mapThread(row: any): StoredDirectMessageThread {
    const participants = Array.isArray(row?.participants) ? row.participants : [];
    const messages = Array.isArray(row?.messages) ? row.messages : [];

    return {
      id: `${row.id}`,
      participantKey: `${row.participantKey || ''}`,
      participantIds: participants
        .map((participant: any) => `${participant?.userId || ''}`.trim())
        .filter((userId: string) => userId.length > 0)
        .sort(),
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
      createdAt: toIsoTimestamp(row.createdAt),
    };
  }
}
