import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../models/direct_message.dart';

class MessagesRepository {
  const MessagesRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<List<DirectMessageThreadSummary>> listInbox() async {
    final response = await _apiClient.get(LifeNestApiEndpoints.directMessages);
    final threads = ApiJson.map(response.body)['threads'];
    if (threads is! Iterable) {
      return const <DirectMessageThreadSummary>[];
    }

    return List<DirectMessageThreadSummary>.unmodifiable(
      threads
          .map(ApiJson.map)
          .map(DirectMessageThreadSummary.fromJson)
          .where((thread) => thread.id.isNotEmpty),
    );
  }

  Future<DirectMessageThread> openThread({
    required List<String> participantIds,
    String? body,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.directMessages,
      body: <String, Object?>{
        'participantIds': participantIds
            .map((id) => id.trim())
            .where((id) => id.isNotEmpty)
            .toList(growable: false),
        if (_optionalText(body) case final value?) 'body': value,
      },
    );
    return DirectMessageThread.fromJson(ApiJson.map(response.body));
  }

  Future<DirectMessageThread> getThread(String threadId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.directMessageThread(threadId),
    );
    return DirectMessageThread.fromJson(ApiJson.map(response.body));
  }

  Future<DirectMessageThread> markRead(String threadId) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.directMessageMarkRead(threadId),
    );
    return DirectMessageThread.fromJson(ApiJson.map(response.body));
  }

  Future<DirectMessage> sendMessage({
    required String threadId,
    required String body,
  }) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.directMessageSend(threadId),
      body: <String, Object?>{'body': body.trim()},
    );
    final root = ApiJson.map(response.body);
    final message = root['message'] ?? root;
    return DirectMessage.fromJson(ApiJson.map(message));
  }
}

bool directMessagesUnauthorized(Object error) {
  return error is ApiRequestException &&
      (error.response.statusCode == 401 || error.response.statusCode == 403);
}

bool directMessagesMissing(Object error) {
  return error is ApiRequestException && error.response.statusCode == 404;
}

String? _optionalText(String? value) {
  final normalized = value?.trim();
  if (normalized == null || normalized.isEmpty) {
    return null;
  }
  return normalized;
}
