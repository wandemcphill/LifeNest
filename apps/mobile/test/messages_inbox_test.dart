import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_registry.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/messages/data/messages_repository.dart';
import 'package:lifenest_mobile/features/messages/models/direct_message.dart';
import 'package:lifenest_mobile/features/messages/ui/direct_message_thread_screen.dart';
import 'package:lifenest_mobile/features/messages/ui/messages_inbox_screen.dart';

void main() {
  testWidgets('messages inbox stays unavailable without a repository', (
    tester,
  ) async {
    await tester.pumpWidget(const MaterialApp(home: MessagesInboxScreen()));

    expect(find.text('Messages unavailable'), findsOneWidget);
    expect(find.byType(ListTile), findsNothing);
    expect(find.text('Ada'), findsNothing);
    expect(find.text('Anonymous User 1'), findsNothing);
  });

  testWidgets('messages inbox is empty when the account has no threads', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(home: MessagesInboxScreen(repository: _InboxRepository())),
    );
    await tester.pumpAndSettle();

    expect(find.text('No messages'), findsOneWidget);
    expect(find.text('Anonymous User 1'), findsNothing);
    expect(find.text('Ada'), findsNothing);
    expect(find.byType(ListTile), findsNothing);
  });

  testWidgets('messages inbox reports offline without inventing threads', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: MessagesInboxScreen(
          repository: _InboxRepository(error: StateError('offline')),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('You are offline'), findsOneWidget);
    expect(
      find.text(
        'Messages could not be loaded. Nothing was invented in their place.',
      ),
      findsOneWidget,
    );
    expect(find.text('No messages'), findsNothing);
    expect(find.text('Anonymous User 1'), findsNothing);
  });

  testWidgets('messages inbox stays closed when the request is unauthorized', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: MessagesInboxScreen(
          repository: _InboxRepository(error: _unauthorized()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Sign in required'), findsOneWidget);
    expect(
      find.text('Direct messages stay closed until this account is signed in.'),
      findsOneWidget,
    );
    expect(find.byKey(const ValueKey('direct-message-open')), findsNothing);
    expect(find.text('Anonymous User 1'), findsNothing);
  });

  testWidgets('messages inbox lists only threads the repository returned', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: MessagesInboxScreen(
          repository: _InboxRepository(
            threads: const <DirectMessageThreadSummary>[
              DirectMessageThreadSummary(
                id: 'thread-1',
                participantIds: <String>['user-1', 'user-2'],
                createdAt: '2026-12-05T08:00:00.000Z',
                updatedAt: '2026-12-05T08:00:00.000Z',
                lastMessage: DirectMessage(
                  id: 'message-1',
                  threadId: 'thread-1',
                  senderId: 'user-2',
                  body: 'Hello from the thread',
                  createdAt: '2026-12-05T08:00:00.000Z',
                ),
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('user-1, user-2'), findsOneWidget);
    expect(find.text('Hello from the thread'), findsOneWidget);
    expect(find.text('Anonymous User 1'), findsNothing);
  });

  test('direct message thread route is a concrete screen', () {
    final resolution = LifeNestUiRouteRegistry.resolve('/messages/thread-1');

    expect(resolution.isFallback, isFalse);
    expect(resolution.route.screenId, 'S091');
    expect(LifeNestRouteDispatcher.routesToPreview(resolution), isFalse);

    final surface = LifeNestRouteDispatcher.buildRoute(
      resolution,
      routeLocation: '/messages/thread-1',
    );
    expect(surface, isA<LifeNestRoutedSurfaceFrame>());
    expect(
      (surface as LifeNestRoutedSurfaceFrame).child,
      isA<DirectMessageThreadScreen>(),
    );
  });
}

class _InboxRepository extends MessagesRepository {
  _InboxRepository({
    this.threads = const <DirectMessageThreadSummary>[],
    this.error,
  }) : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final List<DirectMessageThreadSummary> threads;
  final Object? error;

  @override
  Future<List<DirectMessageThreadSummary>> listInbox() async {
    final error = this.error;
    if (error != null) {
      throw error;
    }
    return threads;
  }
}

ApiRequestException _unauthorized() {
  return ApiRequestException(
    ApiResponse(
      uri: Uri.parse('http://localhost/api/messages'),
      statusCode: 401,
      headers: const <String, List<String>>{},
      body: const <String, Object?>{
        'message': 'Direct messages require a signed-in user.',
      },
      rawBody: '',
    ),
  );
}
