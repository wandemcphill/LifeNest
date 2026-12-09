import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/notifications/data/notifications_repository.dart';
import 'package:lifenest_mobile/features/notifications/notification_screen.dart';
import 'package:lifenest_mobile/features/notifications/models/lifenest_notification.dart';

void main() {
  testWidgets('fails closed when no repository is supplied', (
    tester,
  ) async {
    await tester.pumpWidget(const MaterialApp(home: NotificationScreen()));

    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('Notifications unavailable'), findsOneWidget);
    expect(find.text('Hormonal Balance Masterclass'), findsNothing);
    expect(
      find.text('You received NGN 5,000 through appreciation'),
      findsNothing,
    );
    expect(find.text('Wallet update'), findsNothing);
  });

  testWidgets('surfaces pacing, quiet hours, safety, and creator tags', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1000, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final repository = _FakeNotificationsRepository(
      notifications: <LifeNestNotification>[
        LifeNestNotification.fromJson(
          _notificationJson(
            id: 'notification-deferred',
            title: 'Support thread reply',
            body: 'A peer replied in your circle.',
            tags: const <String>['support'],
            quietHoursActive: true,
            quietHoursTimezone: 'Africa/Lagos',
            deferred: true,
            deferUntil: '2026-05-29T06:00:00.000Z',
          ),
        ),
        LifeNestNotification.fromJson(
          _notificationJson(
            id: 'notification-safety',
            type: 'moderation_alert',
            title: 'Safety review',
            body: 'A safety review needs immediate attention.',
            priority: 'urgent',
            tags: const <String>['moderation', 'medical_safety'],
            safetyCritical: true,
            quietHoursActive: true,
            deferPolicy: 'defer_unless_safety_critical',
            overrideReason: 'safety_critical',
            status: 'delivered',
          ),
        ),
        LifeNestNotification.fromJson(
          _notificationJson(
            id: 'notification-creator',
            type: 'creator_action',
            title: 'Creator activity',
            body: 'Someone sent appreciation for your replay.',
            tags: const <String>['creator_action', 'creator_tip'],
          ),
        ),
      ],
    );

    await tester.pumpWidget(
      MaterialApp(
        home: NotificationScreen(repository: repository, userId: 'user-1'),
      ),
    );
    await tester.pumpAndSettle();

    expect(repository.lastUserId, 'user-1');
    expect(find.text('Emotionally paced inbox'), findsOneWidget);
    expect(
      find.text(
        'Quiet updates wait gently; safety and creator economy actions stay visible when they need attention.',
      ),
      findsOneWidget,
    );
    expect(find.text('2 quiet-hour aware'), findsOneWidget);
    expect(find.text('1 deferred'), findsOneWidget);
    expect(find.text('1 safety visible'), findsOneWidget);
    expect(find.text('1 creator actions'), findsOneWidget);

    expect(find.text('Support thread reply'), findsOneWidget);
    expect(find.text('Deferred'), findsOneWidget);
    expect(
      find.text('Quiet hours active: waits until 2026-05-29 06:00 UTC.'),
      findsOneWidget,
    );

    expect(find.text('Safety review'), findsOneWidget);
    expect(find.text('Safety critical'), findsOneWidget);
    expect(
      find.text('Quiet hours override: delivered for safety.'),
      findsOneWidget,
    );

    expect(find.text('Creator activity'), findsOneWidget);
    expect(find.text('Creator appreciation'), findsOneWidget);
  });

  testWidgets('opens routed destinations from notification metadata', (
    tester,
  ) async {
    final repository = _FakeNotificationsRepository(
      notifications: <LifeNestNotification>[
        LifeNestNotification.fromJson(
          _notificationJson(
            id: 'notification-route',
            title: 'Room is live',
            body: 'Open the live room route.',
            metadata: const <String, Object?>{'roomId': 'room-42'},
          ),
        ),
      ],
    );

    await tester.pumpWidget(
      MaterialApp(
        routes: <String, WidgetBuilder>{
          '/live/rooms/room-42': (_) => const Scaffold(
                body: Text('Room 42 route'),
              ),
        },
        home: NotificationScreen(repository: repository, userId: 'user-1'),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Room is live'));
    await tester.pumpAndSettle();

    expect(find.text('Room 42 route'), findsOneWidget);
  });

  testWidgets('a failed delivery is recorded and the alert is not marked read', (
    tester,
  ) async {
    final repository = _FakeNotificationsRepository(
      failDelivery: true,
      notifications: <LifeNestNotification>[
        LifeNestNotification.fromJson(
          _notificationJson(
            id: 'notification-route',
            title: 'Room is live',
            body: 'Open the live room route.',
            metadata: const <String, Object?>{'roomId': 'room-42'},
          ),
        ),
      ],
    );

    await tester.pumpWidget(
      MaterialApp(
        routes: <String, WidgetBuilder>{
          '/live/rooms/room-42': (_) => const Scaffold(
                body: Text('Room 42 route'),
              ),
        },
        home: NotificationScreen(repository: repository, userId: 'user-1'),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Room is live'));
    await tester.pumpAndSettle();

    expect(repository.delivered, ['notification-route']);
    expect(repository.failed, ['notification-route']);
    expect(repository.failureReasons, ['delivery_ack_failed']);
    expect(repository.read, isEmpty);
    expect(find.text('Room 42 route'), findsOneWidget);
  });

  testWidgets('a delivered alert is marked read and is not recorded as failed', (
    tester,
  ) async {
    final repository = _FakeNotificationsRepository(
      notifications: <LifeNestNotification>[
        LifeNestNotification.fromJson(
          _notificationJson(
            id: 'notification-route',
            title: 'Room is live',
            body: 'Open the live room route.',
            metadata: const <String, Object?>{'roomId': 'room-42'},
          ),
        ),
      ],
    );

    await tester.pumpWidget(
      MaterialApp(
        routes: <String, WidgetBuilder>{
          '/live/rooms/room-42': (_) => const Scaffold(
                body: Text('Room 42 route'),
              ),
        },
        home: NotificationScreen(repository: repository, userId: 'user-1'),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Room is live'));
    await tester.pumpAndSettle();

    expect(repository.delivered, ['notification-route']);
    expect(repository.read, ['notification-route']);
    expect(repository.failed, isEmpty);
    expect(find.text('Room 42 route'), findsOneWidget);
  });
}

Map<String, Object?> _notificationJson({
  String id = 'notification-1',
  String userId = 'user-1',
  String type = 'support_thread_update',
  String title = 'LifeNest update',
  String body = 'You have a new LifeNest update.',
  String priority = 'normal',
  List<String> tags = const <String>['support'],
  bool safetyCritical = false,
  String deferPolicy = 'respect_quiet_hours',
  bool quietHoursActive = false,
  String? quietHoursTimezone,
  bool deferred = false,
  String? deferUntil,
  String? overrideReason,
  String status = 'queued',
  Map<String, Object?>? metadata,
}) {
  return <String, Object?>{
    'id': id,
    'userId': userId,
    'type': type,
    'title': title,
    'body': body,
    'channels': const <String>['in_app', 'push'],
    'priority': priority,
    'tags': tags,
    'safetyCritical': safetyCritical,
    'pacing': <String, Object?>{
      'priority': priority,
      'safetyCritical': safetyCritical,
      'deferPolicy': deferPolicy,
      'quietHours': <String, Object?>{
        'active': quietHoursActive,
        if (quietHoursActive) 'startsAt': '22:00',
        if (quietHoursActive) 'endsAt': '07:00',
        if (quietHoursTimezone != null) 'timezone': quietHoursTimezone,
      },
      'deferred': deferred,
      if (deferUntil != null) 'deferUntil': deferUntil,
      if (overrideReason != null) 'overrideReason': overrideReason,
    },
    'status': status,
    if (metadata != null) 'metadata': metadata,
    'createdAt': '2026-05-28T10:00:00.000Z',
    if (deferred && deferUntil != null) 'scheduledFor': deferUntil,
  };
}

class _FakeNotificationsRepository extends NotificationsRepository {
  _FakeNotificationsRepository({
    required this.notifications,
    this.failDelivery = false,
  }) : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final List<LifeNestNotification> notifications;
  final bool failDelivery;
  String? lastUserId;
  final delivered = <String>[];
  final read = <String>[];
  final failed = <String>[];
  final failureReasons = <String?>[];

  @override
  Future<List<LifeNestNotification>> listNotifications({
    String? userId,
    NotificationStatus? status,
  }) async {
    lastUserId = userId;

    return notifications;
  }

  @override
  Future<LifeNestNotification> markDelivered(String notificationId) async {
    delivered.add(notificationId);
    if (failDelivery) {
      throw StateError('delivery down');
    }
    return notifications.first;
  }

  @override
  Future<LifeNestNotification> markRead(String notificationId) async {
    read.add(notificationId);
    return notifications.first;
  }

  @override
  Future<LifeNestNotification> markFailed(
    String notificationId, {
    String? failureReason,
  }) async {
    failed.add(notificationId);
    failureReasons.add(failureReason);
    return notifications.first;
  }
}
