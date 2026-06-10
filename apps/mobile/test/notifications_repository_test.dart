import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/notifications/data/notifications_repository.dart';
import 'package:lifenest_mobile/features/notifications/models/lifenest_notification.dart';

void main() {
  group('NotificationsRepository', () {
    test('maps notification pacing and creator action metadata', () async {
      final apiClient = _FakeApiClient(
        getBody: <Map<String, Object?>>[
          _notificationJson(
            id: 'notification-deferred',
            title: 'Support thread reply',
            body: 'A peer replied in your circle.',
            tags: const <String>['support'],
            deferred: true,
            deferUntil: '2026-05-29T06:00:00.000Z',
            quietHoursActive: true,
            quietHoursTimezone: 'Africa/Lagos',
          ),
          _notificationJson(
            id: 'notification-safety',
            type: 'moderation_alert',
            title: 'Safety review',
            priority: 'urgent',
            tags: const <String>['moderation', 'medical_safety'],
            safetyCritical: true,
            quietHoursActive: true,
            deferPolicy: 'defer_unless_safety_critical',
            overrideReason: 'safety_critical',
          ),
          _notificationJson(
            id: 'notification-creator-tip',
            type: 'creator_action',
            title: 'Creator activity',
            tags: const <String>['creator_action', 'creator_tip'],
            metadata: const <String, Object?>{
              'action': 'tip',
              'reelId': 'reel-1',
            },
          ),
          _notificationJson(id: 'notification-archived', state: 'archived'),
        ],
      );
      final repository = NotificationsRepository(apiClient);

      final notifications = await repository.listNotifications(
        userId: ' user-1 ',
        status: NotificationStatus.queued,
      );

      expect(apiClient.lastGetPath, LifeNestApiEndpoints.notifications);
      expect(apiClient.lastGetQuery, <String, Object?>{
        'userId': 'user-1',
        'status': 'queued',
      });
      expect(notifications, hasLength(3));

      final deferred = notifications[0];
      expect(deferred.priority, NotificationPriority.normal);
      expect(deferred.state, NotificationState.unread);
      expect(deferred.isDeferred, isTrue);
      expect(deferred.pacing.deferUntil, '2026-05-29T06:00:00.000Z');
      expect(deferred.pacing.quietHours.active, isTrue);
      expect(deferred.pacing.quietHours.timezone, 'Africa/Lagos');

      final safety = notifications[1];
      expect(safety.priority, NotificationPriority.urgent);
      expect(safety.isSafetyCritical, isTrue);
      expect(safety.pacing.hasSafetyOverride, isTrue);

      final creator = notifications[2];
      expect(creator.creatorActionTag, 'creator_tip');
      expect(creator.creatorActionLabel, 'Creator appreciation');
      expect(creator.metadata, containsPair('action', 'tip'));
      expect(
        notifications.map((notification) => notification.id),
        isNot(contains('notification-archived')),
      );
    });

    test('posts mark-all-read and returns updated count', () async {
      final apiClient = _FakeApiClient(
        postBody: const <String, Object?>{'userId': 'user-1', 'updated': 2},
      );
      final repository = NotificationsRepository(apiClient);

      final updated = await repository.markAllRead(userId: ' user-1 ');

      expect(apiClient.lastPostPath, LifeNestApiEndpoints.notificationReadAll);
      expect(apiClient.lastPostBody, <String, Object?>{'userId': 'user-1'});
      expect(updated, 2);
    });

    test('posts notification status transitions with bounded bodies', () async {
      final apiClient = _FakeApiClient(
        postBody: _notificationJson(
          id: 'notification-failed',
          status: 'failed',
          failureReason: 'push token expired',
        ),
      );
      final repository = NotificationsRepository(apiClient);

      final failed = await repository.markFailed(
        'notification-failed',
        failureReason: ' push token expired ',
      );

      expect(
        apiClient.lastPostPath,
        LifeNestApiEndpoints.notificationFailed('notification-failed'),
      );
      expect(apiClient.lastPostBody, <String, Object?>{
        'failureReason': 'push token expired',
      });
      expect(failed.status, NotificationStatus.failed);
      expect(failed.failureReason, 'push token expired');
    });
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
  Map<String, Object?>? metadata,
  String? failureReason,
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
    if (metadata != null) 'metadata': metadata,
    'createdAt': '2026-05-28T10:00:00.000Z',
    if (deferred && deferUntil != null) 'scheduledFor': deferUntil,
    if (failureReason != null) 'failureReason': failureReason,
  };
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBody, this.postBody})
    : super(baseUri: Uri.parse('http://localhost/api'));

  final Object? getBody;
  final Object? postBody;
  String? lastGetPath;
  Map<String, Object?>? lastGetQuery;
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
    lastGetQuery = queryParameters;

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
