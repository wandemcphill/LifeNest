import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import 'replay_repository.dart';

class LiveRoomRepository {
  final ApiClient _apiClient;

  const LiveRoomRepository(this._apiClient);

  Future<List<LiveRoom>> listRooms() async {
    final response = await _apiClient.get(LifeNestApiRoutes.rooms);

    return ApiJson.mapList(
      response.body,
    ).map(LiveRoom.fromJson).toList(growable: false);
  }

  Future<LiveRoom> getRoom(String roomId) async {
    final response = await _apiClient.get(LifeNestApiEndpoints.room(roomId));
    return LiveRoom.fromJson(ApiJson.map(response.body));
  }

  Future<LiveRoom> createRoom(CreateLiveRoomRequest request) async {
    final response = await _apiClient.post(
      LifeNestApiRoutes.rooms,
      body: request.toJson(),
    );

    return LiveRoom.fromJson(ApiJson.map(response.body));
  }

  Future<LiveRoomJoinResult> joinRoom(
    String roomId,
    LiveParticipantCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.roomJoin(roomId),
      body: command.toJson(),
    );

    return LiveRoomJoinResult.fromJson(ApiJson.map(response.body));
  }

  Future<void> leaveRoom(String roomId, LiveParticipantCommand command) async {
    await _apiClient.post(
      LifeNestApiEndpoints.roomLeave(roomId),
      body: command.toJson(),
    );
  }

  Future<LiveRoomThreadMessageResult> createThreadMessage(
    String roomId,
    LiveThreadMessageCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.roomThreads(roomId),
      body: command.toJson(),
    );

    return LiveRoomThreadMessageResult.fromJson(ApiJson.map(response.body));
  }

  Future<LiveRoomRequestResult> raiseHand(
    String roomId,
    LiveParticipantCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.roomRaiseHand(roomId),
      body: command.toJson(),
    );

    return LiveRoomRequestResult.fromJson(ApiJson.map(response.body));
  }

  Future<LiveRoomRequestResult> requestAudio(
    String roomId,
    LiveParticipantCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.roomAudioRequests(roomId),
      body: command.toJson(),
    );

    return LiveRoomRequestResult.fromJson(ApiJson.map(response.body));
  }

  Future<LiveRoomRequestResult> requestStage(
    String roomId,
    LiveParticipantCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.roomStageRequests(roomId),
      body: command.toJson(),
    );

    return LiveRoomRequestResult.fromJson(ApiJson.map(response.body));
  }

  Future<LiveRoomRequestResult> reviewStageRequest(
    String roomId,
    String requestId,
    ReviewStageRequestCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.roomStageRequestReview(roomId, requestId),
      body: command.toJson(),
    );

    return LiveRoomRequestResult.fromJson(ApiJson.map(response.body));
  }

  Future<List<ReplayRecord>> listRoomReplays(String roomId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.roomReplays(roomId),
    );

    return ApiJson.mapList(
      response.body,
    ).map(ReplayRecord.fromJson).toList(growable: false);
  }

  Future<ReplayRecord> saveRoomReplay(
    String roomId,
    SaveReplayRequest request,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.roomReplays(roomId),
      body: request.toJson(),
    );

    return ReplayRecord.fromJson(ApiJson.map(response.body));
  }

  Future<ReplayRecord> processRoomReplay(String roomId, String replayId) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.roomReplayProcess(roomId, replayId),
    );

    return ReplayRecord.fromJson(ApiJson.map(response.body));
  }

  Future<ReplayRecord> archiveRoomReplay(String roomId, String replayId) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.roomReplayArchive(roomId, replayId),
    );

    return ReplayRecord.fromJson(ApiJson.map(response.body));
  }
}

class CreateLiveRoomRequest {
  final String title;
  final String creatorId;
  final String visibility;
  final bool supportMode;

  const CreateLiveRoomRequest({
    required this.title,
    required this.creatorId,
    this.visibility = 'subscriber_only',
    this.supportMode = false,
  });

  Map<String, Object?> toJson() {
    return {
      'title': title,
      'creatorId': creatorId,
      'visibility': visibility,
      'supportMode': supportMode,
    };
  }
}

class LiveParticipantCommand {
  final String userId;
  final String? displayName;
  final String? alias;

  const LiveParticipantCommand({
    required this.userId,
    this.displayName,
    this.alias,
  });

  Map<String, Object?> toJson() {
    return {
      'userId': userId,
      if (displayName != null) 'displayName': displayName,
      if (alias != null) 'alias': alias,
    };
  }
}

