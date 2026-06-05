import {
  BadRequestException,
  Inject,
  Injectable,
  Optional,
  ServiceUnavailableException,
  type OnModuleInit,
} from '@nestjs/common';
import {
  LIVEKIT_ROOM_PROVIDER,
  LiveKitProviderResult,
  LiveKitRoomProvider,
  LiveKitSdkRoomProvider,
} from './livekit-room-provider';
import { LiveKitTokenService } from './livekit-token.service';

export const LIVEKIT_ROOMS_BRIDGE = 'LIVEKIT_ROOMS_BRIDGE';

type LiveKitConsultationMediaState = 'active' | 'degraded' | 'reconnecting';
type LiveKitConsultationRole = 'patient' | 'provider' | 'clinical_moderator';

export interface LiveKitConsultationMediaContext {
  roomId: string;
  roomName: string;
  actorId: string;
  participantRole: LiveKitConsultationRole;
  lifecycle: string;
  consultationId?: string;
  recording: {
    enabled: boolean;
    consentRequired: boolean;
    participantConsentGranted: boolean;
    allParticipantConsentGranted: boolean;
  };
}

export interface LiveKitRoomsBridge {
  getLiveKitConsultationMediaContext(
    roomId: string,
    input?: Record<string, unknown>,
  ): Promise<LiveKitConsultationMediaContext>;
  getLiveKitConsultationEndContext(
    roomId: string,
    input?: Record<string, unknown>,
  ): Promise<LiveKitConsultationMediaContext>;
  joinLiveKitConsultationRoom(
    roomId: string,
    input?: Record<string, unknown>,
  ): Promise<{ event: unknown; mediaContext: LiveKitConsultationMediaContext }>;
  markLiveKitConsultationMediaState(
    roomId: string,
    input?: Record<string, unknown>,
  ): Promise<{ event: unknown; mediaContext: LiveKitConsultationMediaContext }>;
  endLiveKitConsultationRoom(
    roomId: string,
    input?: Record<string, unknown>,
  ): Promise<unknown>;
}

export interface LiveKitConsultationMediaRequest extends Record<string, unknown> {
  currentUser?: unknown;
  actorId?: string;
  userId?: string;
  uid?: string;
  role?: string;
  consultationId?: string;
  ttlSeconds?: number;
  recordingRequested?: boolean;
  egressOutput?: Record<string, unknown>;
  reason?: string;
  state?: LiveKitConsultationMediaState;
  lifecycle?: LiveKitConsultationMediaState;
  mediaState?: LiveKitConsultationMediaState;
  reconnectState?: LiveKitConsultationMediaState;
}

/**
 * ## NOTES
 *
 * Mobile contract v1:
 * - All HTTP endpoints bind participant identity from the authenticated
 *   CurrentUser. Client-supplied actorId/userId/uid are ignored by the
 *   controller and are shown here only because tests and internal callers may
 *   invoke the service directly.
 * - POST /livekit/consultation-rooms/:roomId/media-token body:
 *   { role?, consultationId?, ttlSeconds?, recordingRequested? }
 *   returns contract "lifenest.livekit.consultation.media-token.v1" with
 *   { room, participant, media, recording }.
 * - POST /livekit/consultation-rooms/:roomId/join uses the same body, records
 *   room presence through Rooms, then returns contract
 *   "lifenest.livekit.consultation.join.v1" with the Rooms join event.
 * - POST /livekit/consultation-rooms/:roomId/reconnect body:
 *   { role?, state: "reconnecting"|"degraded"|"active" } returns contract
 *   "lifenest.livekit.consultation.reconnect.v1".
 * - POST /livekit/consultation-rooms/:roomId/end body:
 *   { role?, reason? } returns contract
 *   "lifenest.livekit.consultation.end.v1".
 *
 * Consent source-of-truth assumption:
 * Rooms owns consultation entry consent, recording consent, provider
 * verification, lifecycle transitions, and optional ConsultationService booking
 * membership checks. LiveKit calls Rooms and never duplicates those checks.
 */
@Injectable()
export class LiveKitConsultationRoomService implements OnModuleInit {
  private readonly fallbackProvider = new LiveKitSdkRoomProvider();

  constructor(
    private readonly liveKitTokens: LiveKitTokenService,
    @Optional()
    @Inject(LIVEKIT_ROOMS_BRIDGE)
    private readonly rooms?: LiveKitRoomsBridge,
    @Optional()
    @Inject(LIVEKIT_ROOM_PROVIDER)
    private readonly liveKitProvider?: LiveKitRoomProvider,
  ) {}

  async onModuleInit() {
    if (!this.booleanEnv('LIVEKIT_VALIDATE_AT_BOOT', false)) {
      return;
    }

    await this.provider().validateCredentials(
      this.liveKitTokens.requireCredentials(),
    );
  }

  async mintRoomMediaToken(
    roomId: string,
    input: LiveKitConsultationMediaRequest = {},
  ) {
    const credentials = this.liveKitTokens.requireCredentials();
    const context = await this.roomsBridge().getLiveKitConsultationMediaContext(
      roomId,
      input,
    );
    const media = this.liveKitTokens.generateRtcToken(
      context.roomName,
      context.actorId,
      context.participantRole,
      {
        roomId: context.roomId,
        ttlSeconds: input.ttlSeconds,
      },
    );

    return {
      contract: 'lifenest.livekit.consultation.media-token.v1',
      room: this.roomContract(context),
      participant: this.participantContract(context),
      media,
      recording: await this.decideRecording(context, input, credentials),
    };
  }

