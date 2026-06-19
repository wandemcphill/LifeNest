import 'package:flutter/material.dart';

/// Routes an incoming FCM payload to the correct in-app destination.
///
/// Wire [navigatorKey] before calling [handle] so the router can push routes
/// without a BuildContext. Call [routeFromPayload] in the background handler
/// where a context is unavailable — it resolves the route string only.
class NotificationRouter {
  NotificationRouter({required GlobalKey<NavigatorState> navigatorKey})
      : _navigatorKey = navigatorKey;

  final GlobalKey<NavigatorState> _navigatorKey;

  /// Resolve FCM data payload to a named route. Returns null for unknown types.
  static String? routeFromPayload(Map<String, dynamic> data) {
    final type = data['type'] as String?;
    final id = data['id'] as String?;

    switch (type) {
      case 'consultation':
        return id != null ? '/consultations/$id' : '/consultations';
      case 'course':
        return id != null ? '/courses/$id' : '/courses';
      case 'subscription':
        return '/subscriptions';
      case 'livestream':
        return id != null ? '/live/$id' : '/live';
      case 'follow':
        return id != null ? '/profile/$id' : '/profile';
      case 'message':
        return id != null ? '/chat/$id' : '/chat';
      case 'boost':
      case 'tip':
        return '/wallet';
      case 'creator_action':
        return '/creator/studio';
      case 'moderation_alert':
        return '/moderation';
      case 'system':
        return '/notifications';
      default:
        return null;
    }
  }

  /// Navigate to the destination described by [data].
  void handle(Map<String, dynamic> data) {
    final route = routeFromPayload(data);
    if (route == null) return;

    _navigatorKey.currentState?.pushNamed(route);
  }
}