class LiveThreadMessageCommand extends LiveParticipantCommand {
  final String body;

  const LiveThreadMessageCommand({
    required super.userId,
    required this.body,
    super.displayName,
    super.alias,
  });

  @override
  Map<String, Object?> toJson() {
    return {...super.toJson(), 'body': body};
  }
}

class ReviewStageRequestCommand {
  final String creatorId;
  final bool approved;

  const ReviewStageRequestCommand({
    required this.creatorId,
    required this.approved,
  });

  Map<String, Object?> toJson() {
    return {'creatorId': creatorId, 'approved': approved};
  }
}

class LiveRoom {
  final String id;
  final int roomNumber;
  final String title;
  final String creatorId;
  final String visibility;
  final String mode;
  final bool threadOnly;
  final bool supportMode;
  final String platform;
  final List<LiveRoomParticipant> participants;
  final int participantCount;
  final LiveRoomStage stage;
  final List<LiveRoomRequest> requests;
  final List<LiveRoomThreadMessage> thread;
  final LiveRoomTippingInfo? tipping;
  final String createdAt;

  const LiveRoom({
    required this.id,
    required this.roomNumber,
    required this.title,
    required this.creatorId,
    required this.visibility,
    required this.mode,
    required this.threadOnly,
    required this.supportMode,
    required this.platform,
    required this.participants,
    required this.participantCount,
    required this.stage,
    required this.requests,
    required this.thread,
    required this.createdAt,
    this.tipping,
  });

  factory LiveRoom.fromJson(Map<String, Object?> json) {
    final tippingJson = ApiJson.optionalMap(json['tipping']);

    return LiveRoom(
      id: ApiJson.stringValue(json['id']),
      roomNumber: ApiJson.intValue(json['roomNumber']),
      title: ApiJson.stringValue(json['title']),
      creatorId: ApiJson.stringValue(json['creatorId']),
      visibility: ApiJson.stringValue(json['visibility']),
      mode: ApiJson.stringValue(json['mode']),
      threadOnly: ApiJson.boolValue(json['threadOnly']),
      supportMode: ApiJson.boolValue(json['supportMode']),
      platform: ApiJson.stringValue(json['platform'], 'LifeNest'),
      participants: ApiJson.mapList(
        json['participants'],
      ).map(LiveRoomParticipant.fromJson).toList(growable: false),
      participantCount: ApiJson.intValue(json['participantCount']),
      stage: LiveRoomStage.fromJson(ApiJson.map(json['stage'])),
      requests: ApiJson.mapList(
        json['requests'],
      ).map(LiveRoomRequest.fromJson).toList(growable: false),
      thread: ApiJson.mapList(
        json['thread'],
      ).map(LiveRoomThreadMessage.fromJson).toList(growable: false),
      tipping: tippingJson == null
          ? null
          : LiveRoomTippingInfo.fromJson(tippingJson),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
  }
}

class LiveRoomParticipant {
  final String userId;
  final String alias;
  final String displayName;
  final String role;
  final bool audioEnabled;
  final bool handRaised;
  final String joinedAt;

  const LiveRoomParticipant({
    required this.userId,
    required this.alias,
    required this.displayName,
    required this.role,
    required this.audioEnabled,
    required this.handRaised,
    required this.joinedAt,
  });

  factory LiveRoomParticipant.fromJson(Map<String, Object?> json) {
    return LiveRoomParticipant(
      userId: ApiJson.stringValue(json['userId']),
      alias: ApiJson.stringValue(json['alias']),
      displayName: ApiJson.stringValue(json['displayName']),
      role: ApiJson.stringValue(json['role']),
      audioEnabled: ApiJson.boolValue(json['audioEnabled']),
      handRaised: ApiJson.boolValue(json['handRaised']),
      joinedAt: ApiJson.stringValue(json['joinedAt']),
    );
  }
}

class LiveRoomStage {
  final String ownerId;
  final List<String> speakerIds;
  final int pendingRequestCount;

  const LiveRoomStage({
    required this.ownerId,
    required this.speakerIds,
    required this.pendingRequestCount,
  });

  factory LiveRoomStage.fromJson(Map<String, Object?> json) {
    return LiveRoomStage(
      ownerId: ApiJson.stringValue(json['ownerId']),
      speakerIds: ApiJson.stringList(json['speakerIds']),
      pendingRequestCount: ApiJson.intValue(json['pendingRequestCount']),
    );
  }
}

class LiveRoomRequest {
  final String id;
  final String roomId;
  final String userId;
  final String type;
  final String status;
  final String createdAt;
  final String? reviewedAt;
  final String? reviewedBy;

