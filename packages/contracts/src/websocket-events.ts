import type {
  HealthcareRoomConsentRecordDto,
  HealthcareRoomLifecycleEventDto,
  HealthcareRoomModerationReportDto,
  HealthcareRoomParticipantDto,
  HealthcareRoomRuntimeDto,
  ReplayDto,
  RoomDto,
  RoomParticipantDto,
  RoomPresenceDto,
  RoomReactionBurstDto,
  RoomReactionCountDto,
  RoomRecordingDto,
  RoomRequestDto,
  RoomThreadMessageDto,
  SupportGroupDto,
  SupportGroupPrivacyDto,
  SupportParticipantDto,
  SupportThreadMessageDto,
} from './dto';

export const SOCKET_IO_PATH = '/socket.io/' as const;
export const SOCKET_IO_TRANSPORTS = ['websocket'] as const;

export const WEBSOCKET_EVENTS = {
  roomJoin: 'room:join',
  roomLeave: 'room:leave',
  roomEvents: 'room-events',
  roomEventsSnapshot: 'room.events',
  healthcareRoomSnapshot: 'healthcare-room:snapshot',
  healthcareRoomLifecycleChanged: 'healthcare-room:lifecycle-changed',
  healthcareRoomParticipantUpdated: 'healthcare-room:participant-updated',
  healthcareRoomConsentRecorded: 'healthcare-room:consent-recorded',
  healthcareRoomModerationReported: 'healthcare-room:moderation-reported',
  presenceUpdated: 'presence:updated',
  chatMessage: 'chat:message',
  raiseHand: 'stage:raise-hand',
  audioRequest: 'stage:audio-request',
  stageRequest: 'stage:request',
  stageRequestReview: 'stage:request-review',
  stageRequestReviewed: 'stage:request-reviewed',
  stageApproved: 'stage:approved',
  requestCancel: 'stage:request-cancel',
  requestCancelled: 'stage:request-cancelled',
  requestExpire: 'stage:request-expire',
  requestExpired: 'stage:request-expired',
  reactionBurst: 'reaction:burst',
  recordingStart: 'recording:start',
  recordingStarted: 'recording:started',
  recordingStop: 'recording:stop',
  recordingStopped: 'recording:stopped',
  supportGroupJoin: 'support-group-join',
  supportThreadMessage: 'support-thread-message',
  anonymousMessageCommand: 'anonymous-message',
  anonymousMessage: 'support:anonymous-message',
  supportEvents: 'support-events',
  supportEventsSnapshot: 'supportGroup.events',
  supportThreadUpdated: 'support:thread-updated',
  tipReceived: 'tip:received',
  moderationAlert: 'moderation:alert',
  replayReady: 'replay:ready',
  replayJobQueued: 'replay.job.queued',
  replayJobProcessing: 'replay.job.processing',
  replayJobFailed: 'replay.job.failed',
  replayArchived: 'replay.archived',
} as const;

export const WEBSOCKET_LEGACY_EVENTS = {
  joinRoom: 'join-room',
  leaveRoom: 'leave-room',
  roomThreadMessage: 'room-thread-message',
  raiseHand: 'raise-hand',
  requestAudio: 'request-audio',
  requestStage: 'request-stage',
  reviewStageRequest: 'review-stage-request',
  requestCancel: 'request-cancel',
  requestExpire: 'request-expire',
  reactionBurst: 'reaction-burst',
  recordingStart: 'recording-start',
  recordingStop: 'recording-stop',
  roomJoined: 'room.joined',
  roomLeft: 'room.left',
  roomThreadMessageCreated: 'room.threadMessage.created',
  roomHandRaised: 'room.hand.raised',
  roomAudioRequested: 'room.audio.requested',
  roomStageRequested: 'room.stage.requested',
  roomStageRequestReviewed: 'room.stage.request.reviewed',
  roomReactionBurst: 'room.reaction.burst',
  roomRecordingStarted: 'room.recording.started',
  roomRecordingStopped: 'room.recording.stopped',
  supportGroupJoined: 'supportGroup.joined',
  supportThreadMessageCreated: 'supportGroup.threadMessage.created',
  replayReady: 'replay.ready',
} as const;

export const ROOM_REALTIME_EVENTS = {
  ROOM_JOINED: WEBSOCKET_EVENTS.roomJoin,
  ROOM_LEFT: WEBSOCKET_EVENTS.roomLeave,
  PRESENCE_UPDATED: WEBSOCKET_EVENTS.presenceUpdated,
  THREAD_MESSAGE_CREATED: WEBSOCKET_EVENTS.chatMessage,
  HAND_RAISED: WEBSOCKET_EVENTS.raiseHand,
  AUDIO_REQUESTED: WEBSOCKET_EVENTS.audioRequest,
  STAGE_REQUESTED: WEBSOCKET_EVENTS.stageRequest,
  STAGE_APPROVED: WEBSOCKET_EVENTS.stageApproved,
  STAGE_REQUEST_REVIEWED: WEBSOCKET_EVENTS.stageRequestReviewed,
  REQUEST_CANCELLED: WEBSOCKET_EVENTS.requestCancelled,
  REQUEST_EXPIRED: WEBSOCKET_EVENTS.requestExpired,
  REACTION_BURST: WEBSOCKET_EVENTS.reactionBurst,
  RECORDING_STARTED: WEBSOCKET_EVENTS.recordingStarted,
  RECORDING_STOPPED: WEBSOCKET_EVENTS.recordingStopped,
} as const;

