import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { canManageSecurity } from '../../common/auth/roles';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ReplayProcessingQueue } from '../../queues/replay-processing.queue';
import { ConsultationService } from '../consultations/consultation.service';
import { LiveKitTokenService } from '../livekit/services/livekit-token.service';
import {
  ROOM_ACCESS_TYPES,
  RoomAccessService,
  type RoomAccessType,
} from './room-access.service';
import { RoomModerationService } from './room-moderation.service';
import { RealtimeEventService } from '../realtime/realtime-event.service';
import { ReplayService } from '../replays/replay.service';

const CONTRACT_EVENTS = {
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  PRESENCE_UPDATED: 'presence:updated',
  CHAT_MESSAGE: 'chat:message',
  RAISE_HAND: 'stage:raise-hand',
  AUDIO_REQUEST: 'stage:audio-request',
  STAGE_APPROVED: 'stage:approved',
  REACTION_BURST: 'reaction:burst',
} as const;

export const ROOM_REALTIME_EVENTS = {
  ROOM_JOINED: CONTRACT_EVENTS.ROOM_JOIN,
  ROOM_LEFT: CONTRACT_EVENTS.ROOM_LEAVE,
  PRESENCE_UPDATED: CONTRACT_EVENTS.PRESENCE_UPDATED,
  THREAD_MESSAGE_CREATED: CONTRACT_EVENTS.CHAT_MESSAGE,
  HAND_RAISED: CONTRACT_EVENTS.RAISE_HAND,
  AUDIO_REQUESTED: CONTRACT_EVENTS.AUDIO_REQUEST,
  STAGE_REQUESTED: 'stage:request',
  STAGE_APPROVED: CONTRACT_EVENTS.STAGE_APPROVED,
  STAGE_REQUEST_REVIEWED: 'stage:request-reviewed',
  REQUEST_CANCELLED: 'stage:request-cancelled',
  REQUEST_EXPIRED: 'stage:request-expired',
  REACTION_BURST: CONTRACT_EVENTS.REACTION_BURST,
  RECORDING_STARTED: 'recording:started',
  RECORDING_STOPPED: 'recording:stopped',
  LIFECYCLE_CHANGED: 'room:lifecycle-changed',
  MODERATION_REPORTED: 'room:moderation-reported',
} as const;

type HealthcareRoomType = 'consultation' | 'support';
type HealthcareRoomLifecycle =
  | 'scheduled'
  | 'waiting'
  | 'active'
  | 'degraded'
  | 'reconnecting'
  | 'ended'
  | 'failed';
type HealthcareParticipantRole =
  | 'patient'
  | 'provider'
  | 'clinical_moderator';
type ConsentDecision = 'granted' | 'declined' | 'revoked';

interface HealthcareParticipant {
  userId: string;
  role: HealthcareParticipantRole;
  joinedAt?: string;
  leftAt?: string;
  removedAt?: string;
  removedBy?: string;
  metadata?: Record<string, unknown>;
}

