import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/notifications/data/notifications_repository.dart';
import 'package:lifenest_mobile/features/notifications/notification_screen.dart';
import 'package:lifenest_mobile/features/notifications/models/lifenest_notification.dart';

void main() {
  testWidgets('keeps static fallback when no repository is supplied', (
    tester,
  ) async {
    await tester.pumpWidget(const MaterialApp(home: NotificationScreen()));

    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('Notification inbox unavailable'), findsOneWidget);
    expect(
      find.text(
        'Connect to your LifeNest account to refresh durable in-app notifications.',
      ),
      findsOneWidget,
    );
    expect(find.text('Dr. Funke Okafor is LIVE'), findsNothing);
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
    expect(find.text('Unread'), findsNWidgets(3));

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

  testWidgets('marks the durable inbox read and refreshes visible state', (
    tester,
  ) async {
    final repository = _FakeNotificationsRepository(
      notifications: <LifeNestNotification>[
        LifeNestNotification.fromJson(
          _notificationJson(id: 'notification-1', title: 'First update'),
        ),
      ],
      afterMarkAllRead: <LifeNestNotification>[
        LifeNestNotification.fromJson(
          _notificationJson(
            id: 'notification-1',
            title: 'First update',
            status: 'read',
            state: 'read',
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

    expect(find.text('Unread'), findsOneWidget);

    await tester.tap(find.byTooltip('Mark all notifications read'));
    await tester.pump();
    await tester.pumpAndSettle();

    expect(repository.lastMarkAllReadUserId, 'user-1');
    expect(find.text('Read'), findsOneWidget);
    expect(find.text('Unread'), findsNothing);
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
  String state = 'unread',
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
    'state': state,
    'createdAt': '2026-05-28T10:00:00.000Z',
    if (deferred && deferUntil != null) 'scheduledFor': deferUntil,
  };
}

class _FakeNotificationsRepository extends NotificationsRepository {
  _FakeNotificationsRepository({
    required List<LifeNestNotification> notifications,
    List<LifeNestNotification>? afterMarkAllRead,
  }) : notifications = notifications,
       afterMarkAllRead = afterMarkAllRead,
       super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  List<LifeNestNotification> notifications;
  final List<LifeNestNotification>? afterMarkAllRead;
  String? lastUserId;
  String? lastMarkAllReadUserId;

  @override
  Future<List<LifeNestNotification>> listNotifications({
    String? userId,
    NotificationStatus? status,
  }) async {
    lastUserId = userId;

    return notifications;
  }

  @override
  Future<int> markAllRead({String? userId}) async {
    lastMarkAllReadUserId = userId;
    notifications = afterMarkAllRead ?? notifications;

    return notifications.length;
  }
}
