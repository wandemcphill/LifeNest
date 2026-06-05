import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

export const SUPPORT_GROUP_EVENTS = {
  GROUP_JOINED: 'support:thread-updated',
  GROUP_LEFT: 'support:thread-updated',
  THREAD_MESSAGE_CREATED: 'support:thread-updated',
  ANONYMOUS_MESSAGE: 'support:anonymous-message',
} as const;

const LEGACY_SUPPORT_GROUP_EVENTS = {
  GROUP_JOINED: 'supportGroup.joined',
  THREAD_MESSAGE_CREATED: 'supportGroup.threadMessage.created',
} as const;

interface SupportParticipant {
  id: string;
  publicId: string;
  sourceUserId?: string;
  alias: string;
  name?: string;
  anonymous: boolean;
  threadOnly: boolean;
  present: boolean;
  joinedAt: string;
  lastSeenAt: string;
  leftAt?: string;
}

interface SupportThreadMessage {
  id: string;
  groupId: string;
  authorId: string;
  authorAlias: string;
  anonymous: boolean;
  threadOnly: boolean;
  body: string;
  createdAt: string;
}

interface SupportGroup {
  id: string;
  title: string;
  platform: 'LifeNest';
  threadOnly: boolean;
  participantNamesHidden: boolean;
  anonymousAliases: boolean;
  allowAnonymousParticipation: boolean;
  createdAt: string;
  participants: Map<string, SupportParticipant>;
  thread: SupportThreadMessage[];
}

const BASE_TIME_MS = Date.UTC(2026, 0, 1, 1, 0, 0);
const TIP_PROVIDERS = ['korapay', 'paystack'] as const;

function pad(value: number) {
  return value.toString().padStart(3, '0');
}

function timestamp(sequence: number) {
  return new Date(BASE_TIME_MS + sequence * 1000).toISOString();
}

@Injectable()
export class SupportGroupService {
  private readonly groups = new Map<string, SupportGroup>();
  private groupSequence = 0;
  private messageSequence = 0;
  private participantSequence = 0;
  private timeSequence = 0;

  constructor() {
    this.seedGroup({
      id: 'support-group-001',
      title: 'LifeNest New Parents Support Group',
    });
  }

  listSupportGroups() {
    return Array.from(this.groups.values()).map((group) =>
      this.toGroupResponse(group),
    );
  }

  getSupportGroup(groupId: string) {
    return this.toGroupResponse(this.requireGroup(groupId));
  }

  createSupportGroup(data: any = {}) {
    const next = this.groupSequence + 1;
    const group = this.seedGroup({
      id: `support-group-${pad(next)}`,
      title: data.title || `LifeNest Support Group ${pad(next)}`,
    });

    return this.toGroupResponse(group);
  }

  joinGroup(groupId: string, data: any = {}) {
    const group = this.requireGroup(groupId);
    const participant = this.upsertParticipant(group, data);

    return {
      event: SUPPORT_GROUP_EVENTS.GROUP_JOINED,
      legacyEvent: LEGACY_SUPPORT_GROUP_EVENTS.GROUP_JOINED,
      group: this.toGroupResponse(group),
      participant: this.toParticipantResponse(participant),
      privacy: this.toPrivacyResponse(group),
    };
  }

  leaveGroup(groupId: string, data: any = {}) {
    const group = this.requireGroup(groupId);
    const participantKey = this.resolveParticipantKey(group, data);
    const participant = group.participants.get(participantKey);

    if (!participant) {
      throw new NotFoundException(
        `Support participant ${participantKey} was not found.`,
      );
    }

    const leftAt = timestamp(++this.timeSequence);
    participant.present = false;
    participant.leftAt = leftAt;
    participant.lastSeenAt = leftAt;

    return {
      event: SUPPORT_GROUP_EVENTS.GROUP_LEFT,
      groupId: group.id,
      participant: this.toParticipantResponse(participant),
      participantCount: this.countPresentParticipants(group),
    };
  }

  createThreadMessage(groupId: string, data: any = {}) {
    const group = this.requireGroup(groupId);
    this.assertThreadOnlyParticipation(group, data);

    const body = `${data.body || data.message || ''}`.trim();

    if (!body) {
      throw new BadRequestException('Thread message body is required.');
    }

    const participant = this.upsertParticipant(group, data);
    const message: SupportThreadMessage = {
      id: `support-message-${pad(++this.messageSequence)}`,
      groupId: group.id,
      authorId: participant.publicId,
      authorAlias: participant.alias,
      anonymous: participant.anonymous,
      threadOnly: true,
      body,
      createdAt: timestamp(++this.timeSequence),
    };

    group.thread.push(message);

    return {
      event: participant.anonymous
        ? SUPPORT_GROUP_EVENTS.ANONYMOUS_MESSAGE
        : SUPPORT_GROUP_EVENTS.THREAD_MESSAGE_CREATED,
      legacyEvent: LEGACY_SUPPORT_GROUP_EVENTS.THREAD_MESSAGE_CREATED,
      groupId: group.id,
      message,
      participant: this.toParticipantResponse(participant),
      threadOnly: true,
      participantNamesHidden: true,
    };
  }

  createAnonymousMessage(groupId: string, data: any = {}) {
    return this.createThreadMessage(groupId, {
      ...data,
      anonymous: true,
      threadOnly: true,
    });
  }