interface HealthcareConsentRecord {
  id: string;
  roomId: string;
  userId: string;
  actorId?: string;
  consentKind: 'consultation_entry' | 'recording';
  decision: ConsentDecision;
  policyVersion: string;
  grantedAt?: string;
  revokedAt?: string;
  ipAddress?: string;
  deviceId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

interface HealthcareLifecycleEvent {
  id: string;
  roomId: string;
  fromLifecycle?: HealthcareRoomLifecycle;
  toLifecycle: HealthcareRoomLifecycle;
  actorId?: string;
  actorRole?: string;
  reason?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

interface HealthcareModerationReport {
  id: string;
  roomId: string;
  reporterId?: string;
  subjectUserId?: string;
  subjectRole?: HealthcareParticipantRole;
  parentReportId?: string;
  moderationCaseId?: string;
  category: string;
  reason?: string;
  status: 'submitted' | 'triaged' | 'in_review' | 'resolved' | 'dismissed' | 'escalated';
  lineage?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

interface HealthcareRoomRecord {
  id: string;
  title: string;
  description?: string;
  district: string;
  hostId: string;
  roomType: 'consultation_room' | 'support_room';
  mode: 'live' | 'thread_only' | 'replay';
  status: 'draft' | 'scheduled' | 'live' | 'ended' | 'archived';
  healthcareType: HealthcareRoomType;
  healthcareLifecycle: HealthcareRoomLifecycle;
  creatorLiveEnabled: boolean;
  consultationId?: string;
  patientId?: string;
  providerId?: string;
  recordingEnabled?: boolean;
  recordingConsentRequired?: boolean;
  scheduledAt?: string;
  startedAt?: string;
  endedAt?: string;
  activeRecordingId?: string;
  createdAt: string;
  updatedAt: string;
  providerVerificationStatus?: string;
  participants: HealthcareParticipant[];
  messages: HealthcareThreadMessage[];
  recordings?: HealthcareRoomRecording[];
  accessType?: RoomAccessType;
  accessPriceNgn?: number;
}

interface HealthcareThreadMessage {
  id: string;
  roomId: string;
  authorId?: string;
  alias: string;
  body: string;
  flagged: boolean;
  createdAt: string;
}

interface HealthcareRoomRecording {
  id: string;
  roomId: string;
  status: 'recording' | 'stopped';
  sourceUrl: string;
  startedAt: string;
  startedBy: string;
  stoppedAt?: string;
  stoppedBy?: string;
  durationSeconds?: number;
  replayId?: string;
  replayJobId?: string;
}

const HEALTHCARE_CONSULTATION_CONSENT_KIND = 'consultation_entry';
const DEFAULT_CONSENT_POLICY_VERSION = 'rooms.healthcare.v1';
const HEALTHCARE_TYPES = new Set(['consultation', 'support']);
const HEALTHCARE_LIFECYCLES: HealthcareRoomLifecycle[] = [
  'scheduled',
  'waiting',
  'active',
  'degraded',
  'reconnecting',
  'ended',
  'failed',
];
const HEALTHCARE_ROLES: HealthcareParticipantRole[] = [
  'patient',
  'provider',
  'clinical_moderator',
];
const TERMINAL_LIFECYCLES = new Set<HealthcareRoomLifecycle>(['ended', 'failed']);
const ALLOWED_TRANSITIONS: Record<HealthcareRoomLifecycle, HealthcareRoomLifecycle[]> = {
  scheduled: ['waiting', 'ended', 'failed'],
  waiting: ['active', 'degraded', 'reconnecting', 'ended', 'failed'],
  active: ['degraded', 'reconnecting', 'ended', 'failed'],
  degraded: ['active', 'reconnecting', 'ended', 'failed'],
  reconnecting: ['active', 'degraded', 'ended', 'failed'],
  ended: [],
  failed: [],
};

function toIso(value: unknown): string | undefined {
  if (!value) {
    return undefined;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  const parsed = new Date(`${value}`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

function nowIso() {
  return new Date().toISOString();
}

function normaliseText(value: unknown, fallback = '') {
  const text = `${value ?? ''}`.trim();
  return text || fallback;
}

function healthcareRuntimeText(value: unknown) {
  const text = normaliseText(value);
  return text ? text.replace(/\bVively\b/g, 'LifeNest') : text;
}

function healthcareDistrict(value: unknown) {
  const district = normaliseText(value, 'medsphere');
  return district === 'vively' ? 'medsphere' : district;
}

function parseExpectedVersion(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }

  const numeric = Number(value);
  return Number.isInteger(numeric) && numeric >= 0 ? numeric : undefined;
}

function healthcareRoomsRequireDurableStorage() {
  const nodeEnv = `${process.env.NODE_ENV || 'development'}`.trim().toLowerCase();
  return (
    ['production', 'staging', 'certification'].includes(nodeEnv) ||
    process.env.LIFENEST_RUNTIME_ENV_VALIDATION === 'strict' ||
    process.env.LIFENEST_ROOMS_REQUIRE_DURABLE_STORAGE === 'true'
  );
}

@Injectable()
export class RoomService {
  private readonly fallbackRooms = new Map<string, HealthcareRoomRecord>();
  private readonly fallbackConsents = new Map<string, HealthcareConsentRecord[]>();
  private readonly fallbackLifecycleEvents = new Map<string, HealthcareLifecycleEvent[]>();
  private readonly fallbackReports = new Map<string, HealthcareModerationReport[]>();
  private readonly fallbackPatientStates = new Map<string, Record<string, unknown>>();
  private readonly fallbackRecordings = new Map<string, HealthcareRoomRecording[]>();
  private readonly durableVersions = new Map<string, number>();
  private readonly replays: ReplayService;

  constructor(
    @Optional() private readonly prisma?: PrismaService,
    @Optional() replays?: ReplayService,
    @Optional() private readonly consultations?: ConsultationService,
    @Optional() private readonly rtcTokens?: LiveKitTokenService,
    @Optional() private readonly realtime?: RealtimeEventService,
    @Optional() private readonly roomAccess?: RoomAccessService,
    @Optional() private readonly roomModeration?: RoomModerationService,
  ) {
    this.replays = replays || new ReplayService(new ReplayProcessingQueue());
    this.seedFallbackRoom();
  }

  async listRooms(actor: any = {}) {
    const durable = await this.tryPrisma(async (client) => {
      const rooms = await client.room.findMany({
        where: {
          healthcareType: { in: ['consultation', 'support'] },
          creatorLiveEnabled: false,
        },
        include: {
          healthcareParticipants: true,
          messages: {
            orderBy: { createdAt: 'asc' },
            take: 50,
          },
          healthcareLifecycleEvents: true,
        },
        orderBy: [{ status: 'asc' }, { scheduledAt: 'asc' }, { updatedAt: 'desc' }],
      });

      const scopedRooms = rooms
        .map((room) => this.toRoomRecord(room))
        .filter((room) => this.canAccessRoomRecord(room, actor));

      return Promise.all(
        scopedRooms.map((room) => this.toHealthcareRoomResponse(room, actor)),
      );
    });

    if (durable) {
      return durable;
    }

    return Promise.all(
      Array.from(this.fallbackRooms.values())
        .filter((room) => this.canAccessRoomRecord(room, actor))
        .map((room) => this.toHealthcareRoomResponse(room, actor)),
    );
  }

  async getRoom(roomId: string, actor: any = {}) {
    const room = await this.loadRoom(roomId);
    this.assertRoomAccess(
      room,
      this.actorId(actor),
      undefined,
      this.actorAuthRole(actor),
    );
    return this.toHealthcareRoomResponse(room, actor);
  }

  async getHealthcareRoom(roomId: string, actor: any = {}) {
    return this.getRoom(roomId, actor);
  }

  async createHealthcareRoom(data: any = {}) {
    const createInput = { ...data };
    delete createInput.status;
    delete createInput.lifecycle;
    delete createInput.healthcareLifecycle;

    return this.createRoom({
      ...createInput,
      healthcareType: data.healthcareType ?? data.type ?? data.roomType,
    });
  }

  async updateHealthcareRoom(roomId: string, data: any = {}) {
    if (
      Object.prototype.hasOwnProperty.call(data, 'type') ||
      Object.prototype.hasOwnProperty.call(data, 'roomType') ||
      Object.prototype.hasOwnProperty.call(data, 'healthcareType')
    ) {
      throw new BadRequestException('Healthcare room type is immutable.');
    }

    this.assertNoDirectHealthcareMutation(data);
    return this.getRoom(roomId, data);
  }

  async transitionHealthcareRoomLifecycle(roomId: string, data: any = {}) {
    const room = await this.loadRoom(roomId);
    const expectedStatus = normaliseText(data.expectedStatus ?? data.expectedLifecycle);
    if (expectedStatus && expectedStatus !== room.healthcareLifecycle) {
      throw new ConflictException({
        message: 'Room lifecycle is stale.',
        currentStatus: room.healthcareLifecycle,
        expectedStatus,
      });
    }

    return this.transitionRoomLifecycle(roomId, {
      ...data,
      toLifecycle: data.toLifecycle ?? data.nextStatus ?? data.status,
      expectedVersion: data.expectedVersion ?? (await this.lifecycleVersion(roomId)),
    }).then((result) => result.room);
  }

  async recordHealthcareRoomConsent(roomId: string, data: any = {}) {
    const consent = await this.recordRoomConsent(roomId, {
      ...data,
      consentKind: data.consentKind ?? data.consentType ?? data.kind,
      decision:
        data.decision ??
        (Object.prototype.hasOwnProperty.call(data, 'granted') ? data.granted : undefined),
    });

    return {
      ...consent,
      granted: consent.decision === 'granted',
    };
  }

  async enterHealthcareRoom(roomId: string, data: any = {}) {
    return this.joinRoom(roomId, {
      ...data,
      role: data.role ?? data.actorRole,
    });
  }

  async createHealthcareRoomMessage(roomId: string, data: any = {}) {
    const result = await this.createThreadMessage(roomId, data);
    return result.message;
  }

  async listHealthcareRoomHistory(roomId: string, actor: any = {}) {
    const room = await this.getRoom(roomId, actor);
    return {
      roomId,
      thread: room.thread,
    };
  }

  async reportHealthcareRoomModerationIssue(roomId: string, data: any = {}) {
    const result = await this.reportRoomLineage(roomId, {
      ...data,
      actorId: data.actorId ?? data.reporterId,
      subjectUserId: data.subjectUserId ?? data.reportedActorId,
      lineage: {
        parentEntityType: data.reportedMessageId ? 'room_message' : 'room',
        parentEntityId: data.reportedMessageId ?? roomId,
        roomId,
        consultationId: data.consultationId,
        ...(data.lineage || {}),
      },
    });
    const report = result.report;

    return {
      ...report,
      roomType: (await this.loadRoom(roomId)).healthcareType,
      reportedActorId: report.subjectUserId,
      reportedMessageId: data.reportedMessageId,
      lineage: {
        ...(report.lineage || {}),
        parentEntityType: data.reportedMessageId ? 'room_message' : 'room',
        parentEntityId: data.reportedMessageId ?? roomId,
        roomId,
        consultationId: data.consultationId,
      },
    };
  }

  async createRoomMediaToken(roomId: string, data: any = {}) {
    const room = await this.loadRoom(roomId);
    const actorId = this.requireActorId(data);
    const participant = this.requireHealthcareParticipant(
      room,
      actorId,
      data.role,
    );

    if (
      !['waiting', 'active', 'degraded', 'reconnecting'].includes(
        room.healthcareLifecycle,
      )
    ) {
      throw new BadRequestException(
        'Room media is available only when the room is ready for entry.',
      );
    }

    if (room.healthcareType === 'consultation') {
      if (participant.role === 'patient') {
        const hasEntryConsent = await this.hasConsultationEntryConsent(
          room,
          actorId,
        );
        if (!hasEntryConsent) {
          throw new ForbiddenException(
            'Consultation consent is required before room media access.',
          );
        }
      }

      if (participant.role === 'provider') {
        await this.assertProviderVerified(room);
      }
    }

    const rtcTokens = this.requireRtcTokenService();
    return rtcTokens.generateRtcToken(
      `healthcare-room-${room.id}`,
      actorId,
      participant.role,
      {
        roomId: room.id,
        ttlSeconds: data.ttlSeconds,
      },
    );
  }

  async mutateHealthcareRoomClientState(roomId: string, data: any = {}) {
    this.assertNoDirectHealthcareMutation(data.mutation || {});
    const room = await this.loadRoom(roomId);
    const actorId = this.requireActorId(data);
    const participant = this.requireHealthcareParticipant(room, actorId, data.role);
    const expectedVersion = parseExpectedVersion(data.expectedVersion);

    if (expectedVersion === undefined) {
      throw new BadRequestException('expectedVersion is required for healthcare room mutations.');
    }

    const currentVersion = await this.lifecycleVersion(roomId);
    if (expectedVersion !== currentVersion) {
      throw new ConflictException({
        message: 'Healthcare room mutation is stale.',
        currentVersion,
        expectedVersion,
      });
    }

    const key = `${roomId}:${actorId}`;
    const previous = this.fallbackPatientStates.get(key) || {};
    const nextState = {
      ...previous,
      ...(data.mutation || {}),
    };
    this.fallbackPatientStates.set(key, nextState);
    const nextVersion = currentVersion + 1;
    this.durableVersions.set(roomId, nextVersion);

    return {
      ...(await this.toHealthcareRoomResponse(room, data)),
      version: nextVersion,
      currentUserRole: participant.role,
      patientState: nextState,
    };
  }

  // Rooms default to FREE. A host may opt into ONE_TIME/SUBSCRIPTION/
  // INVITE_ONLY at creation time; ONE_TIME requires a positive price so
  // RoomAccessService.grantPurchase always has something real to charge.
  private resolveRoomAccessConfig(data: any): {
    accessType: RoomAccessType;
    accessPriceNgn?: number;
  } {
    const requested = normaliseText(data.accessType)?.toUpperCase();
    if (!requested) {
      return { accessType: 'FREE' };
    }
    if (!ROOM_ACCESS_TYPES.includes(requested as RoomAccessType)) {
      throw new BadRequestException(
        `accessType must be one of ${ROOM_ACCESS_TYPES.join(', ')}.`,
      );
    }
    const accessType = requested as RoomAccessType;
    if (accessType === 'ONE_TIME') {
      const price = Number(data.accessPriceNgn);
      if (!Number.isFinite(price) || price <= 0) {
        throw new BadRequestException(
          'accessPriceNgn must be a positive amount for ONE_TIME rooms.',
        );
      }
      return { accessType, accessPriceNgn: price };
    }
    return { accessType };
  }

  async createRoom(data: any = {}) {
    this.assertNoDirectLifecycleMutation(data);
    const healthcareType = this.normaliseHealthcareRoomType(
      data.healthcareType ?? data.type ?? data.roomType,
    );
    const hostId = this.resolveHostId(data, healthcareType);
    const accessConfig = this.resolveRoomAccessConfig(data);
    const roomType = healthcareType === 'consultation' ? 'consultation_room' : 'support_room';
    const participants = this.initialParticipants(data, hostId, healthcareType);
    const scheduledAt = toIso(data.scheduledAt ?? data.scheduledFor ?? data.startsAt);

    const durable = await this.tryPrisma(async (client) => {
      const room = await client.room.create({
        data: {
          title:
            normaliseText(data.title) ||
            (healthcareType === 'consultation'
              ? 'LifeNest Consultation Room'
              : 'LifeNest Support Room'),
          description: normaliseText(data.description) || undefined,
          district: healthcareDistrict(data.district),
          hostId,
          roomType,
          mode: data.threadOnly || healthcareType === 'support' ? 'thread_only' : 'live',
          status: 'scheduled',
          healthcareType,
          healthcareLifecycle: 'scheduled',
          creatorLiveEnabled: false,
          participantNamesHidden: healthcareType === 'support',
          isAnonymousDefault: healthcareType === 'support',
          creatorOwnsStage: false,
          recordingEnabled: Boolean(data.recordingEnabled),
          scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
          accessType: accessConfig.accessType,
          accessPriceNgn: accessConfig.accessPriceNgn,
          healthcareParticipants: {
            create: participants.map((participant) => ({
              userId: participant.userId,
              role: participant.role,
              metadata: participant.metadata,
            })),
          },
          healthcareLifecycleEvents: {
            create: {
              toLifecycle: 'scheduled',
              actorId: data.actorId || data.userId || hostId,
              actorRole: data.actorRole || data.role || 'provider',
              reason: data.reason || 'room_created',
              idempotencyKey: data.idempotencyKey,
              metadata: {
                source: 'rooms.create',
                consultationId: data.consultationId,
              },
            },
          },
        },
        include: {
          healthcareParticipants: true,
          messages: true,
          healthcareLifecycleEvents: true,
        },
      });

      this.durableVersions.set(room.id, room.healthcareLifecycleEvents?.length || 1);
      return this.toHealthcareRoomResponse(room);
    });

    if (durable) {
      return durable;
    }

    const id = normaliseText(data.id) || randomUUID();
    const now = nowIso();
    const room: HealthcareRoomRecord = {
      id,
      title:
        normaliseText(data.title) ||
        (healthcareType === 'consultation'
          ? 'LifeNest Consultation Room'
          : 'LifeNest Support Room'),
      description: normaliseText(data.description) || undefined,
      district: healthcareDistrict(data.district),
      hostId,
      roomType,
      mode: data.threadOnly || healthcareType === 'support' ? 'thread_only' : 'live',
      status: 'scheduled',
      healthcareType,
      healthcareLifecycle: 'scheduled',
      creatorLiveEnabled: false,
      consultationId: normaliseText(data.consultationId) || undefined,
      patientId: normaliseText(data.patientId) || undefined,
      providerId: normaliseText(data.providerId ?? data.professionalId) || undefined,
      recordingEnabled: Boolean(data.recordingEnabled),
      recordingConsentRequired: Boolean(data.recordingConsentRequired ?? data.recordingEnabled),
      scheduledAt,
      accessType: accessConfig.accessType,
      accessPriceNgn: accessConfig.accessPriceNgn,
      createdAt: now,
      updatedAt: now,
      providerVerificationStatus:
        normaliseText(data.providerVerificationStatus) ||
        (data.providerVerified === true ? 'approved' : undefined),
      participants,
      messages: [],
    };

    this.fallbackRooms.set(room.id, room);
    this.appendFallbackLifecycleEvent(room.id, {
      fromLifecycle: undefined,
      toLifecycle: 'scheduled',
      actorId: data.actorId || data.userId || hostId,
      actorRole: data.actorRole || data.role || 'provider',
      reason: data.reason || 'room_created',
      idempotencyKey: data.idempotencyKey,
      metadata: { source: 'rooms.create', consultationId: data.consultationId },
    });

    return this.toHealthcareRoomResponse(room);
  }

  async isRoomHost(roomId: string, userId: string): Promise<boolean> {
    if (!userId) {
      return false;
    }
    const room = await this.loadRoom(roomId);
    return (room as any).hostId === userId;
  }

  // Paywall info for a one-time purchase: host (payment recipient), access type,
  // and the SERVER-authoritative price. Not member-gated — a buyer must be able
  // to see the price before they can access the room.
  async getRoomAccessInfo(
    roomId: string,
  ): Promise<{ hostId: string; accessType: RoomAccessType; accessPriceNgn: number }> {
    const room = await this.loadRoom(roomId);
    const priceRaw = Number((room as any).accessPriceNgn);
    return {
      hostId: (room as any).hostId,
      accessType: ((room as any).accessType as RoomAccessType) ?? 'FREE',
      accessPriceNgn: Number.isFinite(priceRaw) && priceRaw > 0 ? priceRaw : 0,
    };
  }

  async joinRoom(roomId: string, data: any = {}) {
    this.assertNoDirectHealthcareMutation(data);
    const actorId = this.requireActorId(data);
    const room = await this.loadRoom(roomId);

    // Phase 10: banned users cannot rejoin.
    if (this.roomModeration?.isBanned(room.id, actorId)) {
      throw new ForbiddenException('You have been banned from this room.');
    }

    // Phase 8: server-side entitlement gate. FREE rooms (and hosts/admins) pass
    // through; non-FREE rooms require an active subscription, purchase, or invite.
    if (this.roomAccess) {
      await this.roomAccess.assertCanJoin(
        {
          roomId: room.id,
          hostId: (room as any).hostId,
          accessType: ((room as any).accessType as RoomAccessType) ?? 'FREE',
        },
        { userId: actorId, isAdmin: canManageSecurity(data.role) },
      );
    }

    const participant = this.requireHealthcareParticipant(room, actorId, data.role);

    if (TERMINAL_LIFECYCLES.has(room.healthcareLifecycle)) {
      throw new ForbiddenException('This room is no longer available.');
    }

    await this.assertConsultationEntryAllowed(room, participant, data);

    const joinedAt = nowIso();
    await this.markParticipantPresence(room, participant, {
      joinedAt,
      leftAt: null,
    });

    let updatedRoom = await this.loadRoom(room.id);
    if (
      room.healthcareType === 'consultation' &&
      participant.role === 'patient' &&
      updatedRoom.healthcareLifecycle === 'scheduled'
    ) {
      updatedRoom = await this.transitionRoomLifecycleInternal(updatedRoom, {
        toLifecycle: 'waiting',
        actorId,
        actorRole: participant.role,
        reason: 'patient_entered_waiting_room',
        metadata: { source: 'rooms.join' },
      });
    } else if (
      room.healthcareType === 'consultation' &&
      participant.role === 'provider' &&
      updatedRoom.healthcareLifecycle === 'waiting'
    ) {
      updatedRoom = await this.transitionRoomLifecycleInternal(updatedRoom, {
        toLifecycle: 'active',
        actorId,
        actorRole: participant.role,
        reason: 'provider_joined_consultation',
        metadata: { source: 'rooms.join' },
      });
    }

    const result = {
      event: ROOM_REALTIME_EVENTS.ROOM_JOINED,
      room: await this.toHealthcareRoomResponse(updatedRoom, data),
      participant: {
        userId: actorId,
        role: participant.role,
        joinedAt,
      },
      lifecycleEvent: ROOM_REALTIME_EVENTS.LIFECYCLE_CHANGED,
    };
    this.publishRoomRealtime(room.id, result, data);
    return result;
  }

  async leaveRoom(roomId: string, data: any = {}) {
    this.assertNoDirectHealthcareMutation(data);
    const actorId = this.requireActorId(data);
    const room = await this.loadRoom(roomId);
    const participant = this.requireHealthcareParticipant(room, actorId, data.role);
    const leftAt = nowIso();

    await this.markParticipantPresence(room, participant, {
      joinedAt: participant.joinedAt,
      leftAt,
    });

    const result = {
      event: ROOM_REALTIME_EVENTS.ROOM_LEFT,
      roomId: room.id,
      participant: {
        userId: actorId,
        role: participant.role,
        leftAt,
      },
    };
    this.publishRoomRealtime(room.id, result, data);
    return result;
  }

  async createThreadMessage(roomId: string, data: any = {}) {
    this.assertNoDirectHealthcareMutation(data);
    const room = await this.loadRoom(roomId);
    const actorId = this.requireActorId(data);
    const participant = this.requireHealthcareParticipant(room, actorId, data.role);
    const body = normaliseText(data.body ?? data.message);

    if (!body) {
      throw new BadRequestException('Thread message body is required.');
    }

    if (TERMINAL_LIFECYCLES.has(room.healthcareLifecycle)) {
      throw new ForbiddenException('Messages cannot be added to ended or failed rooms.');
    }

    const durable = await this.tryPrisma(async (client) => {
      const message = await client.supportThreadMessage.create({
        data: {
          roomId: room.id,
          authorId: actorId,
          alias: this.aliasFor(participant.role),
          body,
          isAnonymous: room.healthcareType === 'support',
          flagged: Boolean(data.flagged),
        },
      });

      const result = {
        event: ROOM_REALTIME_EVENTS.THREAD_MESSAGE_CREATED,
        roomId: room.id,
        message: this.toMessageResponse(message),
      };
      this.publishRoomRealtime(room.id, result, data);
      return result;
    });

    if (durable) {
      return durable;
    }

    const message: HealthcareThreadMessage = {
      id: randomUUID(),
      roomId: room.id,
      authorId: actorId,
      alias: this.aliasFor(participant.role),
      body,
      flagged: Boolean(data.flagged),
      createdAt: nowIso(),
    };
    room.messages.push(message);
    room.updatedAt = message.createdAt;

    const result = {
      event: ROOM_REALTIME_EVENTS.THREAD_MESSAGE_CREATED,
      roomId: room.id,
      message: this.toMessageResponse(message),
    };
    this.publishRoomRealtime(room.id, result, data);
    return result;
  }

  async recordRoomConsent(roomId: string, data: any = {}) {
    const room = await this.loadRoom(roomId);
    const actorId = this.requireActorId(data);
    const userId = normaliseText(data.userId ?? data.subjectUserId, actorId);
    const participant = this.requireHealthcareParticipant(room, userId);
    const consentKind = this.normaliseConsentKind(data.consentKind ?? data.kind);
    const decision = this.normaliseConsentDecision(data.decision ?? data.granted);
    const grantedAt = decision === 'granted' ? nowIso() : undefined;
    const revokedAt = decision === 'revoked' ? nowIso() : undefined;

    if (room.healthcareType !== 'consultation' && consentKind === 'consultation_entry') {
      throw new BadRequestException('Consultation entry consent applies only to consultation rooms.');
    }

    const durable = await this.tryPrisma(async (client) => {
      const record = await client.healthcareRoomConsentRecord.create({
        data: {
          roomId: room.id,
          userId,
          actorId,
          consentKind,
          decision,
          policyVersion:
            normaliseText(data.policyVersion) || DEFAULT_CONSENT_POLICY_VERSION,
          grantedAt: grantedAt ? new Date(grantedAt) : undefined,
          revokedAt: revokedAt ? new Date(revokedAt) : undefined,
          ipAddress: normaliseText(data.ipAddress) || undefined,
          deviceId: normaliseText(data.deviceId) || undefined,
          metadata: {
            source: data.source || 'rooms.consent',
            participantRole: participant.role,
            ...(data.metadata || {}),
          },
        },
      });

      return this.toConsentResponse(record);
    });

    if (durable) {
      return durable;
    }

    const record: HealthcareConsentRecord = {
      id: randomUUID(),
      roomId: room.id,
      userId,
      actorId,
      consentKind,
      decision,
      policyVersion:
        normaliseText(data.policyVersion) || DEFAULT_CONSENT_POLICY_VERSION,
      grantedAt,
      revokedAt,
      ipAddress: normaliseText(data.ipAddress) || undefined,
      deviceId: normaliseText(data.deviceId) || undefined,
      metadata: {
        source: data.source || 'rooms.consent',
        participantRole: participant.role,
        ...(data.metadata || {}),
      },
      createdAt: nowIso(),
    };
    const records = this.fallbackConsents.get(room.id) || [];
    records.push(record);
    this.fallbackConsents.set(room.id, records);
    const response = this.toConsentResponse(record);
    this.publishRoomRealtime(room.id, {
      event: 'healthcare-room:consent-recorded',
      roomId: room.id,
      consent: response,
    }, data);
    return response;
  }

  async transitionRoomLifecycle(roomId: string, data: any = {}) {
    const room = await this.loadRoom(roomId);
    const actorId = this.requireActorId(data);
    const participant = this.requireHealthcareParticipant(room, actorId, data.role);

    if (participant.role !== 'provider' && participant.role !== 'clinical_moderator') {
      throw new ForbiddenException('Only providers or clinical moderators can change room lifecycle.');
    }

    const expectedVersion = parseExpectedVersion(data.expectedVersion);
    if (expectedVersion === undefined) {
      throw new BadRequestException('expectedVersion is required for lifecycle transitions.');
    }

    const updated = await this.transitionRoomLifecycleInternal(room, {
      toLifecycle: this.normaliseLifecycle(data.toLifecycle ?? data.lifecycle ?? data.status),
      actorId,
      actorRole: participant.role,
      reason: normaliseText(data.reason) || 'lifecycle_transition',
      expectedVersion,
      idempotencyKey: normaliseText(data.idempotencyKey) || undefined,
      metadata: {
        source: data.source || 'rooms.lifecycle',
        ...(data.metadata || {}),
      },
    });

    const result = {
      event: ROOM_REALTIME_EVENTS.LIFECYCLE_CHANGED,
      room: await this.toHealthcareRoomResponse(updated, data),
    };
    this.publishRoomRealtime(room.id, result, data);
    return result;
  }

  async reportRoomLineage(roomId: string, data: any = {}) {
    const room = await this.loadRoom(roomId);
    const reporterId = this.requireActorId(data);
    const reporter = this.requireHealthcareParticipant(room, reporterId, data.role);
    const subjectUserId = normaliseText(data.subjectUserId) || undefined;
    const subject = subjectUserId
      ? this.requireHealthcareParticipant(room, subjectUserId)
      : undefined;
    const category = normaliseText(data.category, 'room_safety');

    if (!category) {
      throw new BadRequestException('Report category is required.');
    }

    const lineage = {
      source: data.source || 'rooms.report',
      reporterRole: reporter.role,
      subjectRole: subject?.role || data.subjectRole,
      parentReportId: normaliseText(data.parentReportId) || undefined,
      createdFromRoomLifecycle: room.healthcareLifecycle,
      ...(data.lineage || {}),
    };

    const durable = await this.tryPrisma(async (client) => {
      const report = await client.healthcareRoomModerationReport.create({
        data: {
          roomId: room.id,
          reporterId,
          subjectUserId,
          subjectRole: subject?.role,
          parentReportId: normaliseText(data.parentReportId) || undefined,
          moderationCaseId: normaliseText(data.moderationCaseId) || undefined,
          category,
          reason: normaliseText(data.reason) || undefined,
          status: 'submitted',
          lineage,
          metadata: data.metadata || undefined,
        },
      });

      const result = {
        event: ROOM_REALTIME_EVENTS.MODERATION_REPORTED,
        report: this.toReportResponse(report),
      };
      this.publishRoomRealtime(room.id, result, data);
      return result;
    });

    if (durable) {
      return durable;
    }

    const now = nowIso();
    const report: HealthcareModerationReport = {
      id: randomUUID(),
      roomId: room.id,
      reporterId,
      subjectUserId,
      subjectRole: subject?.role,
      parentReportId: normaliseText(data.parentReportId) || undefined,
      moderationCaseId: normaliseText(data.moderationCaseId) || undefined,
      category,
      reason: normaliseText(data.reason) || undefined,
      status: 'submitted',
      lineage,
      metadata: data.metadata,
      createdAt: now,
      updatedAt: now,
    };
    const reports = this.fallbackReports.get(room.id) || [];
    reports.push(report);
    this.fallbackReports.set(room.id, reports);

    const result = {
      event: ROOM_REALTIME_EVENTS.MODERATION_REPORTED,
      report: this.toReportResponse(report),
    };
    this.publishRoomRealtime(room.id, result, data);
    return result;
  }

  async listRoomReports(roomId: string, actor: any = {}) {
    const room = await this.loadRoom(roomId);
    const actorId = this.requireActorId(actor);
    const participant = this.requireHealthcareParticipant(room, actorId, actor.role);

    if (participant.role !== 'provider' && participant.role !== 'clinical_moderator') {
      throw new ForbiddenException('Only providers or clinical moderators can view room reports.');
    }

    const durable = await this.tryPrisma(async (client) => {
      const reports = await client.healthcareRoomModerationReport.findMany({
        where: { roomId: room.id },
        orderBy: { createdAt: 'desc' },
      });

      return reports.map((report) => this.toReportResponse(report));
    });

    if (durable) {
      return durable;
    }

    return (this.fallbackReports.get(room.id) || []).map((report) =>
      this.toReportResponse(report),
    );
  }

  async raiseHand(roomId: string, data: any = {}) {
    return this.rejectHealthcareLegacyOperation(roomId, 'Stage requests are disabled for healthcare rooms.', data);
  }

  async requestAudio(roomId: string, data: any = {}) {
    return this.rejectHealthcareLegacyOperation(roomId, 'Audio stage requests are disabled for healthcare rooms.', data);
  }

  async requestStage(roomId: string, data: any = {}) {
    return this.rejectHealthcareLegacyOperation(roomId, 'Stage requests are disabled for healthcare rooms.', data);
  }

  async reviewStageRequest(roomId: string, _requestId: string, data: any = {}) {
    return this.rejectHealthcareLegacyOperation(roomId, 'Stage request review is disabled for healthcare rooms.', data);
  }

  async cancelRequest(roomId: string, _requestId: string, data: any = {}) {
    return this.rejectHealthcareLegacyOperation(roomId, 'Stage request cancellation is disabled for healthcare rooms.', data);
  }

  async expireRequests(roomId: string, data: any = {}) {
    return this.rejectHealthcareLegacyOperation(roomId, 'Stage request expiry is disabled for healthcare rooms.', data);
  }

  async createReactionBurst(roomId: string, data: any = {}) {
    return this.rejectHealthcareLegacyOperation(roomId, 'Reaction bursts are disabled for healthcare rooms.', data);
  }

  async startRecording(roomId: string, data: any = {}) {
    const room = await this.loadRoom(roomId);
    this.assertNoDirectHealthcareMutation(data);
    const actorId = this.requireActorId(data);
    const participant = this.requireHealthcareParticipant(room, actorId, data.role);

    if (participant.role !== 'provider' && participant.role !== 'clinical_moderator') {
      throw new ForbiddenException('Only providers or clinical moderators can manage recording.');
    }

    if (room.healthcareType === 'consultation' && !(await this.hasRecordingConsent(room, data))) {
      throw new ForbiddenException('Recording consent has not been granted.');
    }

    if (room.activeRecordingId) {
      throw new ConflictException('A room recording is already active.');
    }

    const startedAt = nowIso();
    const recording: HealthcareRoomRecording = {
      id: normaliseText(data.recordingId) || `recording-${randomUUID()}`,
      roomId: room.id,
      status: 'recording',
      sourceUrl:
        normaliseText(data.sourceUrl) ||
        `local://rooms/${room.id}/recordings/${Date.now()}`,
      startedAt,
      startedBy: actorId,
    };
    room.activeRecordingId = recording.id;
    const recordings = this.fallbackRecordings.get(room.id) || [];
    recordings.push(recording);
    this.fallbackRecordings.set(room.id, recordings);
    room.recordings = recordings;

    const result = {
      event: ROOM_REALTIME_EVENTS.RECORDING_STARTED,
      roomId: room.id,
      activeRecordingId: room.activeRecordingId,
      recording: { ...recording },
    };
    this.publishRoomRealtime(room.id, result, data);
    return result;
  }

  async stopRecording(roomId: string, data: any = {}) {
    const room = await this.loadRoom(roomId);
    this.assertNoDirectHealthcareMutation(data);
    const actorId = this.requireActorId(data);
    const participant = this.requireHealthcareParticipant(room, actorId, data.role);

    if (participant.role !== 'provider' && participant.role !== 'clinical_moderator') {
      throw new ForbiddenException('Only providers or clinical moderators can manage recording.');
    }

    const recordings = this.fallbackRecordings.get(room.id) || room.recordings || [];
    const requestedRecordingId = normaliseText(data.recordingId);
    const recording =
      recordings.find((item) => requestedRecordingId && item.id === requestedRecordingId) ||
      recordings.find((item) => item.id === room.activeRecordingId) ||
      [...recordings].reverse().find((item) => item.status === 'recording');

    if (!recording) {
      throw new BadRequestException('No active recording was found for this room.');
    }

    const stoppedAt = nowIso();
    recording.status = 'stopped';
    recording.stoppedAt = stoppedAt;
    recording.stoppedBy = actorId;
    const startedMs = Date.parse(recording.startedAt);
    const stoppedMs = Date.parse(stoppedAt);
    recording.durationSeconds =
      Number.isFinite(startedMs) && Number.isFinite(stoppedMs)
        ? Math.max(0, Math.round((stoppedMs - startedMs) / 1000))
        : undefined;

    const replay = this.replays.saveReplay({
      roomId: room.id,
      creatorId: room.providerId || room.hostId || actorId,
      title:
        normaliseText(data.title) ||
        `${healthcareRuntimeText(room.title)} recording`,
      recordingId: recording.id,
      sourceUrl: recording.sourceUrl,
      sourceType: 'local_recording',
      durationSeconds: recording.durationSeconds,
    });
    recording.replayId = replay?.id;
    recording.replayJobId = replay?.jobId;
    room.activeRecordingId = undefined;
    room.recordings = recordings;
    const healthcareReplay = replay
      ? {
          ...replay,
          title: healthcareRuntimeText(replay.title),
          platform: 'LifeNest',
        }
      : replay;

    const result = {
      event: ROOM_REALTIME_EVENTS.RECORDING_STOPPED,
      roomId: room.id,
      recording: { ...recording },
      replay: healthcareReplay,
    };
    this.publishRoomRealtime(room.id, result, data);
    return result;
  }

  private async loadRoom(roomId: string): Promise<HealthcareRoomRecord> {
    const id = normaliseText(roomId);
    if (!id) {
      throw new BadRequestException('roomId is required.');
    }

    const durable = await this.tryPrisma(async (client) => {
      const room = await client.room.findUnique({
        where: { id },
        include: {
          healthcareParticipants: true,
          messages: {
            orderBy: { createdAt: 'asc' },
          },
          healthcareLifecycleEvents: true,
        },
      });

      if (!room) {
        return undefined;
      }

      this.assertHealthcareRoomRecord(room);
      this.durableVersions.set(room.id, room.healthcareLifecycleEvents?.length || 0);
      return this.toRoomRecord(room);
    });

    if (durable) {
      return durable;
    }

    const fallback = this.fallbackRooms.get(id);
    if (!fallback) {
      throw new NotFoundException(`Room ${id} was not found.`);
    }

    return fallback;
  }

  private async transitionRoomLifecycleInternal(
    room: HealthcareRoomRecord,
    input: {
      toLifecycle: HealthcareRoomLifecycle;
      actorId?: string;
      actorRole?: string;
      reason?: string;
      expectedVersion?: number;
      idempotencyKey?: string;
      metadata?: Record<string, unknown>;
    },
  ): Promise<HealthcareRoomRecord> {
    const currentVersion = await this.lifecycleVersion(room.id);
    if (
      input.expectedVersion !== undefined &&
      input.expectedVersion !== currentVersion
    ) {
      throw new ConflictException({
        message: 'Room lifecycle version is stale.',
        currentVersion,
        expectedVersion: input.expectedVersion,
      });
    }

    if (room.healthcareLifecycle === input.toLifecycle) {
      return room;
    }

    if (!ALLOWED_TRANSITIONS[room.healthcareLifecycle].includes(input.toLifecycle)) {
      throw new BadRequestException(
        `Cannot transition room lifecycle from ${room.healthcareLifecycle} to ${input.toLifecycle}.`,
      );
    }

    this.assertLinkedConsultationLifecycleAllowed(room, input.toLifecycle);

    const durable = await this.tryPrisma(async (client) => {
      const updated = await client.room.update({
        where: { id: room.id },
        data: {
          healthcareLifecycle: input.toLifecycle,
          status: this.legacyRoomStatusFor(input.toLifecycle),
          startedAt:
            input.toLifecycle === 'active' && !room.startedAt
              ? new Date()
              : undefined,
          endedAt:
            input.toLifecycle === 'ended' || input.toLifecycle === 'failed'
              ? new Date()
              : undefined,
          healthcareLifecycleEvents: {
            create: {
              fromLifecycle: room.healthcareLifecycle,
              toLifecycle: input.toLifecycle,
              actorId: input.actorId,
              actorRole: input.actorRole,
              reason: input.reason,
              idempotencyKey: input.idempotencyKey,
              metadata: input.metadata,
            },
          },
        },
        include: {
          healthcareParticipants: true,
          messages: {
            orderBy: { createdAt: 'asc' },
          },
          healthcareLifecycleEvents: true,
        },
      });

      this.durableVersions.set(updated.id, updated.healthcareLifecycleEvents?.length || currentVersion + 1);
      const record = this.toRoomRecord(updated);
      this.syncLinkedConsultationLifecycle(record);
      return record;
    });

    if (durable) {
      return durable;
    }

    const fallback = this.fallbackRooms.get(room.id);
    if (!fallback) {
      throw new NotFoundException(`Room ${room.id} was not found.`);
    }

    this.appendFallbackLifecycleEvent(room.id, {
      fromLifecycle: fallback.healthcareLifecycle,
      toLifecycle: input.toLifecycle,
      actorId: input.actorId,
      actorRole: input.actorRole,
      reason: input.reason,
      idempotencyKey: input.idempotencyKey,
      metadata: input.metadata,
    });
    fallback.healthcareLifecycle = input.toLifecycle;
    fallback.status = this.legacyRoomStatusFor(input.toLifecycle);
    fallback.startedAt =
      input.toLifecycle === 'active' && !fallback.startedAt
        ? nowIso()
        : fallback.startedAt;
    fallback.endedAt =
      input.toLifecycle === 'ended' || input.toLifecycle === 'failed'
        ? nowIso()
        : fallback.endedAt;
    fallback.updatedAt = nowIso();
    this.syncLinkedConsultationLifecycle(fallback);
    return fallback;
  }

  private async markParticipantPresence(
    room: HealthcareRoomRecord,
    participant: HealthcareParticipant,
    presence: { joinedAt?: string; leftAt?: string | null },
  ) {
    const durable = await this.tryPrisma(async (client) => {
      await client.healthcareRoomParticipant.updateMany({
        where: {
          roomId: room.id,
          userId: participant.userId,
          role: participant.role,
        },
        data: {
          joinedAt: presence.joinedAt ? new Date(presence.joinedAt) : undefined,
          leftAt:
            presence.leftAt === null
              ? null
              : presence.leftAt
                ? new Date(presence.leftAt)
                : undefined,
        },
      });

      return true;
    });

    if (durable) {
      return;
    }

    participant.joinedAt = presence.joinedAt || participant.joinedAt;
    participant.leftAt = presence.leftAt === null ? undefined : presence.leftAt || participant.leftAt;
    room.updatedAt = nowIso();
  }

  private async assertConsultationEntryAllowed(
    room: HealthcareRoomRecord,
    participant: HealthcareParticipant,
    data: any,
  ) {
    if (room.healthcareType !== 'consultation') {
      return;
    }

    await this.assertProviderVerified(room);

    if (!(await this.hasConsultationEntryConsent(room, participant.userId))) {
      throw new ForbiddenException('Required consultation entry consent has not been granted.');
    }

    if (
      (room.recordingEnabled || room.recordingConsentRequired) &&
      !(await this.hasParticipantConsent(room, participant.userId, 'recording'))
    ) {
      throw new ForbiddenException('Recording consent has not been granted.');
    }

    const consultationId = normaliseText(room.consultationId ?? data.consultationId);
    if (consultationId && this.consultations) {
      const booking = this.consultations.getConsultation(consultationId);
      if (!booking) {
        throw new ForbiddenException('Linked consultation booking was not found.');
      }

      if (
        participant.userId !== booking.patientId &&
        participant.userId !== booking.professionalId &&
        participant.role !== 'clinical_moderator'
      ) {
        throw new ForbiddenException('You do not have access to this consultation room.');
      }

      if (booking.status === 'cancelled') {
        throw new ForbiddenException('This consultation has been cancelled.');
      }

      if (booking.paymentStatus !== 'paid' && participant.role !== 'clinical_moderator') {
        throw new ForbiddenException('Consultation payment must be confirmed before room entry.');
      }
    }
  }

  private assertLinkedConsultationLifecycleAllowed(
    room: HealthcareRoomRecord,
    toLifecycle: HealthcareRoomLifecycle,
  ) {
    if (room.healthcareType !== 'consultation' || !room.consultationId || !this.consultations) {
      return;
    }

    const booking = this.consultations.getConsultation(room.consultationId);
    if (!booking) {
      throw new ForbiddenException('Linked consultation booking was not found.');
    }

    if (booking.status === 'cancelled') {
      throw new ForbiddenException('This consultation has been cancelled.');
    }

    if (toLifecycle === 'active' && booking.paymentStatus !== 'paid') {
      throw new ForbiddenException('Consultation payment must be confirmed before going live.');
    }
  }

  private syncLinkedConsultationLifecycle(room: HealthcareRoomRecord) {
    if (room.healthcareType !== 'consultation' || !room.consultationId || !this.consultations) {
      return;
    }

    const booking = this.consultations.getConsultation(room.consultationId);
    if (!booking) {
      return;
    }

    if (
      room.healthcareLifecycle === 'active' &&
      (booking.status === 'booked' || booking.status === 'confirmed')
    ) {
      this.consultations.startConsultation(room.consultationId);
    }

    if (room.healthcareLifecycle === 'ended' && booking.status === 'live') {
      this.consultations.completeConsultation(room.consultationId);
    }
  }

  private async assertProviderVerified(room: HealthcareRoomRecord) {
    const provider = room.participants.find((participant) => participant.role === 'provider');
    if (!provider) {
      throw new ForbiddenException('This room is not available right now.');
    }

    const durable = await this.tryPrisma(async (client) => {
      const professional = await client.professionalProfile.findUnique({
        where: { userId: provider.userId },
        select: { verificationStatus: true, moderationStatus: true },
      });
      if (professional) {
        return professional.verificationStatus === 'approved' &&
          professional.moderationStatus !== 'suspended';
      }

      const user = await client.user.findUnique({
        where: { id: provider.userId },
        select: { verificationStatus: true, isVerified: true },
      });

      return Boolean(
        user &&
          (user.verificationStatus === 'approved' || user.isVerified === true),
      );
    });

    const verified =
      durable ?? ['approved', 'verified'].includes(`${room.providerVerificationStatus || ''}`.toLowerCase());

    if (!verified) {
      throw new ForbiddenException('This room is not available right now.');
    }
  }

  private async hasConsultationEntryConsent(
    room: HealthcareRoomRecord,
    userId: string,
  ) {
    return this.hasParticipantConsent(room, userId, HEALTHCARE_CONSULTATION_CONSENT_KIND);
  }

  private async hasParticipantConsent(
    room: HealthcareRoomRecord,
    userId: string,
    consentKind: 'consultation_entry' | 'recording',
  ) {
    const durable = await this.tryPrisma(async (client) => {
      const consent = await client.healthcareRoomConsentRecord.findFirst({
        where: {
          roomId: room.id,
          userId,
          consentKind,
          decision: 'granted',
          revokedAt: null,
        },
        orderBy: { createdAt: 'desc' },
      });

      return Boolean(consent);
    });

    if (durable !== undefined) {
      return durable;
    }

    return Boolean(
      (this.fallbackConsents.get(room.id) || [])
        .filter((record) => record.userId === userId)
        .filter((record) => record.consentKind === consentKind)
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0]
        ?.decision === 'granted',
    );
  }

  private async hasRecordingConsent(room: HealthcareRoomRecord, data: any) {
    const participantUserIds = room.participants
      .filter((participant) => participant.role !== 'clinical_moderator')
      .map((participant) => participant.userId);

    for (const userId of participantUserIds) {
      const durable = await this.tryPrisma(async (client) => {
        const consent = await client.healthcareRoomConsentRecord.findFirst({
          where: {
            roomId: room.id,
            userId,
            consentKind: 'recording',
            decision: 'granted',
            revokedAt: null,
          },
          orderBy: { createdAt: 'desc' },
        });
        return Boolean(consent);
      });

      if (durable !== undefined) {
        if (!durable) {
          return false;
        }
        continue;
      }

      const fallbackConsent = (this.fallbackConsents.get(room.id) || [])
        .filter((record) => record.userId === userId && record.consentKind === 'recording')
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
      if (fallbackConsent?.decision !== 'granted') {
        return false;
      }
    }

    return Boolean(data.recordingConsentConfirmed ?? true);
  }

  private async rejectHealthcareLegacyOperation(roomId: string, message: string, data: any) {
    this.assertNoDirectHealthcareMutation(data);
    await this.loadRoom(roomId);
    throw new BadRequestException(message);
  }

  private requireRtcTokenService() {
    if (!this.rtcTokens) {
      throw new BadRequestException(
        'Room media is not available in this runtime.',
      );
    }

    return this.rtcTokens;
  }

  private async lifecycleVersion(roomId: string) {
    const durable = await this.tryPrisma(async (client) => {
      const count = await client.healthcareRoomLifecycleEvent.count({
        where: { roomId },
      });
      const current = Math.max(count, this.durableVersions.get(roomId) || 0);
      this.durableVersions.set(roomId, current);
      return current;
    });

    if (durable !== undefined) {
      return durable;
    }

    return Math.max(
      this.fallbackLifecycleEvents.get(roomId)?.length || 0,
      this.durableVersions.get(roomId) || 0,
    );
  }

  private publishRoomRealtime(
    roomId: string,
    result: Record<string, unknown>,
    data: any = {},
  ): void {
    try {
      const event = normaliseText(result.event) || 'room:updated';
      const room = result.room && typeof result.room === 'object'
        ? result.room as Record<string, unknown>
        : undefined;
      const participants = Array.isArray(room?.participants)
        ? room?.participants as Array<Record<string, unknown>>
        : [];
      const userIds = [
        normaliseText(data.actorId),
        normaliseText(data.userId),
        normaliseText(data.currentUser?.id),
        normaliseText((result.participant as any)?.userId),
        normaliseText(room?.patientId),
        normaliseText(room?.providerId),
        ...participants.map((participant) => normaliseText(participant.userId)),
      ].filter((value): value is string => Boolean(value));
      const domain =
        event === ROOM_REALTIME_EVENTS.THREAD_MESSAGE_CREATED
          ? 'chat'
          : room?.type === 'consultation' || room?.roomType === 'consultation'
            ? 'consultation'
            : 'room';

      this.realtime?.publish({
        domain,
        event,
        roomId,
        userIds,
        aggregateType: 'room',
        aggregateId: roomId,
        idempotencyKey:
          normaliseText(data.idempotencyKey) ||
          normaliseText((result.message as any)?.id) ||
          normaliseText((result.recording as any)?.id) ||
          normaliseText((result.report as any)?.id) ||
          `${roomId}:${event}:${Date.now()}`,
        correlationId:
          normaliseText(data.correlationId) ||
          normaliseText(data.requestId) ||
          normaliseText(data.currentUser?.sessionId),
        payload: {
          roomId,
          ...result,
        },
      });
    } catch {
      // Realtime is recoverable; room state remains authoritative.
    }
  }

  private toRoomRecord(room: any): HealthcareRoomRecord {
    this.assertHealthcareRoomRecord(room);
    return {
      id: room.id,
      title: healthcareRuntimeText(room.title),
      description: healthcareRuntimeText(room.description) || undefined,
      district: healthcareDistrict(room.district),
      hostId: room.hostId,
      roomType: room.roomType,
      mode: room.mode,
      status: room.status,
      healthcareType: room.healthcareType,
      healthcareLifecycle: room.healthcareLifecycle,
      creatorLiveEnabled: Boolean(room.creatorLiveEnabled),
      recordingEnabled: Boolean(room.recordingEnabled),
      recordingConsentRequired: Boolean(room.recordingEnabled),
      scheduledAt: toIso(room.scheduledAt),
      startedAt: toIso(room.startedAt),
      endedAt: toIso(room.endedAt),
      createdAt: toIso(room.createdAt) || nowIso(),
      updatedAt: toIso(room.updatedAt) || nowIso(),
      accessType: (room.accessType as RoomAccessType) || 'FREE',
      accessPriceNgn:
        room.accessPriceNgn === null || room.accessPriceNgn === undefined
          ? undefined
          : Number(room.accessPriceNgn),
      participants: (room.healthcareParticipants || []).map((participant) => ({
        userId: participant.userId,
        role: participant.role,
        joinedAt: toIso(participant.joinedAt),
        leftAt: toIso(participant.leftAt),
        removedAt: toIso(participant.removedAt),
        removedBy: participant.removedBy || undefined,
        metadata: participant.metadata || undefined,
      })),
      messages: (room.messages || []).map((message) => ({
        id: message.id,
        roomId: message.roomId,
        authorId: message.authorId || undefined,
        alias: message.alias,
        body: message.body,
        flagged: Boolean(message.flagged),
        createdAt: toIso(message.createdAt) || nowIso(),
      })),
    };
  }

  private async toHealthcareRoomResponse(room: any, actor: any = {}) {
    const record = this.isRoomRecord(room) ? room : this.toRoomRecord(room);
    const actorId = this.actorId(actor);
    const actorParticipant = actorId
      ? record.participants.find((participant) => participant.userId === actorId)
      : undefined;
    const version = await this.lifecycleVersion(record.id);

    return {
      id: record.id,
      title: record.title,
      description: record.description,
      district: record.district,
      hostId: record.hostId,
      type: record.healthcareType,
      roomType: record.healthcareType,
      legacyRoomType: record.roomType,
      mode: record.mode,
      lifecycle: record.healthcareLifecycle,
      status: this.publicStatusFor(record.healthcareLifecycle),
      version,
      creatorLiveEnabled: false,
      consultationId: record.consultationId,
      patientId: record.patientId,
      providerId: record.providerId,
      recordingEnabled: Boolean(record.recordingEnabled),
      accessType: record.accessType || 'FREE',
      accessPriceNgn: record.accessPriceNgn,
      scheduledAt: record.scheduledAt,
      startedAt: record.startedAt,
      endedAt: record.endedAt,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
      access: actorId
        ? {
            userId: actorId,
            role: actorParticipant?.role,
            participant: Boolean(actorParticipant && !actorParticipant.removedAt),
          }
        : undefined,
      participants: record.participants
        .filter((participant) => !participant.removedAt)
        .map((participant) => ({
          userId: participant.userId,
          role: participant.role,
          joinedAt: participant.joinedAt,
          leftAt: participant.leftAt,
        })),
      thread: record.messages.map((message) => this.toMessageResponse(message)),
      patientState: actorId ? this.fallbackPatientStates.get(`${record.id}:${actorId}`) || {} : undefined,
      clinical: {
        requiresConsent:
          record.healthcareType === 'consultation'
            ? [
                HEALTHCARE_CONSULTATION_CONSENT_KIND,
                ...(record.recordingEnabled || record.recordingConsentRequired
                  ? ['recording' as const]
                  : []),
              ]
            : [],
        allowedParticipantRoles: HEALTHCARE_ROLES,
      },
    };
  }

  private publicStatusFor(lifecycle: HealthcareRoomLifecycle) {
    return lifecycle;
  }

  private legacyRoomStatusFor(
    lifecycle: HealthcareRoomLifecycle,
  ): 'scheduled' | 'live' | 'ended' | 'draft' | 'archived' {
    if (lifecycle === 'active' || lifecycle === 'degraded' || lifecycle === 'reconnecting') {
      return 'live';
    }

    if (lifecycle === 'ended' || lifecycle === 'failed') {
      return 'ended';
    }

    return 'scheduled';
  }

  private isRoomRecord(room: any): room is HealthcareRoomRecord {
    return Boolean(room?.participants && room?.healthcareType && room?.healthcareLifecycle);
  }

  private assertHealthcareRoomRecord(room: any) {
    if (!room?.healthcareType || !HEALTHCARE_TYPES.has(room.healthcareType)) {
      throw new ForbiddenException('Only healthcare rooms are available from this runtime.');
    }

    if (room.healthcareType === 'creator_live' || room.creatorLiveEnabled === true) {
      throw new BadRequestException('Creator live rooms are disabled for this healthcare runtime.');
    }
  }

  private normaliseHealthcareRoomType(value: unknown): HealthcareRoomType {
    const type = `${value ?? 'consultation'}`
      .trim()
      .toLowerCase()
      .replace(/_room$/, '');

    if (type === 'creator_live' || type === 'live' || type === 'broadcast') {
      throw new BadRequestException('Creator live rooms are disabled for this healthcare runtime.');
    }

    if (!HEALTHCARE_TYPES.has(type)) {
      throw new BadRequestException('Room type must be consultation or support.');
    }

    return type as HealthcareRoomType;
  }

  private normaliseLifecycle(value: unknown): HealthcareRoomLifecycle {
    const lifecycle = `${value ?? ''}`.trim().toLowerCase();
    if (!HEALTHCARE_LIFECYCLES.includes(lifecycle as HealthcareRoomLifecycle)) {
      throw new BadRequestException('Unsupported healthcare room lifecycle.');
    }

    return lifecycle as HealthcareRoomLifecycle;
  }

  private normaliseConsentKind(value: unknown): 'consultation_entry' | 'recording' {
    const kind = `${value ?? HEALTHCARE_CONSULTATION_CONSENT_KIND}`.trim().toLowerCase();
    if (kind !== 'consultation_entry' && kind !== 'recording') {
      throw new BadRequestException('Unsupported healthcare room consent kind.');
    }

    return kind;
  }

  private normaliseConsentDecision(value: unknown): ConsentDecision {
    if (value === true || value === undefined) {
      return 'granted';
    }

    if (value === false) {
      return 'declined';
    }

    const decision = `${value}`.trim().toLowerCase();
    if (decision === 'granted' || decision === 'declined' || decision === 'revoked') {
      return decision;
    }

    throw new BadRequestException('Unsupported healthcare room consent decision.');
  }

  private initialParticipants(
    data: any,
    hostId: string,
    healthcareType: HealthcareRoomType,
  ): HealthcareParticipant[] {
    const participants = new Map<string, HealthcareParticipant>();
    const add = (userId: unknown, role: HealthcareParticipantRole, metadata?: Record<string, unknown>) => {
      const id = normaliseText(userId);
      if (!id) {
        return;
      }

      participants.set(`${id}:${role}`, {
        userId: id,
        role,
        metadata,
      });
    };

    add(hostId, healthcareType === 'consultation' ? 'provider' : 'clinical_moderator');
    add(data.providerId ?? data.professionalId, 'provider', { source: 'createRoom' });
    add(data.patientId, 'patient', { source: 'createRoom' });

    for (const participant of data.participants || []) {
      const role = this.normaliseParticipantRole(participant.role);
      add(participant.userId ?? participant.id, role, participant.metadata);
    }

    if (healthcareType === 'consultation') {
      const hasPatient = Array.from(participants.values()).some(
        (participant) => participant.role === 'patient',
      );
      const hasProvider = Array.from(participants.values()).some(
        (participant) => participant.role === 'provider',
      );
      if (!hasPatient || !hasProvider) {
        throw new BadRequestException('Consultation rooms require patient and provider participants.');
      }
    }

    return Array.from(participants.values());
  }

  private normaliseParticipantRole(value: unknown): HealthcareParticipantRole {
    const role = `${value ?? ''}`.trim().toLowerCase();
    if (!HEALTHCARE_ROLES.includes(role as HealthcareParticipantRole)) {
      throw new BadRequestException('Participant role must be patient, provider, or clinical_moderator.');
    }

    return role as HealthcareParticipantRole;
  }

  private resolveHostId(data: any, healthcareType: HealthcareRoomType) {
    const hostId = normaliseText(
      data.hostId ??
        data.providerId ??
        data.professionalId ??
        data.moderatorId ??
        data.userId ??
        data.creatorId,
    );

    if (!hostId) {
      throw new BadRequestException(
        healthcareType === 'consultation'
          ? 'providerId or hostId is required to create a consultation room.'
          : 'moderatorId or hostId is required to create a support room.',
      );
    }

    return hostId;
  }

  private requireHealthcareParticipant(
    room: HealthcareRoomRecord,
    userId: string,
    requestedRole?: unknown,
  ) {
    const participant = room.participants.find(
      (item) => item.userId === userId && !item.removedAt,
    );

    if (!participant) {
      throw new ForbiddenException('You do not have access to this room.');
    }

    if (requestedRole) {
      const role = this.normaliseParticipantRole(requestedRole);
      if (participant.role !== role) {
        throw new ForbiddenException('Your role does not allow this room operation.');
      }
    }

    return participant;
  }

  private canAccessRoomRecord(room: HealthcareRoomRecord, actor: any = {}) {
    if (canManageSecurity(this.actorAuthRole(actor))) {
      return true;
    }

    const actorId = this.actorId(actor);
    if (!actorId) {
      return false;
    }

    return Boolean(
      room.hostId === actorId ||
        room.patientId === actorId ||
        room.providerId === actorId ||
        room.participants.some(
          (participant) => participant.userId === actorId && !participant.removedAt,
        ),
    );
  }

  private assertRoomAccess(
    room: HealthcareRoomRecord,
    userId?: string,
    requestedRole?: unknown,
    actorRole?: unknown,
  ) {
    if (canManageSecurity(actorRole)) {
      return;
    }

    if (!userId) {
      throw new ForbiddenException('Room access requires a signed-in participant.');
    }

    this.requireHealthcareParticipant(room, userId, requestedRole);
  }

  private requireActorId(data: any) {
    const actorId = this.actorId(data);
    if (!actorId) {
      throw new BadRequestException('userId is required for healthcare room operations.');
    }

    return actorId;
  }

  private actorId(data: any) {
    return normaliseText(
      data?.currentUser?.id ?? data?.actorId ?? data?.userId ?? data?.uid ?? data?.participantId,
    );
  }

  private actorAuthRole(data: any) {
    return data?.currentUser?.role ?? data?.authRole;
  }

  private assertNoDirectLifecycleMutation(data: any = {}) {
    const blocked = ['status', 'lifecycle', 'healthcareLifecycle', 'creatorLiveEnabled'];
    for (const key of blocked) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        throw new BadRequestException(
          'Room lifecycle is server-authoritative. Use lifecycle transition operations.',
        );
      }
    }
  }

