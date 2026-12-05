import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/messages/data/messages_repository.dart';
import 'package:lifenest_mobile/features/messages/models/direct_message.dart';

void main() {
  test('inbox request reads threads and does not invent a conversation', () async {
    final apiClient = _FakeApiClient(
      getBody: const <String, Object?>{'threads': <Object>[]},
    );
    final repository = MessagesRepository(apiClient);

    final threads = await repository.listInbox();

    expect(apiClient.lastGetPath, LifeNestApiEndpoints.directMessages);
    expect(threads, isEmpty);
  });

  test('thread reads and sends use the message endpoints', () async {
    final apiClient = _FakeApiClient(
      getBody: <String, Object?>{
        'id': 'thread-1',
        'participants': <Map<String, Object?>>[
          <String, Object?>{'userId': 'user-1'},
          <String, Object?>{'userId': 'user-2'},
        ],
        'messages': <Map<String, Object?>>[
          <String, Object?>{
            'id': 'message-1',
            'threadId': 'thread-1',
            'senderId': 'user-2',
            'body': 'Hello',
            'createdAt': '2026-12-05T08:00:00.000Z',
          },
        ],
        'createdAt': '2026-12-05T08:00:00.000Z',
        'updatedAt': '2026-12-05T08:00:00.000Z',
      },
      postBody: <String, Object?>{
        'id': 'message-2',
        'threadId': 'thread-1',
        'senderId': 'user-1',
        'body': 'Reply',
        'createdAt': '2026-12-05T08:01:00.000Z',
      },
    );
    final repository = MessagesRepository(apiClient);

    final thread = await repository.getThread('thread-1');
    final sent = await repository.sendMessage(
      threadId: 'thread-1',
      body: ' Reply ',
    );

    expect(
      apiClient.lastGetPath,
      LifeNestApiEndpoints.directMessageThread('thread-1'),
    );
    expect(
      apiClient.lastPostPath,
      LifeNestApiEndpoints.directMessageSend('thread-1'),
    );
    expect(apiClient.lastPostBody, <String, Object?>{'body': 'Reply'});
    expect(thread.messages, hasLength(1));
    expect(thread.messages.single.senderId, 'user-2');
    expect(sent.senderId, 'user-1');
    expect(sent.body, 'Reply');
  });

  test('a missing threads list stays empty', () async {
    final repository = MessagesRepository(
      _FakeApiClient(getBody: const <String, Object?>{'ok': true}),
    );

    expect(await repository.listInbox(), isEmpty);
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBody, this.postBody})
    : super(baseUri: Uri.parse('http://localhost/api'));

  final Object? getBody;
  final Object? postBody;
  String? lastGetPath;
  String? lastPostPath;
  Object? lastPostBody;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastGetPath = path;
    return ApiResponse(
      uri: Uri.parse('http://localhost/api$path'),
      statusCode: 200,
      headers: const <String, List<String>>{},
      body: getBody,
      rawBody: '',
    );
  }

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastPostPath = path;
    lastPostBody = body;
    return ApiResponse(
      uri: Uri.parse('http://localhost/api$path'),
      statusCode: 200,
      headers: const <String, List<String>>{},
      body: postBody,
      rawBody: '',
    );
  }
}