  private seedGroup(data: { id: string; title: string }) {
    const sequence =
      Number(data.id.replace('support-group-', '')) || this.groupSequence + 1;
    this.groupSequence = Math.max(this.groupSequence, sequence);

    const group: SupportGroup = {
      id: data.id,
      title: data.title,
      platform: 'LifeNest',
      threadOnly: true,
      participantNamesHidden: true,
      anonymousAliases: true,
      allowAnonymousParticipation: true,
      createdAt: timestamp(++this.timeSequence),
      participants: new Map<string, SupportParticipant>(),
      thread: [],
    };

    group.participants.set('member-vively-001', {
      id: 'member-vively-001',
      publicId: 'anonymous-vively-001',
      sourceUserId: 'member-vively-001',
      alias: 'Anonymous LifeNest 001',
      name: 'Seed Member',
      anonymous: true,
      threadOnly: true,
      present: true,
      joinedAt: group.createdAt,
      lastSeenAt: group.createdAt,
    });
    this.participantSequence = Math.max(this.participantSequence, 1);

    this.groups.set(group.id, group);
    return group;
  }

  private requireGroup(groupId: string) {
    const group = this.groups.get(groupId);

    if (!group) {
      throw new NotFoundException(`Support group ${groupId} was not found.`);
    }

    return group;
  }

  private upsertParticipant(group: SupportGroup, data: any = {}) {
    const anonymous = data.anonymous !== false && group.anonymousAliases;
    const sourceUserId = data.userId || data.uid;
    const directParticipantKey =
      data.participantId || data.threadParticipantId || sourceUserId;
    const participantKey =
      directParticipantKey || `anonymous-vively-${pad(++this.participantSequence)}`;
    const existing =
      group.participants.get(participantKey) ||
      Array.from(group.participants.values()).find(
        (participant) => participant.publicId === participantKey,
      );
    const seenAt = timestamp(++this.timeSequence);

    if (existing) {
      existing.present = true;
      existing.leftAt = undefined;
      existing.lastSeenAt = seenAt;
      existing.alias = this.resolveAlias(group, data, existing.alias);
      existing.anonymous = existing.anonymous || anonymous;
      return existing;
    }

    const publicId =
      anonymous && sourceUserId
        ? `anonymous-vively-${pad(++this.participantSequence)}`
        : participantKey;
    const participant: SupportParticipant = {
      id: participantKey,
      publicId,
      sourceUserId,
      alias: this.resolveAlias(group, data, undefined, publicId),
      name: data.name || data.displayName,
      anonymous,
      threadOnly: true,
      present: true,
      joinedAt: seenAt,
      lastSeenAt: seenAt,
    };

    group.participants.set(participantKey, participant);
    return participant;
  }

  private resolveParticipantKey(group: SupportGroup, data: any = {}) {
    const direct =
      data.participantId || data.threadParticipantId || data.userId || data.uid;

    if (direct) {
      const byPublicId = Array.from(group.participants.values()).find(
        (participant) => participant.publicId === direct,
      );

      if (byPublicId) {
        return byPublicId.id;
      }

      return direct;
    }

    const latest = Array.from(group.participants.keys()).at(-1);

    if (!latest) {
      throw new BadRequestException('participantId or userId is required.');
    }

    return latest;
  }

  private resolveAlias(
    group: SupportGroup,
    data: any,
    existingAlias?: string,
    publicId?: string,
  ) {
    if (data.alias) {
      return data.alias;
    }

    if (existingAlias) {
      return existingAlias;
    }

    if (publicId?.startsWith('anonymous-vively-')) {
      return `Anonymous LifeNest ${publicId.replace('anonymous-vively-', '')}`;
    }

    return `Anonymous LifeNest ${pad(group.participants.size + 1)}`;
  }

  private assertThreadOnlyParticipation(group: SupportGroup, data: any = {}) {
    if (!group.threadOnly) {
      return;
    }

    const requestedMode = data.mode || data.participationMode;
    if (requestedMode && requestedMode !== 'thread_only') {
      throw new BadRequestException(
        'Support groups are thread-only by default.',
      );
    }
  }

  private toGroupResponse(group: SupportGroup) {
    const participants = Array.from(group.participants.values()).map(
      (participant) => this.toParticipantResponse(participant),
    );

    return {
      id: group.id,
      title: group.title,
      platform: group.platform,
      threadOnly: group.threadOnly,
      participantNamesHidden: group.participantNamesHidden,
      anonymousAliases: group.anonymousAliases,
      allowAnonymousParticipation: group.allowAnonymousParticipation,
      anonymousByDefault: true,
      privacy: this.toPrivacyResponse(group),
      participants,
      participantCount: this.countPresentParticipants(group),
      totalParticipantCount: participants.length,
      anonymousParticipantCount: participants.filter(
        (participant) => participant.anonymous,
      ).length,
      thread: group.thread,
      tipping: {
        label: 'Tips',
        action: 'Tipping',
        providers: TIP_PROVIDERS,
      },
      createdAt: group.createdAt,
    };
  }

  private toPrivacyResponse(group: SupportGroup) {
    return {
      participantNamesHidden: group.participantNamesHidden,
      anonymousAliases: group.anonymousAliases,
      anonymousByDefault: true,
      threadOnly: group.threadOnly,
      allowAnonymousParticipation: group.allowAnonymousParticipation,
      allowedParticipationModes: ['anonymous', 'thread_only'],
    };
  }

  private toParticipantResponse(participant: SupportParticipant) {
    return {
      userId: participant.publicId,
      participantId: participant.publicId,
      alias: participant.alias,
      displayName: participant.alias,
      anonymous: participant.anonymous,
      threadOnly: participant.threadOnly,
      nameHidden: true,
      present: participant.present,
      joinedAt: participant.joinedAt,
      lastSeenAt: participant.lastSeenAt,
      leftAt: participant.leftAt,
    };
  }

  private countPresentParticipants(group: SupportGroup) {
    return Array.from(group.participants.values()).filter(
      (participant) => participant.present,
    ).length;
  }
}