export const HEALTHCARE_ROOM_EVENTS = {
  SNAPSHOT: WEBSOCKET_EVENTS.healthcareRoomSnapshot,
  LIFECYCLE_CHANGED: WEBSOCKET_EVENTS.healthcareRoomLifecycleChanged,
  PARTICIPANT_UPDATED: WEBSOCKET_EVENTS.healthcareRoomParticipantUpdated,
  CONSENT_RECORDED: WEBSOCKET_EVENTS.healthcareRoomConsentRecorded,
  MODERATION_REPORTED: WEBSOCKET_EVENTS.healthcareRoomModerationReported,
} as const;

export const SUPPORT_GROUP_EVENTS = {
  GROUP_JOINED: WEBSOCKET_EVENTS.supportThreadUpdated,
  GROUP_LEFT: WEBSOCKET_EVENTS.supportThreadUpdated,
  THREAD_MESSAGE_CREATED: WEBSOCKET_EVENTS.supportThreadUpdated,
  ANONYMOUS_MESSAGE: WEBSOCKET_EVENTS.anonymousMessage,
} as const;

export const REPLAY_EVENTS = {
  JOB_QUEUED: WEBSOCKET_EVENTS.replayJobQueued,
  JOB_PROCESSING: WEBSOCKET_EVENTS.replayJobProcessing,
  READY: WEBSOCKET_EVENTS.replayReady,
  JOB_FAILED: WEBSOCKET_EVENTS.replayJobFailed,
  ARCHIVED: WEBSOCKET_EVENTS.replayArchived,
} as const;

export type CanonicalWebsocketEventName =
  (typeof WEBSOCKET_EVENTS)[keyof typeof WEBSOCKET_EVENTS];

export type LegacyWebsocketEventName =
  (typeof WEBSOCKET_LEGACY_EVENTS)[keyof typeof WEBSOCKET_LEGACY_EVENTS];

export type WebsocketEventName =
  | CanonicalWebsocketEventName
  | LegacyWebsocketEventName;

export type RoomRealtimeEventName =
  (typeof ROOM_REALTIME_EVENTS)[keyof typeof ROOM_REALTIME_EVENTS];

export type HealthcareRoomEventName =
  (typeof HEALTHCARE_ROOM_EVENTS)[keyof typeof HEALTHCARE_ROOM_EVENTS];

export type SupportGroupEventName =
  (typeof SUPPORT_GROUP_EVENTS)[keyof typeof SUPPORT_GROUP_EVENTS];

export type ReplayEventName = (typeof REPLAY_EVENTS)[keyof typeof REPLAY_EVENTS];

export type RoomPresencePayload = RoomPresenceDto;

export interface AnonymousMessagePayload {
  groupId?: string;
  roomId?: string;
  alias: string;
  body: string;
  createdAt: string;
}

export interface TipReceivedPayload {
  roomId?: string;
  senderId: string;
  recipientId: string;
  amount: number;
  currency: 'NGN';
  reference: string;
}

export interface RoomRealtimePayload {
  event: RoomRealtimeEventName;
  legacyEvent?: LegacyWebsocketEventName;
  roomId?: string;
  stageOwnerId?: string;
  room?: RoomDto;
  participant?: RoomParticipantDto;
  presence?: RoomPresenceDto;
  presenceEvent?: typeof WEBSOCKET_EVENTS.presenceUpdated;
  message?: RoomThreadMessageDto;
  request?: RoomRequestDto;
  expiredRequests?: ReadonlyArray<RoomRequestDto>;
  burst?: RoomReactionBurstDto;
  reactions?: ReadonlyArray<RoomReactionCountDto>;
  recording?: RoomRecordingDto;
  replay?: ReplayDto;
  alreadyRecording?: boolean;
}

export interface HealthcareRoomRealtimePayload {
  event: HealthcareRoomEventName;
  roomId: string;
  room?: HealthcareRoomRuntimeDto;
  lifecycleEvent?: HealthcareRoomLifecycleEventDto;
  participant?: HealthcareRoomParticipantDto;
  consent?: HealthcareRoomConsentRecordDto;
  moderationReport?: HealthcareRoomModerationReportDto;
}

export interface SupportGroupRealtimePayload {
  event: SupportGroupEventName;
  legacyEvent?: LegacyWebsocketEventName;
  groupId?: string;
  group?: SupportGroupDto;
  participant?: SupportParticipantDto;
  message?: SupportThreadMessageDto;
  privacy?: SupportGroupPrivacyDto;
  participantCount?: number;
  threadOnly?: true;
  participantNamesHidden?: true;
}

export interface RealtimeCatalogPayload {
  event:
    | typeof WEBSOCKET_EVENTS.roomEventsSnapshot
    | typeof WEBSOCKET_EVENTS.supportEventsSnapshot;
  data: Readonly<Record<string, string>>;
}
