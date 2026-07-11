import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

export type CreatorContentStatus = 'draft' | 'scheduled' | 'published' | 'archived';

export interface CreatorContentCreateInput {
  title?: string;
  body?: string;
  category?: string;
  tags?: string[];
}

export interface CreatorContentUpdateInput {
  title?: string;
  body?: string;
  category?: string;
  tags?: string[];
}

export interface CreatorContentItem {
  id: string;
  creatorId: string;
  title: string;
  body: string;
  category?: string;
  tags: string[];
  status: CreatorContentStatus;
  scheduledFor?: string;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

const TERMINAL_STATUSES: CreatorContentStatus[] = ['archived'];

@Injectable()
export class CreatorContentService {
  private readonly items = new Map<string, CreatorContentItem>();
  private sequence = 0;

  listContent(creatorId: string, status?: CreatorContentStatus): CreatorContentItem[] {
    this.settleDueSchedules(creatorId);

    return [...this.items.values()]
      .filter((item) => item.creatorId === creatorId)
      .filter((item) => !status || item.status === status)
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .map((item) => ({ ...item, tags: [...item.tags] }));
  }

  getContent(creatorId: string, id: string): CreatorContentItem {
    this.settleDueSchedules(creatorId);

    return this.requireOwnedContent(creatorId, id);
  }

  createContent(creatorId: string, input: CreatorContentCreateInput = {}): CreatorContentItem {
    const title = `${input.title ?? ''}`.trim();
    const body = `${input.body ?? ''}`.trim();

    if (!title) {
      throw new BadRequestException('Title is required.');
    }
    if (!body) {
      throw new BadRequestException('Body is required.');
    }

    const now = new Date().toISOString();
    const item: CreatorContentItem = {
      id: `content-${(++this.sequence).toString().padStart(4, '0')}`,
      creatorId,
      title,
      body,
      category: input.category,
      tags: [...(input.tags ?? [])],
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    };

    this.items.set(item.id, item);
    return { ...item, tags: [...item.tags] };
  }

  updateContent(
    creatorId: string,
    id: string,
    input: CreatorContentUpdateInput = {},
  ): CreatorContentItem {
    const item = this.requireOwnedContent(creatorId, id);
    this.assertMutable(item);

    if (input.title !== undefined) {
      const title = `${input.title}`.trim();
      if (!title) {
        throw new BadRequestException('Title is required.');
      }
      item.title = title;
    }
    if (input.body !== undefined) {
      const body = `${input.body}`.trim();
      if (!body) {
        throw new BadRequestException('Body is required.');
      }
      item.body = body;
    }
    if (input.category !== undefined) {
      item.category = input.category;
    }
    if (input.tags !== undefined) {
      item.tags = [...input.tags];
    }
    item.updatedAt = new Date().toISOString();

    return { ...item, tags: [...item.tags] };
  }

  scheduleContent(creatorId: string, id: string, scheduledFor: string): CreatorContentItem {
    const item = this.requireOwnedContent(creatorId, id);
    this.assertMutable(item);

    const scheduledAt = Date.parse(scheduledFor);
    if (Number.isNaN(scheduledAt)) {
      throw new BadRequestException('scheduledFor must be a valid ISO timestamp.');
    }
    if (scheduledAt <= Date.now()) {
      throw new BadRequestException('scheduledFor must be in the future.');
    }

    item.status = 'scheduled';
    item.scheduledFor = new Date(scheduledAt).toISOString();
    item.updatedAt = new Date().toISOString();

    return { ...item, tags: [...item.tags] };
  }

  unscheduleContent(creatorId: string, id: string): CreatorContentItem {
    const item = this.requireOwnedContent(creatorId, id);
    if (item.status !== 'scheduled') {
      throw new BadRequestException('Only scheduled content can be unscheduled.');
    }

    item.status = 'draft';
    item.scheduledFor = undefined;
    item.updatedAt = new Date().toISOString();

    return { ...item, tags: [...item.tags] };
  }

  publishContent(creatorId: string, id: string): CreatorContentItem {
    const item = this.requireOwnedContent(creatorId, id);
    this.assertMutable(item);

    item.status = 'published';
    item.scheduledFor = undefined;
    item.publishedAt = new Date().toISOString();
    item.updatedAt = item.publishedAt;

    return { ...item, tags: [...item.tags] };
  }

  archiveContent(creatorId: string, id: string): CreatorContentItem {
    const item = this.requireOwnedContent(creatorId, id);

    item.status = 'archived';
    item.updatedAt = new Date().toISOString();

    return { ...item, tags: [...item.tags] };
  }

  deleteContent(creatorId: string, id: string): { id: string } {
    const item = this.requireOwnedContent(creatorId, id);
    if (item.status !== 'draft') {
      throw new BadRequestException('Only draft content can be deleted.');
    }

    this.items.delete(item.id);
    return { id: item.id };
  }

  private requireOwnedContent(creatorId: string, id: string): CreatorContentItem {
    const item = this.items.get(id);
    if (!item || item.creatorId !== creatorId) {
      throw new NotFoundException(`Content ${id} was not found.`);
    }
    return item;
  }

  private assertMutable(item: CreatorContentItem) {
    if (TERMINAL_STATUSES.includes(item.status)) {
      throw new BadRequestException('Archived content can no longer be modified.');
    }
  }

  private settleDueSchedules(creatorId: string) {
    const now = Date.now();
    for (const item of this.items.values()) {
      if (
        item.creatorId === creatorId &&
        item.status === 'scheduled' &&
        item.scheduledFor &&
        Date.parse(item.scheduledFor) <= now
      ) {
        item.status = 'published';
        item.publishedAt = new Date().toISOString();
        item.scheduledFor = undefined;
        item.updatedAt = item.publishedAt;
      }
    }
  }
}
