import { randomUUID } from 'crypto';
import { Injectable, Optional } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationService } from '../notifications/notification.service';
import {
  LiveKitRoomAdminService,
  type ParticipantPermissionUpdate,
} from '../livekit/services/livekit-room-admin.service';

export type StageRequestStatus = 'requested' | 'approved' | 'declined' | 'expired' | 'cancelled';
export type StageRequestType = 'audio' | 'video_stage' | 'support_stage';

export type StageRole = 'HOST' | 'MODERATOR' | 'SPEAKER' | 'AUDIENCE';

export const STAGE_ROLES: ReadonlyArray<StageRole> = ['HOST', 'MODERATOR', 'SPEAKER', 'AUDIENCE'];

/** LiveKit publish/subscribe permission each stage role maps to. */
const STAGE_ROLE_PERMISSION: Record<StageRole, ParticipantPermissionUpdate> = {
  HOST: { canPublish: true, canSubscribe: true, canPublishData: true },
  MODERATOR: { canPublish: true, canSubscribe: true, canPublishData: true },
  SPEAKER: { canPublish: true, canSubscribe: true, canPublishData: true },
  AUDIENCE: { canPublish: false, canSubscribe: true, canPublishData: false },
};

export interface StageRequestRecord {
  id: string;
  roomId: string;
  userId: string;
  requestType: StageRequestType;
  status: StageRequestStatus;
  decidedBy?: string;
  decidedAt?: string;
  createdAt: string;
}

export interface PrivateConversationState {
  roomId: string;
  creatorId: string;
  participantId: string;
  startedAt: string;
}

/**
 * Phase 11 — LiveKit advanced features: raise-hand (StageRequest), stage
 * management (approve/remove/mute), private conversation mode, and dynamic
 * participant permission updates. In-memory state is authoritative for reads;
 * Prisma persists StageRequests when available; LiveKit permission changes are
 * applied best-effort via {@link LiveKitRoomAdminService}.
 */
@Injectable()
export class StageService {
  private readonly requests = new Map<string, StageRequestRecord>();
  private readonly privateConversations = new Map<string, PrivateConversationState>();
  // roomId → (userId → role)
  private readonly roles = new Map<string, Map<string, StageRole>>();

  constructor(
    @Optional() private readonly rtc?: LiveKitRoomAdminService,
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly audit?: AuditService,
  ) {}

  /** A listener raises their hand to speak. Notifies the room host. */
  async raiseHand(input: {
    roomId: string;
    userId: string;
    hostId?: string;
    requestType?: StageRequestType;
  }): Promise<StageRequestRecord> {
    const existing = [...this.requests.values()].find(
      (r) => r.roomId === input.roomId && r.userId === input.userId && r.status === 'requested',
    );
    if (existing) {
      return existing;
    }
    const record: StageRequestRecord = {
      id: randomUUID(),
      roomId: input.roomId,
      userId: input.userId,
      requestType: input.requestType ?? 'audio',
      status: 'requested',
      createdAt: new Date().toISOString(),
    };
    this.requests.set(record.id, record);
    await this.persist(record);
    if (input.hostId && this.notifications) {
      await this.notifications
        .enqueueDurable({
          userId: input.hostId,
          title: 'Raised hand',
          body: 'A participant wants to join the stage.',
          dedupeKey: `stage:${record.id}:request`,
          payload: { roomId: input.roomId, requestId: record.id, userId: input.userId },
        })
        .catch(() => undefined);
    }
    this.audit?.log({ actorId: input.userId, action: 'room.stage.requested', entityType: 'stage_request', entityId: record.id, metadata: { roomId: input.roomId } });
    return record;
  }

  listRequests(roomId: string, status?: StageRequestStatus): StageRequestRecord[] {
    return [...this.requests.values()].filter((r) => r.roomId === roomId && (!status || r.status === status));
  }

