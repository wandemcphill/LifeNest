import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

class SupportGroupRepository {
  final ApiClient _apiClient;

  const SupportGroupRepository(this._apiClient);

  Future<List<SupportGroup>> listSupportGroups() async {
    final response = await _apiClient.get(LifeNestApiRoutes.supportGroups);

    return ApiJson.mapList(
      response.body,
    ).map(SupportGroup.fromJson).toList(growable: false);
  }

  Future<SupportGroup> getSupportGroup(String groupId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.supportGroup(groupId),
    );

    return SupportGroup.fromJson(ApiJson.map(response.body));
  }

  Future<SupportGroup> createSupportGroup(
    CreateSupportGroupRequest request,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiRoutes.supportGroups,
      body: request.toJson(),
    );

    return SupportGroup.fromJson(ApiJson.map(response.body));
  }

  Future<SupportGroupJoinResult> joinSupportGroup(
    String groupId,
    SupportParticipantCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.supportGroupJoin(groupId),
      body: command.toJson(),
    );

    return SupportGroupJoinResult.fromJson(ApiJson.map(response.body));
  }

  Future<SupportThreadMessageResult> createThreadMessage(
    String groupId,
    SupportThreadMessageCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.supportGroupThreads(groupId),
      body: command.toJson(),
    );

    return SupportThreadMessageResult.fromJson(ApiJson.map(response.body));
  }

  Future<SupportThreadMessageResult> createAnonymousMessage(
    String groupId,
    SupportThreadMessageCommand command,
  ) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.supportGroupAnonymousMessages(groupId),
      body: command.toJson(),
    );

    return SupportThreadMessageResult.fromJson(ApiJson.map(response.body));
  }
}

class CreateSupportGroupRequest {
  final String title;

  const CreateSupportGroupRequest({required this.title});

  Map<String, Object?> toJson() {
    return {'title': title};
  }
}

class SupportParticipantCommand {
  final String userId;
  final String? name;
  final String? alias;

  const SupportParticipantCommand({
    required this.userId,
    this.name,
    this.alias,
  });

  Map<String, Object?> toJson() {
    return {
      'userId': userId,
      if (name != null) 'name': name,
      if (alias != null) 'alias': alias,
    };
  }
}

class SupportThreadMessageCommand extends SupportParticipantCommand {
  final String body;

  const SupportThreadMessageCommand({
    required super.userId,
    required this.body,
    super.name,
    super.alias,
  });

  @override
  Map<String, Object?> toJson() {
    return {...super.toJson(), 'body': body};
  }
}

class SupportGroup {
  final String id;
  final String title;
  final String platform;
  final bool threadOnly;
  final bool participantNamesHidden;
  final bool anonymousAliases;
  final List<SupportParticipant> participants;
  final int participantCount;
  final List<SupportThreadMessage> thread;
  final SupportTippingInfo? tipping;
  final String createdAt;

  const SupportGroup({
    required this.id,
    required this.title,
    required this.platform,
    required this.threadOnly,
    required this.participantNamesHidden,
    required this.anonymousAliases,
    required this.participants,
    required this.participantCount,
    required this.thread,
    required this.createdAt,
    this.tipping,
  });

  factory SupportGroup.fromJson(Map<String, Object?> json) {
    final tippingJson = ApiJson.optionalMap(json['tipping']);

    return SupportGroup(
      id: ApiJson.stringValue(json['id']),
      title: ApiJson.stringValue(json['title']),
      platform: ApiJson.stringValue(json['platform'], 'LifeNest'),
      threadOnly: ApiJson.boolValue(json['threadOnly']),
      participantNamesHidden: ApiJson.boolValue(json['participantNamesHidden']),
      anonymousAliases: ApiJson.boolValue(json['anonymousAliases']),
      participants: ApiJson.mapList(
        json['participants'],
      ).map(SupportParticipant.fromJson).toList(growable: false),
      participantCount: ApiJson.intValue(json['participantCount']),
      thread: ApiJson.mapList(
        json['thread'],
      ).map(SupportThreadMessage.fromJson).toList(growable: false),
      tipping: tippingJson == null
          ? null
          : SupportTippingInfo.fromJson(tippingJson),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
  }
}

class SupportParticipant {
  final String userId;
  final String alias;
  final String displayName;
  final bool nameHidden;
  final String joinedAt;

  const SupportParticipant({
    required this.userId,
    required this.alias,
    required this.displayName,
    required this.nameHidden,
    required this.joinedAt,
  });

  factory SupportParticipant.fromJson(Map<String, Object?> json) {
    return SupportParticipant(
      userId: ApiJson.stringValue(json['userId']),
      alias: ApiJson.stringValue(json['alias']),
      displayName: ApiJson.stringValue(json['displayName']),
      nameHidden: ApiJson.boolValue(json['nameHidden'], true),
      joinedAt: ApiJson.stringValue(json['joinedAt']),
    );
  }
}

class SupportThreadMessage {
  final String id;
  final String groupId;
  final String authorId;
  final String authorAlias;
  final String body;
  final String createdAt;

  const SupportThreadMessage({
    required this.id,
    required this.groupId,
    required this.authorId,
    required this.authorAlias,
    required this.body,
    required this.createdAt,
  });

  factory SupportThreadMessage.fromJson(Map<String, Object?> json) {
    return SupportThreadMessage(
      id: ApiJson.stringValue(json['id']),
      groupId: ApiJson.stringValue(json['groupId']),
      authorId: ApiJson.stringValue(json['authorId']),
      authorAlias: ApiJson.stringValue(json['authorAlias']),
      body: ApiJson.stringValue(json['body']),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
  }
}

class SupportTippingInfo {
  final String label;
  final String action;
  final List<String> providers;

  const SupportTippingInfo({
    required this.label,
    required this.action,
    required this.providers,
  });

  factory SupportTippingInfo.fromJson(Map<String, Object?> json) {
    return SupportTippingInfo(
      label: ApiJson.stringValue(json['label']),
      action: ApiJson.stringValue(json['action']),
      providers: ApiJson.stringList(json['providers']),
    );
  }
}

class SupportGroupJoinResult {
  final String event;
  final SupportGroup group;
  final SupportParticipant participant;

  const SupportGroupJoinResult({
    required this.event,
    required this.group,
    required this.participant,
  });

  factory SupportGroupJoinResult.fromJson(Map<String, Object?> json) {
    return SupportGroupJoinResult(
      event: ApiJson.stringValue(json['event']),
      group: SupportGroup.fromJson(ApiJson.map(json['group'])),
      participant: SupportParticipant.fromJson(
        ApiJson.map(json['participant']),
      ),
    );
  }
}

class SupportThreadMessageResult {
  final String event;
  final String groupId;
  final SupportThreadMessage message;

  const SupportThreadMessageResult({
    required this.event,
    required this.groupId,
    required this.message,
  });

  factory SupportThreadMessageResult.fromJson(Map<String, Object?> json) {
    return SupportThreadMessageResult(
      event: ApiJson.stringValue(json['event']),
      groupId: ApiJson.stringValue(json['groupId']),
      message: SupportThreadMessage.fromJson(ApiJson.map(json['message'])),
    );
  }
}
