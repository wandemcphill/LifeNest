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

  Future<AnonymousThreadRead> readAnonymousThread(String threadId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.supportGroup(threadId),
    );
    return AnonymousThreadRead.fromJson(
      ApiJson.map(response.body),
      fallbackId: threadId,
    );
  }

  Future<RedactedSupportMessage> postAnonymousMessage(
    String threadId, {
    required String body,
    String? userId,
  }) async {
    final accountId = userId?.trim() ?? '';
    final response = await _apiClient.post(
      LifeNestApiEndpoints.supportGroupAnonymousMessages(threadId),
      body: {
        'body': body,
        'anonymous': true,
        'threadOnly': true,
        if (accountId.isNotEmpty) 'userId': accountId,
      },
    );
    final json = ApiJson.map(response.body);
    final message = ApiJson.optionalMap(json['message']) ?? json;
    return RedactedSupportMessage.fromJson(message);
  }

  Future<CommunitySupportThreadReceipt> openCommunitySupportThread({
    String? district,
  }) async {
    final districtId = district?.trim() ?? '';
    final response = await _apiClient.post(
      LifeNestApiEndpoints.communitySupportThreads,
      body: {
        'anonymous': true,
        'threadOnly': true,
        if (districtId.isNotEmpty) 'district': districtId,
      },
    );
    return CommunitySupportThreadReceipt.fromJson(ApiJson.map(response.body));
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

/// Public label for an anonymous thread.
///
/// Names, emails, phone numbers, and account ids are never returned.
String anonymousParticipantLabel(Map<String, Object?> json) {
  final alias = _firstText(json['authorAlias'], json['alias']);
  if (!_safeAlias(alias)) {
    return 'Anonymous';
  }
  return alias;
}

bool _safeAlias(String value) {
  if (value.isEmpty || value.contains('@')) {
    return false;
  }
  return !RegExp(r'\d{7,}').hasMatch(value);
}

String _firstText(Object? primary, Object? fallback) {
  final first = ApiJson.stringValue(primary).trim();
  if (first.isNotEmpty) {
    return first;
  }
  return ApiJson.stringValue(fallback).trim();
}

class RedactedSupportMessage {
  const RedactedSupportMessage({
    required this.id,
    required this.label,
    required this.body,
    required this.createdAt,
  });

  final String id;
  final String label;
  final String body;
  final String createdAt;

  factory RedactedSupportMessage.fromJson(Map<String, Object?> json) {
    return RedactedSupportMessage(
      id: ApiJson.stringValue(json['id']),
      label: anonymousParticipantLabel(json),
      body: _firstText(json['body'], json['message']),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
  }
}

class AnonymousThreadRead {
  const AnonymousThreadRead({
    required this.threadId,
    required this.title,
    required this.messages,
  });

  final String threadId;
  final String title;
  final List<RedactedSupportMessage> messages;

  factory AnonymousThreadRead.fromJson(
    Map<String, Object?> json, {
    required String fallbackId,
  }) {
    final messages = <RedactedSupportMessage>[
      for (final item in ApiJson.mapList(json['thread'] ?? json['messages']))
        RedactedSupportMessage.fromJson(item),
    ];
    final id = ApiJson.stringValue(json['id']).trim();
    return AnonymousThreadRead(
      threadId: id.isEmpty ? fallbackId : id,
      title: ApiJson.stringValue(json['title']).trim(),
      messages: List<RedactedSupportMessage>.unmodifiable(messages),
    );
  }
}

class CommunitySupportThreadReceipt {
  const CommunitySupportThreadReceipt({
    required this.anonymous,
    required this.participantNamesHidden,
    required this.threadOnly,
    required this.district,
    required this.messages,
  });

  final bool? anonymous;
  final bool? participantNamesHidden;
  final bool? threadOnly;
  final String district;
  final List<RedactedSupportMessage> messages;

  factory CommunitySupportThreadReceipt.fromJson(Map<String, Object?> json) {
    return CommunitySupportThreadReceipt(
      anonymous: json.containsKey('anonymous')
          ? ApiJson.boolValue(json['anonymous'])
          : null,
      participantNamesHidden: json.containsKey('participantNamesHidden')
          ? ApiJson.boolValue(json['participantNamesHidden'])
          : null,
      threadOnly: json.containsKey('threadOnly')
          ? ApiJson.boolValue(json['threadOnly'])
          : null,
      district: ApiJson.stringValue(json['district']).trim(),
      messages: List<RedactedSupportMessage>.unmodifiable([
        for (final item in ApiJson.mapList(json['messages'] ?? json['thread']))
          RedactedSupportMessage.fromJson(item),
      ]),
    );
  }
}
