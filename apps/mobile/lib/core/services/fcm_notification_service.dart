import 'dart:async';

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

import '../network/api_client.dart';
import 'notification_router.dart';

const _webVapidKey = String.fromEnvironment('LIFENEST_FIREBASE_WEB_VAPID_KEY');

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

  // On native platforms Firebase is always initialized before this service is
  // used (see main.dart). On web it's conditional on a Web app being
  // registered and configured via --dart-define; when it isn't, Firebase.apps
  // is empty and every Firebase call would throw core/no-app.
  bool get _webPushConfigured =>
      Firebase.apps.isNotEmpty && _webVapidKey.trim().isNotEmpty;

  StreamSubscription<RemoteMessage>? _foregroundSub;
  StreamSubscription<String>? _tokenRefreshSub;

  Future<void> initialize() async {
    if (kIsWeb && !_webPushConfigured) {
      // No Web app configured (or no VAPID key) — skip so this never attempts
      // device registration, which the backend would reject anyway.
      return;
    }

    if (!kIsWeb) {
      // The background-message isolate entrypoint is a native-only concept;
      // on web the firebase-messaging-sw.js service worker handles this.
      FirebaseMessaging.onBackgroundMessage(_onBackgroundMessage);
    }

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
      if (!_webPushConfigured) {
        return Future<String?>.value(null);
      }
      return _messaging.getToken(vapidKey: _webVapidKey);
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