  /** Host approves a raised hand → the user becomes a speaker (canPublish). */
  async approveRequest(requestId: string, decidedBy: string): Promise<StageRequestRecord> {
    const record = this.requireRequest(requestId);
    const updated = this.transition(record, 'approved', decidedBy);
    await this.rtc?.updateParticipant(record.roomId, record.userId, { canPublish: true, canPublishData: true }).catch(() => undefined);
    this.audit?.log({ actorId: decidedBy, action: 'room.stage.approved', entityType: 'stage_request', entityId: requestId, metadata: { roomId: record.roomId, userId: record.userId } });
    return updated;
  }

  async declineRequest(requestId: string, decidedBy: string): Promise<StageRequestRecord> {
    return this.transition(this.requireRequest(requestId), 'declined', decidedBy);
  }

  /** Remove a speaker from the stage → revoke publish permission. */
  async removeFromStage(input: { roomId: string; userId: string; decidedBy: string }): Promise<void> {
    await this.rtc?.updateParticipant(input.roomId, input.userId, { canPublish: false }).catch(() => undefined);
    for (const record of this.requests.values()) {
      if (record.roomId === input.roomId && record.userId === input.userId && record.status === 'approved') {
        this.transition(record, 'cancelled', input.decidedBy);
      }
    }
    this.audit?.log({ actorId: input.decidedBy, action: 'room.stage.removed', entityType: 'stage', entityId: `${input.roomId}:${input.userId}`, metadata: {} });
  }

  async muteStageParticipant(input: { roomId: string; userId: string; decidedBy: string; muted?: boolean }): Promise<void> {
    const muted = input.muted ?? true;
    await this.rtc?.setParticipantMuted(input.roomId, input.userId, muted).catch(() => undefined);
    this.audit?.log({ actorId: input.decidedBy, action: muted ? 'room.stage.muted' : 'room.stage.unmuted', entityType: 'stage', entityId: `${input.roomId}:${input.userId}`, metadata: {} });
  }

  /** Dynamic permission update — direct passthrough to LiveKit UpdateParticipant. */
  async updatePermissions(roomId: string, userId: string, permission: ParticipantPermissionUpdate, actorId?: string): Promise<void> {
    await this.rtc?.updateParticipant(roomId, userId, permission).catch(() => undefined);
    this.audit?.log({ actorId, action: 'room.participant.permissions_updated', entityType: 'stage', entityId: `${roomId}:${userId}`, metadata: { ...permission } });
  }

  /**
   * Audience-only mode: the participant can listen/watch but cannot publish.
   * Pass audienceOnly=false to promote them back to a speaker. Applied to the
   * live LiveKit session via {@link LiveKitRoomAdminService.setAudienceMode}.
   */
  async setAudienceOnly(input: { roomId: string; userId: string; audienceOnly?: boolean; actorId?: string }): Promise<void> {
    const audienceOnly = input.audienceOnly ?? true;
    await this.rtc?.setAudienceMode?.(input.roomId, input.userId, audienceOnly).catch(() => undefined);
    this.audit?.log({
      actorId: input.actorId,
      action: audienceOnly ? 'room.audience_only.enabled' : 'room.audience_only.disabled',
      entityType: 'stage',
      entityId: `${input.roomId}:${input.userId}`,
      metadata: { audienceOnly },
    });
  }

  /**
   * Assign a stage role and apply the matching LiveKit permissions live. This is
   * the single primitive behind promote/demote/invite — a dynamic role
   * transition that updates the participant's publish/subscribe rights.
   */
  async assignRole(input: { roomId: string; userId: string; role: StageRole; actorId?: string }): Promise<StageRole> {
    const roomRoles = this.roles.get(input.roomId) ?? new Map<string, StageRole>();
    roomRoles.set(input.userId, input.role);
    this.roles.set(input.roomId, roomRoles);
    await this.rtc?.updateParticipant(input.roomId, input.userId, STAGE_ROLE_PERMISSION[input.role]).catch(() => undefined);
    this.audit?.log({
      actorId: input.actorId,
      action: 'room.stage.role_assigned',
      entityType: 'stage',
      entityId: `${input.roomId}:${input.userId}`,
      metadata: { role: input.role },
    });
    return input.role;
  }

