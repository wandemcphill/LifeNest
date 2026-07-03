import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:firebase_messaging/firebase_messaging.dart';

import '../network/api_client.dart';
import 'notification_router.dart';

/// Top-level background message handler — must be a top-level function.
@pragma('vm:entry-point')
Future<void> _onBackgroundMessage(RemoteMessage message) async {
  NotificationRouter.routeFromPayload(message.data);
}

class FcmNotificationService {
  FcmNotificationService({
    required ApiClient apiClient,
    required NotificationRouter router,
  })  : _apiClient = apiClient,
        _router = router;

  final ApiClient _apiClient;
  final NotificationRouter _router;

  // Lazily resolved so constructing this service never touches Firebase on web,
  // where no Firebase app is initialized (would throw core/no-app).
  FirebaseMessaging get _messaging => FirebaseMessaging.instance;

  StreamSubscription<RemoteMessage>? _foregroundSub;
  StreamSubscription<String>? _tokenRefreshSub;

  Future<void> initialize() async {
    // Web push requires a configured VAPID key and service worker; the mobile
    // FCM flow is not applicable there. Skip so the web preview never attempts
    // device registration (which the backend rejects with a 400).
    if (kIsWeb) {
      return;
    }

    FirebaseMessaging.onBackgroundMessage(_onBackgroundMessage);

    await requestPermissions();

    FirebaseMessaging.onMessageOpenedApp.listen((message) {
      _router.handle(message.data);
    });

    _foregroundSub = FirebaseMessaging.onMessage.listen((message) {
      _router.handle(message.data);
    });

    _tokenRefreshSub = _messaging.onTokenRefresh.listen(_onTokenRefreshed);

    final initialMessage = await _messaging.getInitialMessage();
    if (initialMessage != null) {
      _router.handle(initialMessage.data);
    }
  }

  Future<NotificationSettings> requestPermissions() {
    return _messaging.requestPermission(
      alert: true,
      badge: true,
      sound: true,
      provisional: false,
    );
  }

  Future<String?> getToken() {
    if (kIsWeb) {
      return Future<String?>.value(null);
    }
    return _messaging.getToken();
  }

  Future<void> registerTokenWithBackend({
    required String platform,
    String? appVersion,
  }) async {
    final token = await getToken();
    if (token == null) return;

    await _apiClient.post(
      '/notifications/register-device',
      body: {
        'deviceToken': token,
        'platform': platform,
        if (appVersion != null) 'appVersion': appVersion,
      },
    );
  }

  Future<void> unregisterTokenFromBackend() async {
    final token = await getToken();
    if (token == null) return;

    await _apiClient.post(
      '/notifications/unregister-device',
      body: {'deviceToken': token},
    );
  }

  Future<void> subscribeToTopic(String topic) {
    return _messaging.subscribeToTopic(topic);
  }

  Future<void> unsubscribeFromTopic(String topic) {
    return _messaging.unsubscribeFromTopic(topic);
  }

  Future<void> dispose() async {
    await _foregroundSub?.cancel();
    await _tokenRefreshSub?.cancel();
  }

  Future<void> _onTokenRefreshed(String newToken) async {
    await _apiClient.patch(
      '/notifications/refresh-device',
      body: {'deviceToken': newToken},
    );
  }
}