  const LiveRoomRequest({
    required this.id,
    required this.roomId,
    required this.userId,
    required this.type,
    required this.status,
    required this.createdAt,
    this.reviewedAt,
    this.reviewedBy,
  });

  factory LiveRoomRequest.fromJson(Map<String, Object?> json) {
    return LiveRoomRequest(
      id: ApiJson.stringValue(json['id']),
      roomId: ApiJson.stringValue(json['roomId']),
      userId: ApiJson.stringValue(json['userId']),
      type: ApiJson.stringValue(json['type']),
      status: ApiJson.stringValue(json['status']),
      createdAt: ApiJson.stringValue(json['createdAt']),
      reviewedAt: ApiJson.optionalString(json['reviewedAt']),
      reviewedBy: ApiJson.optionalString(json['reviewedBy']),
    );
  }
}

class LiveRoomThreadMessage {
  final String id;
  final String roomId;
  final String authorId;
  final String authorAlias;
  final String body;
  final String createdAt;

  const LiveRoomThreadMessage({
    required this.id,
    required this.roomId,
    required this.authorId,
    required this.authorAlias,
    required this.body,
    required this.createdAt,
  });

  factory LiveRoomThreadMessage.fromJson(Map<String, Object?> json) {
    return LiveRoomThreadMessage(
      id: ApiJson.stringValue(json['id']),
      roomId: ApiJson.stringValue(json['roomId']),
      authorId: ApiJson.stringValue(json['authorId']),
      authorAlias: ApiJson.stringValue(json['authorAlias']),
      body: ApiJson.stringValue(json['body']),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
  }
}

class LiveRoomTippingInfo {
  final String label;
  final String action;
  final List<String> providers;

  const LiveRoomTippingInfo({
    required this.label,
    required this.action,
    required this.providers,
  });

  factory LiveRoomTippingInfo.fromJson(Map<String, Object?> json) {
    return LiveRoomTippingInfo(
      label: ApiJson.stringValue(json['label']),
      action: ApiJson.stringValue(json['action']),
      providers: ApiJson.stringList(json['providers']),
    );
  }
}

class LiveRoomJoinResult {
  final String event;
  final LiveRoom room;
  final LiveRoomParticipant participant;

  const LiveRoomJoinResult({
    required this.event,
    required this.room,
    required this.participant,
  });

  factory LiveRoomJoinResult.fromJson(Map<String, Object?> json) {
    return LiveRoomJoinResult(
      event: ApiJson.stringValue(json['event']),
      room: LiveRoom.fromJson(ApiJson.map(json['room'])),
      participant: LiveRoomParticipant.fromJson(
        ApiJson.map(json['participant']),
      ),
    );
  }
}

class LiveRoomThreadMessageResult {
  final String event;
  final String roomId;
  final LiveRoomThreadMessage message;

  const LiveRoomThreadMessageResult({
    required this.event,
    required this.roomId,
    required this.message,
  });

  factory LiveRoomThreadMessageResult.fromJson(Map<String, Object?> json) {
    return LiveRoomThreadMessageResult(
      event: ApiJson.stringValue(json['event']),
      roomId: ApiJson.stringValue(json['roomId']),
      message: LiveRoomThreadMessage.fromJson(ApiJson.map(json['message'])),
    );
  }
}

class LiveRoomRequestResult {
  final String event;
  final String roomId;
  final String? stageOwnerId;
  final LiveRoomRequest request;
  final LiveRoomParticipant? participant;

  const LiveRoomRequestResult({
    required this.event,
    required this.roomId,
    required this.request,
    this.stageOwnerId,
    this.participant,
  });

  factory LiveRoomRequestResult.fromJson(Map<String, Object?> json) {
    final participantJson = ApiJson.optionalMap(json['participant']);

    return LiveRoomRequestResult(
      event: ApiJson.stringValue(json['event']),
      roomId: ApiJson.stringValue(json['roomId']),
      stageOwnerId: ApiJson.optionalString(json['stageOwnerId']),
      request: LiveRoomRequest.fromJson(ApiJson.map(json['request'])),
      participant: participantJson == null
          ? null
          : LiveRoomParticipant.fromJson(participantJson),
    );
  }
}