  private assertNoDirectHealthcareMutation(data: any = {}) {
    const blocked = [
      'type',
      'roomType',
      'healthcareType',
      'status',
      'lifecycle',
      'healthcareLifecycle',
      'creatorLiveEnabled',
    ];
    for (const key of blocked) {
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        throw new BadRequestException(
          'Room type and lifecycle are server-authoritative and cannot be mutated directly.',
        );
      }
    }
  }

  private aliasFor(role: HealthcareParticipantRole) {
    if (role === 'provider') {
      return 'Provider';
    }

    if (role === 'clinical_moderator') {
      return 'Clinical moderator';
    }

    return 'Patient';
  }

  private toMessageResponse(message: any) {
    return {
      id: message.id,
      roomId: message.roomId,
      authorId: message.authorId || undefined,
      alias: healthcareRuntimeText(message.alias),
      body: message.flagged ? undefined : healthcareRuntimeText(message.body),
      flagged: Boolean(message.flagged),
      createdAt: toIso(message.createdAt) || message.createdAt,
    };
  }

  private toConsentResponse(record: any) {
    return {
      id: record.id,
      roomId: record.roomId,
      userId: record.userId,
      actorId: record.actorId || undefined,
      consentKind: record.consentKind,
      decision: record.decision,
      granted: record.decision === 'granted',
      policyVersion: record.policyVersion,
      grantedAt: toIso(record.grantedAt),
      revokedAt: toIso(record.revokedAt),
      createdAt: toIso(record.createdAt) || record.createdAt,
    };
  }