  async joinRoom(
    roomId: string,
    input: LiveKitConsultationMediaRequest = {},
  ) {
    const credentials = this.liveKitTokens.requireCredentials();
    const join = await this.roomsBridge().joinLiveKitConsultationRoom(
      roomId,
      input,
    );
    const context = join.mediaContext;
    const media = this.liveKitTokens.generateRtcToken(
      context.roomName,
      context.actorId,
      context.participantRole,
      {
        roomId: context.roomId,
        ttlSeconds: input.ttlSeconds,
      },
    );

    return {
      contract: 'lifenest.livekit.consultation.join.v1',
      room: this.roomContract(context),
      participant: this.participantContract(context),
      join: join.event,
      media,
      recording: await this.decideRecording(context, input, credentials),
    };
  }

  async reconnectRoom(
    roomId: string,
    input: LiveKitConsultationMediaRequest = {},
  ) {
    this.liveKitTokens.requireCredentials();
    const state = this.reconnectState(input);
    const result = await this.roomsBridge().markLiveKitConsultationMediaState(
      roomId,
      {
        ...input,
        toLifecycle: state,
        reason: input.reason || `livekit_${state}`,
      },
    );

    return {
      contract: 'lifenest.livekit.consultation.reconnect.v1',
      room: this.roomContract(result.mediaContext),
      participant: this.participantContract(result.mediaContext),
      mediaState: state,
      lifecycle: result.mediaContext.lifecycle,
      roomEvent: result.event,
    };
  }

  async endRoom(
    roomId: string,
    input: LiveKitConsultationMediaRequest = {},
  ) {
    const credentials = this.liveKitTokens.requireCredentials();
    const context = await this.roomsBridge().getLiveKitConsultationEndContext(
      roomId,
      input,
    );
    let provider: LiveKitProviderResult = {
      provider: 'livekit',
      status: 'disabled',
      action: 'room_end',
      message: 'LiveKit provider room-end sync is disabled by configuration.',
    };

    if (this.booleanEnv('LIVEKIT_ROOM_END_PROVIDER_SYNC', false)) {
      provider = await this.provider().endRoom(credentials, {
        roomName: context.roomName,
        reason: input.reason,
      });
    }

    const room = await this.roomsBridge().endLiveKitConsultationRoom(roomId, {
      ...input,
      reason: input.reason || 'livekit_room_end',
    });

    return {
      contract: 'lifenest.livekit.consultation.end.v1',
      roomId: context.roomId,
      roomName: context.roomName,
      participant: this.participantContract(context),
      lifecycle: 'ended',
      provider,
      room,
    };
  }

  async decideRoomRecording(
    roomId: string,
    input: LiveKitConsultationMediaRequest = {},
  ) {
    const credentials = this.liveKitTokens.requireCredentials();
    const context = await this.roomsBridge().getLiveKitConsultationMediaContext(
      roomId,
      input,
    );

    return {
      contract: 'lifenest.livekit.consultation.egress-decision.v1',
      room: this.roomContract(context),
      participant: this.participantContract(context),
      recording: await this.decideRecording(context, input, credentials),
    };
  }

  private async decideRecording(
    context: LiveKitConsultationMediaContext,
    input: LiveKitConsultationMediaRequest,
    credentials: ReturnType<LiveKitTokenService['requireCredentials']>,
  ) {
    const requested = this.booleanValue(input.recordingRequested, false);
    const enabled = this.booleanEnv('LIVEKIT_EGRESS_ENABLED', false);

    if (!requested) {
      return {
        requested,
        enabled,
        decision: 'not_requested',
        provider: 'livekit',
      };
    }

    if (!enabled) {
      return {
        requested,
        enabled,
        decision: 'disabled_by_config',
        provider: 'livekit',
      };
    }

    if (!context.recording.enabled) {
      return {
        requested,
        enabled,
        decision: 'denied_room_recording_disabled',
        provider: 'livekit',
      };
    }

    if (
      context.recording.consentRequired &&
      !context.recording.allParticipantConsentGranted
    ) {
      return {
        requested,
        enabled,
        decision: 'denied_missing_recording_consent',
        provider: 'livekit',
      };
    }

    const provider = await this.provider().startRoomCompositeEgress(
      credentials,
      {
        roomName: context.roomName,
        output: input.egressOutput,
      },
    );

    return {
      requested,
      enabled,
      decision: 'started',
      provider: provider.provider,
      egressId: provider.egressId,
    };
  }

  private roomsBridge() {
    if (!this.rooms) {
      throw new ServiceUnavailableException(
        'Consultation room media is not available in this runtime.',
      );
    }

    return this.rooms;
  }

  private provider() {
    return this.liveKitProvider || this.fallbackProvider;
  }

  private reconnectState(input: LiveKitConsultationMediaRequest) {
    const state = `${input.state ?? input.mediaState ?? input.reconnectState ?? input.lifecycle ?? 'reconnecting'}`
      .trim()
      .toLowerCase();
    if (
      state === 'reconnecting' ||
      state === 'degraded' ||
      state === 'active'
    ) {
      return state;
    }

    throw new BadRequestException(
      'Reconnect state must be reconnecting, degraded, or active.',
    );
  }

  private roomContract(context: LiveKitConsultationMediaContext) {
    return {
      roomId: context.roomId,
      roomName: context.roomName,
      consultationId: context.consultationId,
      lifecycle: context.lifecycle,
    };
  }

  private participantContract(context: LiveKitConsultationMediaContext) {
    return {
      actorId: context.actorId,
      role: context.participantRole,
    };
  }

  private booleanEnv(name: string, fallback: boolean) {
    return this.booleanValue(process.env[name], fallback);
  }

  private booleanValue(value: unknown, fallback: boolean) {
    const normalized = `${value ?? ''}`.trim().toLowerCase();
    if (!normalized) {
      return fallback;
    }

    return ['1', 'true', 'yes', 'on'].includes(normalized);
  }
}
