import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';
import '../models/lifenest_notification.dart';

class NotificationsRepository {
  const NotificationsRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<List<LifeNestNotification>> listNotifications({
    String? userId,
    NotificationStatus? status,
  }) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.notifications,
      queryParameters: <String, Object?>{
        if (_optionalText(userId) case final value?) 'userId': value,
        if (status != null) 'status': status.wireName,
      },
    );

    return List<LifeNestNotification>.unmodifiable(
      _parseNotifications(response.body).where(
        (notification) => !notification.isArchived && !notification.isDeleted,
      ),
    );
  }

  Future<int> unreadCount(String userId) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.notificationUnreadCount(userId),
    );
    final json = ApiJson.map(response.body);

    return ApiJson.intValue(json['unread']);
  }

  Future<LifeNestNotification> markDelivered(String notificationId) {
    return _postNotificationState(
      LifeNestApiEndpoints.notificationDelivered(notificationId),
    );
  }

  Future<LifeNestNotification> markRead(String notificationId) {
    return _postNotificationState(
      LifeNestApiEndpoints.notificationRead(notificationId),
    );
  }

  Future<int> markAllRead({String? userId}) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.notificationReadAll,
      body: <String, Object?>{
        if (_optionalText(userId) case final value?) 'userId': value,
      },
    );
    final json = ApiJson.map(response.body);

    return ApiJson.intValue(json['updated']);
  }

  Future<LifeNestNotification> markFailed(
    String notificationId, {
    String? failureReason,
  }) {
    return _postNotificationState(
      LifeNestApiEndpoints.notificationFailed(notificationId),
      body: <String, Object?>{
        if (_optionalText(failureReason) case final value?)
          'failureReason': value,
      },
    );
  }

  Future<LifeNestNotification> _postNotificationState(
    String path, {
    Object? body,
  }) async {
    final response = await _apiClient.post(path, body: body);

    return LifeNestNotification.fromJson(response.body);
  }

  static List<LifeNestNotification> _parseNotifications(Object? body) {
    final root = ApiJson.map(body);
    final nestedItems = root['notifications'] ?? root['items'];
    final source = nestedItems is Iterable ? nestedItems : body;

    return List<LifeNestNotification>.unmodifiable(
      ApiJson.mapList(source).map(LifeNestNotification.fromJson),
    );
  }

  static String? _optionalText(String? value) {
    final normalized = value?.trim();
    if (normalized == null || normalized.isEmpty) {
      return null;
    }

    return normalized;
  }
}