  /** Promote a participant to SPEAKER (or a higher role if specified). */
  async promote(input: { roomId: string; userId: string; role?: StageRole; actorId?: string }): Promise<StageRole> {
    return this.assignRole({ ...input, role: input.role ?? 'SPEAKER' });
  }

  /** Demote a participant back to AUDIENCE (listen-only). */
  async demote(input: { roomId: string; userId: string; actorId?: string }): Promise<StageRole> {
    return this.assignRole({ ...input, role: 'AUDIENCE' });
  }

  /** Invite a participant onto the stage as a SPEAKER. */
  async inviteToStage(input: { roomId: string; userId: string; actorId?: string }): Promise<StageRole> {
    return this.assignRole({ ...input, role: 'SPEAKER' });
  }

  getRole(roomId: string, userId: string): StageRole | undefined {
    return this.roles.get(roomId)?.get(userId);
  }

  listRoles(roomId: string): Array<{ userId: string; role: StageRole }> {
    return [...(this.roles.get(roomId)?.entries() ?? [])].map(([userId, role]) => ({ userId, role }));
  }

  /**
   * Private conversation: only the creator and the selected participant can hear
   * each other; everyone else is temporarily muted (publish revoked). Pass the
   * other participant ids to mute them in the live session.
   */
  async startPrivateConversation(input: {
    roomId: string;
    creatorId: string;
    participantId: string;
    otherParticipantIds?: string[];
  }): Promise<PrivateConversationState> {
    const state: PrivateConversationState = {
      roomId: input.roomId,
      creatorId: input.creatorId,
      participantId: input.participantId,
      startedAt: new Date().toISOString(),
    };
    this.privateConversations.set(input.roomId, state);
    // Keep the pair fully enabled.
    await this.rtc?.updateParticipant(input.roomId, input.creatorId, { canPublish: true, canSubscribe: true }).catch(() => undefined);
    await this.rtc?.updateParticipant(input.roomId, input.participantId, { canPublish: true, canSubscribe: true }).catch(() => undefined);
    // Temporarily silence everyone else.
    for (const other of input.otherParticipantIds ?? []) {
      if (other !== input.creatorId && other !== input.participantId) {
        await this.rtc?.updateParticipant(input.roomId, other, { canPublish: false }).catch(() => undefined);
      }
    }
    this.audit?.log({ actorId: input.creatorId, action: 'room.private_conversation.started', entityType: 'stage', entityId: input.roomId, metadata: { participantId: input.participantId } });
    return state;
  }

  async endPrivateConversation(input: { roomId: string; creatorId: string; restoreParticipantIds?: string[] }): Promise<void> {
    this.privateConversations.delete(input.roomId);
    for (const other of input.restoreParticipantIds ?? []) {
      await this.rtc?.updateParticipant(input.roomId, other, { canPublish: true }).catch(() => undefined);
    }
    this.audit?.log({ actorId: input.creatorId, action: 'room.private_conversation.ended', entityType: 'stage', entityId: input.roomId, metadata: {} });
  }

  getPrivateConversation(roomId: string): PrivateConversationState | undefined {
    return this.privateConversations.get(roomId);
  }

  private requireRequest(requestId: string): StageRequestRecord {
    const record = this.requests.get(requestId);
    if (!record) {
      throw new Error('Stage request not found');
    }
    return record;
  }

  private transition(record: StageRequestRecord, status: StageRequestStatus, decidedBy: string): StageRequestRecord {
    record.status = status;
    record.decidedBy = decidedBy;
    record.decidedAt = new Date().toISOString();
    void this.persist(record);
    return record;
  }

  private async persist(record: StageRequestRecord): Promise<void> {
    const client: any = this.prisma;
    if (client?.stageRequest?.upsert) {
      await client.stageRequest
        .upsert({
          where: { id: record.id },
          update: { status: record.status, decidedBy: record.decidedBy ?? null, decidedAt: record.decidedAt ? new Date(record.decidedAt) : null },
          create: {
            id: record.id,
            roomId: record.roomId,
            userId: record.userId,
            requestType: record.requestType,
            status: record.status,
          },
        })
        .catch(() => undefined);
    }
  }
}