  private toReportResponse(report: any) {
    return {
      id: report.id,
      roomId: report.roomId,
      reporterId: report.reporterId || undefined,
      subjectUserId: report.subjectUserId || undefined,
      subjectRole: report.subjectRole || undefined,
      parentReportId: report.parentReportId || undefined,
      moderationCaseId: report.moderationCaseId || undefined,
      category: report.category,
      reason: report.reason || undefined,
      status: report.status,
      lineage: report.lineage || undefined,
      metadata: report.metadata || undefined,
      createdAt: toIso(report.createdAt) || report.createdAt,
      updatedAt: toIso(report.updatedAt) || report.updatedAt,
    };
  }

  private appendFallbackLifecycleEvent(
    roomId: string,
    input: Omit<HealthcareLifecycleEvent, 'id' | 'roomId' | 'createdAt'>,
  ) {
    const events = this.fallbackLifecycleEvents.get(roomId) || [];
    events.push({
      id: randomUUID(),
      roomId,
      ...input,
      createdAt: nowIso(),
    });
    this.fallbackLifecycleEvents.set(roomId, events);
  }

  private seedFallbackRoom() {
    const now = nowIso();
    const room: HealthcareRoomRecord = {
      id: 'room-001',
      title: 'LifeNest Consultation Room',
      district: 'medsphere',
      hostId: 'provider-lifenest-001',
      roomType: 'consultation_room',
      mode: 'live',
      status: 'scheduled',
      healthcareType: 'consultation',
      healthcareLifecycle: 'scheduled',
      creatorLiveEnabled: false,
      scheduledAt: now,
      createdAt: now,
      updatedAt: now,
      providerVerificationStatus: 'approved',
      participants: [
        { userId: 'patient-lifenest-001', role: 'patient' },
        { userId: 'provider-lifenest-001', role: 'provider' },
        { userId: 'clinical-moderator-001', role: 'clinical_moderator' },
      ],
      messages: [],
    };
    this.fallbackRooms.set(room.id, room);
    this.fallbackConsents.set(room.id, [
      {
        id: randomUUID(),
        roomId: room.id,
        userId: 'patient-lifenest-001',
        actorId: 'patient-lifenest-001',
        consentKind: HEALTHCARE_CONSULTATION_CONSENT_KIND,
        decision: 'granted',
        policyVersion: DEFAULT_CONSENT_POLICY_VERSION,
        grantedAt: now,
        createdAt: now,
      },
      {
        id: randomUUID(),
        roomId: room.id,
        userId: 'provider-lifenest-001',
        actorId: 'provider-lifenest-001',
        consentKind: HEALTHCARE_CONSULTATION_CONSENT_KIND,
        decision: 'granted',
        policyVersion: DEFAULT_CONSENT_POLICY_VERSION,
        grantedAt: now,
        createdAt: now,
      },
    ]);
    this.appendFallbackLifecycleEvent(room.id, {
      toLifecycle: 'scheduled',
      actorId: room.hostId,
      actorRole: 'provider',
      reason: 'fallback_room_seeded',
      metadata: { fallback: true },
    });
  }

  private async tryPrisma<T>(
    operation: (client: PrismaService) => Promise<T>,
  ): Promise<T | undefined> {
    if (!this.prisma) {
      this.assertDurableStorageAvailable();
      return undefined;
    }

    try {
      return await operation(this.prisma);
    } catch (error: any) {
      const message = `${error?.message || ''}`;
      if (
        message.includes('Prisma Client is not generated') ||
        message.includes('Unknown arg') ||
        message.includes('Unknown field') ||
        message.includes('does not exist') ||
        message.includes('Cannot read')
      ) {
        this.assertDurableStorageAvailable();
        return undefined;
      }

      throw error;
    }
  }

  private assertDurableStorageAvailable() {
    if (healthcareRoomsRequireDurableStorage()) {
      throw new ServiceUnavailableException(
        'Healthcare room durable storage is unavailable.',
      );
    }
  }
}
