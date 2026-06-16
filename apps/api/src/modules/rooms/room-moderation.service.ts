import { randomUUID } from 'crypto';
import { Injectable, Optional } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { LiveKitRoomAdminService } from '../livekit/services/livekit-room-admin.service';

export type RoomModerationActionType =
  | 'ban'
  | 'unban'
  | 'kick'
  | 'mute'
  | 'unmute'
  | 'deafen'
  | 'undeafen';

/** Optional best-effort bridge to LiveKit server APIs (wired in Phase 11). */
export interface LiveKitRoomAdmin {
  removeParticipant(roomId: string, userId: string): Promise<void>;
  setParticipantMuted?(roomId: string, userId: string, muted: boolean): Promise<void>;
}

export interface ModerationActionInput {
  readonly roomId: string;
  readonly targetUserId: string;
  readonly performedBy: string;
  readonly reason?: string;
}

export interface RoomModerationState {
  readonly roomId: string;
  readonly banned: string[];
  readonly muted: string[];
  readonly deafened: string[];
}

interface RoomState {
  banned: Set<string>;
  muted: Set<string>;
  deafened: Set<string>;
}

/**
 * Phase 10 — durable room moderation. The in-memory state (mirrored to
 * RoomModerationAction rows) is the authoritative source of truth: bans are
 * enforced at join time and mute/deafen are reflected in issued media tokens.
 * LiveKit live enforcement (remove/mute the connected participant) is applied
 * best-effort when an admin bridge is configured.
 */
@Injectable()
export class RoomModerationService {
  private readonly rooms = new Map<string, RoomState>();

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() private readonly audit?: AuditService,
    @Optional() private readonly rtc?: LiveKitRoomAdminService,
  ) {}

  async banParticipant(input: ModerationActionInput): Promise<RoomModerationState> {
    this.state(input.roomId).banned.add(input.targetUserId);
    this.state(input.roomId).muted.delete(input.targetUserId);
    this.state(input.roomId).deafened.delete(input.targetUserId);
    await this.record('ban', input, true);
    await this.rtc?.removeParticipant(input.roomId, input.targetUserId).catch(() => undefined);
    return this.getState(input.roomId);
  }

  async unbanParticipant(input: ModerationActionInput): Promise<RoomModerationState> {
    this.state(input.roomId).banned.delete(input.targetUserId);
    await this.deactivate(input.roomId, input.targetUserId, 'ban');
    await this.record('unban', input, false);
    return this.getState(input.roomId);
  }

  /** One-shot removal from the live session; does not persist as standing state. */
  async kickParticipant(input: ModerationActionInput): Promise<RoomModerationState> {
    await this.record('kick', input, false);
    await this.rtc?.removeParticipant(input.roomId, input.targetUserId).catch(() => undefined);
    return this.getState(input.roomId);
  }

  async muteParticipant(input: ModerationActionInput): Promise<RoomModerationState> {
    this.state(input.roomId).muted.add(input.targetUserId);
    await this.record('mute', input, true);
    await this.rtc?.setParticipantMuted?.(input.roomId, input.targetUserId, true).catch(() => undefined);
    return this.getState(input.roomId);
  }

  async unmuteParticipant(input: ModerationActionInput): Promise<RoomModerationState> {
    this.state(input.roomId).muted.delete(input.targetUserId);
    await this.deactivate(input.roomId, input.targetUserId, 'mute');
    await this.record('unmute', input, false);
    await this.rtc?.setParticipantMuted?.(input.roomId, input.targetUserId, false).catch(() => undefined);
    return this.getState(input.roomId);
  }

  async deafenParticipant(input: ModerationActionInput): Promise<RoomModerationState> {
    this.state(input.roomId).deafened.add(input.targetUserId);
    await this.record('deafen', input, true);
    await this.rtc?.setParticipantDeafened?.(input.roomId, input.targetUserId, true).catch(() => undefined);
    return this.getState(input.roomId);
  }

  async undeafenParticipant(input: ModerationActionInput): Promise<RoomModerationState> {
    this.state(input.roomId).deafened.delete(input.targetUserId);
    await this.deactivate(input.roomId, input.targetUserId, 'deafen');
    await this.record('undeafen', input, false);
    await this.rtc?.setParticipantDeafened?.(input.roomId, input.targetUserId, false).catch(() => undefined);
    return this.getState(input.roomId);
  }

  isBanned(roomId: string, userId: string): boolean {
    return this.rooms.get(roomId)?.banned.has(userId) ?? false;
  }

  isMuted(roomId: string, userId: string): boolean {
    return this.rooms.get(roomId)?.muted.has(userId) ?? false;
  }

  isDeafened(roomId: string, userId: string): boolean {
    return this.rooms.get(roomId)?.deafened.has(userId) ?? false;
  }

  getState(roomId: string): RoomModerationState {
    const state = this.rooms.get(roomId);
    return Object.freeze({
      roomId,
      banned: [...(state?.banned ?? [])],
      muted: [...(state?.muted ?? [])],
      deafened: [...(state?.deafened ?? [])],
    });
  }

  assertNotBanned(roomId: string, userId: string): void {
    if (this.isBanned(roomId, userId)) {
      throw new Error('You have been banned from this room.');
    }
  }

  private state(roomId: string): RoomState {
    let state = this.rooms.get(roomId);
    if (!state) {
      state = { banned: new Set(), muted: new Set(), deafened: new Set() };
      this.rooms.set(roomId, state);
    }
    return state;
  }

  private async record(action: RoomModerationActionType, input: ModerationActionInput, active: boolean): Promise<void> {
    this.audit?.log({
      actorId: input.performedBy,
      action: `room.moderation.${action}`,
      entityType: 'room_moderation',
      entityId: `${input.roomId}:${input.targetUserId}`,
      metadata: { roomId: input.roomId, targetUserId: input.targetUserId, reason: input.reason },
    });
    const client: any = this.prisma;
    if (client?.roomModerationAction?.create) {
      await client.roomModerationAction
        .create({
          data: {
            id: randomUUID(),
            roomId: input.roomId,
            targetUserId: input.targetUserId,
            action,
            performedBy: input.performedBy,
            reason: input.reason ?? null,
            active,
          },
        })
        .catch(() => undefined);
    }
  }

  private async deactivate(roomId: string, targetUserId: string, action: RoomModerationActionType): Promise<void> {
    const client: any = this.prisma;
    if (client?.roomModerationAction?.updateMany) {
      await client.roomModerationAction
        .updateMany({ where: { roomId, targetUserId, action, active: true }, data: { active: false } })
        .catch(() => undefined);
    }
  }
}
