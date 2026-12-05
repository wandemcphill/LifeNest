import '../../../core/network/api_json.dart';

class DirectMessage {
  const DirectMessage({
    required this.id,
    required this.threadId,
    required this.senderId,
    required this.body,
    required this.createdAt,
  });

  final String id;
  final String threadId;
  final String senderId;
  final String body;
  final String createdAt;

  factory DirectMessage.fromJson(Map<String, Object?> json) {
    return DirectMessage(
      id: ApiJson.stringValue(json['id']),
      threadId: ApiJson.stringValue(json['threadId']),
      senderId: ApiJson.stringValue(json['senderId']),
      body: ApiJson.stringValue(json['body']),
      createdAt: ApiJson.stringValue(json['createdAt']),
    );
  }
}

class DirectMessageThreadSummary {
  const DirectMessageThreadSummary({
    required this.id,
    required this.participantIds,
    required this.createdAt,
    required this.updatedAt,
    this.lastMessage,
    this.unreadCount = 0,
  });

  final String id;
  final List<String> participantIds;
  final String createdAt;
  final String updatedAt;
  final DirectMessage? lastMessage;
  final int unreadCount;

  factory DirectMessageThreadSummary.fromJson(Map<String, Object?> json) {
    final lastMessage = json['lastMessage'];
    return DirectMessageThreadSummary(
      id: ApiJson.stringValue(json['id']),
      participantIds: directMessageParticipantIds(json['participants']),
      createdAt: ApiJson.stringValue(json['createdAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
      lastMessage: lastMessage is Map
          ? DirectMessage.fromJson(ApiJson.map(lastMessage))
          : null,
      unreadCount: ApiJson.intValue(json['unreadCount']),
    );
  }

  String get title {
    if (participantIds.isEmpty) {
      return 'Direct message';
    }
    return participantIds.join(', ');
  }

  bool get hasUnread => unreadCount > 0;
}

class DirectMessageThread {
  const DirectMessageThread({
    required this.id,
    required this.participantIds,
    required this.messages,
    required this.createdAt,
    required this.updatedAt,
    this.unreadCount = 0,
    this.lastReadAt,
  });

  final String id;
  final List<String> participantIds;
  final List<DirectMessage> messages;
  final String createdAt;
  final String updatedAt;
  final int unreadCount;
  final String? lastReadAt;

  factory DirectMessageThread.fromJson(Map<String, Object?> json) {
    final rawMessages = json['messages'];
    return DirectMessageThread(
      id: ApiJson.stringValue(json['id']),
      participantIds: directMessageParticipantIds(json['participants']),
      messages: rawMessages is Iterable
          ? List<DirectMessage>.unmodifiable(
              rawMessages
                  .map(ApiJson.map)
                  .map(DirectMessage.fromJson)
                  .where((message) => message.id.isNotEmpty),
            )
          : const <DirectMessage>[],
      createdAt: ApiJson.stringValue(json['createdAt']),
      updatedAt: ApiJson.stringValue(json['updatedAt']),
      unreadCount: ApiJson.intValue(json['unreadCount']),
      lastReadAt: ApiJson.optionalString(json['lastReadAt']),
    );
  }

  String get title {
    if (participantIds.isEmpty) {
      return 'Direct message';
    }
    return participantIds.join(', ');
  }
}

List<String> directMessageParticipantIds(Object? value) {
  if (value is! Iterable) {
    return const <String>[];
  }

  final ids = <String>[];
  for (final item in value) {
    if (item is String) {
      final id = item.trim();
      if (id.isNotEmpty) {
        ids.add(id);
      }
      continue;
    }
    if (item is Map) {
      final id = ApiJson.stringValue(item['userId']).trim();
      if (id.isNotEmpty) {
        ids.add(id);
      }
    }
  }

  return List<String>.unmodifiable(ids);
}
