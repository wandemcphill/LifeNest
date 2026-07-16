import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/providers/lifenest_providers.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_websocket_client.dart';
import 'package:lifenest_mobile/core/services/fcm_notification_service.dart';
import 'package:lifenest_mobile/core/services/notification_router.dart';
import 'package:lifenest_mobile/features/auth/auth.dart';
import 'package:lifenest_mobile/features/feed/ui/fyp_reels_shell.dart';
import 'package:lifenest_mobile/features/health_vault/health_vault.dart';
import 'package:lifenest_mobile/features/notifications/data/notifications_repository.dart';
import 'package:lifenest_mobile/features/profile/ui/profile_shell.dart';
import 'package:lifenest_mobile/features/wave3/ui/community_learning_shells.dart';
import 'package:lifenest_mobile/main.dart';
import 'package:lifenest_mobile/navigation/app_shell.dart';

void main() {
  testWidgets('boots into the auth welcome when no session is restored', (
    tester,
  ) async {
    await tester.pumpWidget(LifeNestApp(providers: LifeNestProviders.local()));
    await tester.pumpAndSettle();

    expect(find.text('Get started'), findsOneWidget);
    expect(find.text('Sign in'), findsWidgets);
    expect(find.text('Create account'), findsWidgets);
  });

  testWidgets('restored sessions connect the realtime client before shell entry', (
    tester,
  ) async {
    final providers = LifeNestProviders.local();
    final authStore = MemoryLifeNestAuthSessionStore();
    await authStore.write(_session());
    final authRepository = _FakeAuthRepository();
    final realtime = _FakeWebSocketClient();
    providers.authSessionStore.overrideWith(authStore);
    providers.authRepository.overrideWith(authRepository);
    providers.websocketClient.overrideWith(realtime);
    providers.fcmNotificationService.overrideWith(_FakeFcmNotificationService());

    await tester.pumpWidget(LifeNestApp(providers: providers));
    await tester.pumpAndSettle();

    expect(realtime.connectCount, 1);
    expect(find.text('Home'), findsWidgets);
  });

  testWidgets('renders canonical shell destinations', (tester) async {
    final providers = LifeNestProviders.local();
    await tester.pumpWidget(
      MaterialApp(
        home: AppShell(providers: providers),
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
          LifeNestRouteDependencies.fromProviders(providers),
        ),
      ),
    );

    expect(find.text('Home'), findsWidgets);
    expect(find.text('Districts'), findsWidgets);
    expect(find.text('Feed'), findsOneWidget);
    expect(find.text('Rooms'), findsOneWidget);
    expect(find.text('Profile'), findsOneWidget);
  });

  testWidgets('opens global search from header', (tester) async {
    final providers = LifeNestProviders.local();
    await tester.pumpWidget(
      MaterialApp(
        home: AppShell(providers: providers),
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
          LifeNestRouteDependencies.fromProviders(providers),
        ),
      ),
    );

    await tester.tap(find.byTooltip('Search'));
    await tester.pumpAndSettle();

    expect(find.text('Global Search'), findsOneWidget);
    expect(find.text('Search LifeNest marketplace'), findsOneWidget);
  });

  testWidgets('opens health resources from the safety affordance', (
    tester,
  ) async {
    final providers = LifeNestProviders.local();
    await tester.pumpWidget(
      MaterialApp(
        home: AppShell(providers: providers),
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
          LifeNestRouteDependencies.fromProviders(providers),
        ),
      ),
    );

    await tester.tap(find.byTooltip('Safety resources'));
    await tester.pumpAndSettle();

    expect(find.text('Safety resources'), findsOneWidget);
    expect(find.text('Health Vault'), findsOneWidget);
    expect(find.text('Awareness network'), findsOneWidget);

    await tester.tap(find.text('Health Vault'));
    await tester.pumpAndSettle();

    expect(find.byType(HealthVaultShell), findsOneWidget);
    expect(find.text('Private saved health context'), findsOneWidget);
  });

  testWidgets('switches active district from the district rail', (
    tester,
  ) async {
    final providers = LifeNestProviders.local();
    await tester.pumpWidget(
      MaterialApp(
        home: AppShell(providers: providers),
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
          LifeNestRouteDependencies.fromProviders(providers),
        ),
      ),
    );

    await tester.tap(find.byIcon(Icons.grid_view_outlined));
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('district-tile-vively')), findsOneWidget);

    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('district-tile-herbalnest')),
      240,
      scrollable: find.byType(Scrollable).last,
    );
    await tester.tap(find.byKey(const ValueKey('district-tile-herbalnest')));
    await tester.pumpAndSettle();

    expect(find.text('Active'), findsOneWidget);

    await tester.tap(find.text('Home'));
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.text('HerbalNest start here'),
      400,
      scrollable: find.byType(Scrollable).last,
    );
    expect(find.text('HerbalNest start here'), findsOneWidget);
  });

  testWidgets('opens the FYP shell from the feed destination', (tester) async {
    final providers = LifeNestProviders.local();
    await tester.pumpWidget(
      MaterialApp(
        home: AppShell(providers: providers),
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
          LifeNestRouteDependencies.fromProviders(providers),
        ),
      ),
    );

    await tester.tap(find.text('Feed'));
    await tester.pumpAndSettle();

    expect(find.byType(FypReelsShell), findsOneWidget);
  });

  testWidgets('opens Wave 3 rooms and learning shell from rooms destination', (
    tester,
  ) async {
    final providers = LifeNestProviders.local();
    await tester.pumpWidget(
      MaterialApp(
        home: AppShell(providers: providers),
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
          LifeNestRouteDependencies.fromProviders(providers),
        ),
      ),
    );

    await tester.tap(find.text('Rooms'));
    await tester.pumpAndSettle();

    expect(find.byType(Wave3CommunityLearningShell), findsOneWidget);
    expect(find.text('Rooms & community'), findsOneWidget);
  });

  testWidgets('opens Wave 4-6 preview hub from profile destination', (
    tester,
  ) async {
    final providers = LifeNestProviders.local();
    await tester.pumpWidget(
      MaterialApp(
        home: AppShell(providers: providers),
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
          LifeNestRouteDependencies.fromProviders(providers),
        ),
      ),
    );

    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();

    expect(find.byType(ProfileShell), findsOneWidget);
    expect(find.text('Your space'), findsOneWidget);
    expect(find.text('Health Vault'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Settings'),
      400,
      scrollable: find.byType(Scrollable).last,
    );
    expect(find.text('Wallet & coins'), findsOneWidget);
    expect(find.text('Settings'), findsOneWidget);
  });

  testWidgets('signs out from the account menu and reports the handoff', (
    tester,
  ) async {
    final providers = LifeNestProviders.local();
    final authStore = MemoryLifeNestAuthSessionStore();
    await authStore.write(_session());
    final authRepository = _FakeAuthRepository();
    final notifications = _FakeNotificationsRepository();
    final realtime = _FakeWebSocketClient();
    providers.authSessionStore.overrideWith(authStore);
    providers.authRepository.overrideWith(authRepository);
    providers.notificationsRepository.overrideWith(notifications);
    providers.websocketClient.overrideWith(realtime);
    providers.fcmNotificationService.overrideWith(_FakeFcmNotificationService());

    var signedOut = false;

    await tester.pumpWidget(
      MaterialApp(
        home: AppShell(
          providers: providers,
          onSignedOut: () => signedOut = true,
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Account'));
    await tester.pumpAndSettle();

    expect(find.text('Sign out'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Sign out'),
      200,
      scrollable: find.byType(Scrollable).last,
    );
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();

    expect(authRepository.logoutRefreshTokens, ['refresh-token-1']);
    expect(realtime.closeCount, 1);
    expect(signedOut, isTrue);
  });

  testWidgets('opens settings from the account menu', (tester) async {
    final providers = LifeNestProviders.local();
    final authStore = MemoryLifeNestAuthSessionStore();
    await authStore.write(_session());
    final authRepository = _FakeAuthRepository();
    final notifications = _FakeNotificationsRepository();
    providers.authSessionStore.overrideWith(authStore);
    providers.authRepository.overrideWith(authRepository);
    providers.notificationsRepository.overrideWith(notifications);

    await tester.pumpWidget(
      MaterialApp(
        home: AppShell(providers: providers),
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
          LifeNestRouteDependencies.fromProviders(providers),
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Account'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Open settings'));
    await tester.pumpAndSettle();

    expect(find.text('Privacy and consent'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Trusted devices'),
      240,
      scrollable: find.descendant(
        of: find.byKey(const ValueKey('settings-scroll-view')),
        matching: find.byType(Scrollable),
      ),
    );
    expect(find.text('Trusted devices'), findsOneWidget);
  });
}

class _FakeNotificationsRepository extends NotificationsRepository {
  _FakeNotificationsRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  @override
  Future<int> unreadCount(String userId) async => 0;
}

class _FakeAuthRepository extends LifeNestAuthRepository {
  _FakeAuthRepository() : super(_FakeApiClient());

  final List<String> logoutRefreshTokens = <String>[];
  final List<bool> biometricPreferenceUpdates = <bool>[];
  final List<String> revokedDeviceIds = <String>[];

  @override
  Future<List<LifeNestTrustedDevice>> listTrustedDevices() async {
    return const <LifeNestTrustedDevice>[
      LifeNestTrustedDevice(
        id: 'device-record-1',
        installId: 'trusted-device-1',
        trusted: true,
        biometricEnabled: false,
        trustState: 'trusted',
        lastSeenAt: '2026-06-08T10:00:00.000Z',
        deviceId: 'pixel-8',
        os: 'Android 15',
        appVersion: '1.0.0',
        ipRegion: 'Lagos',
      ),
    ];
  }

  @override
  Future<void> revokeTrustedDevice(String trustedDeviceId) async {
    revokedDeviceIds.add(trustedDeviceId);
  }

  @override
  Future<Map<String, Object?>> updateBiometricPreference({
    required bool enabled,
    LifeNestDeviceDescriptor? device,
  }) async {
    biometricPreferenceUpdates.add(enabled);
    return <String, Object?>{'enabled': enabled};
  }

  @override
  Future<void> logout(String refreshToken) async {
    logoutRefreshTokens.add(refreshToken);
  }

  @override
  Future<LifeNestAuthSession> refresh({
    required String refreshToken,
    LifeNestDeviceDescriptor? device,
  }) async {
    return _session();
  }
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient() : super(baseUri: Uri.parse('http://localhost/api'));
}

// Avoids the real FcmNotificationService touching Firebase (no app
// initialized in the test environment) when the session controller
// registers/unregisters a push token during login, restore, and logout.
class _FakeFcmNotificationService extends FcmNotificationService {
  _FakeFcmNotificationService()
      : super(
          apiClient: _FakeApiClient(),
          router: NotificationRouter(
            navigatorKey: GlobalKey<NavigatorState>(),
          ),
        );

  @override
  Future<String?> getToken() async => null;
}

class _FakeWebSocketClient extends LifeNestWebSocketClient {
  _FakeWebSocketClient()
      : super(uri: Uri.parse('http://localhost:3000'));

  int connectCount = 0;
  int closeCount = 0;

  @override
  Future<void> connect({
    Iterable<String>? protocols,
    Map<String, Object?>? hello,
    LifeNestRealtimeRecoveryRequest? recovery,
  }) async {
    connectCount += 1;
  }

  @override
  Future<void> close({int code = 1000, String? reason}) async {
    closeCount += 1;
  }
}

LifeNestAuthSession _session() {
  return LifeNestAuthSession(
    accessToken: 'access-token-1',
    refreshToken: 'refresh-token-1',
    user: LifeNestAuthUser(
      id: 'user-1',
      email: 'member@lifenest.app',
      fullName: 'Member One',
      role: 'patient',
      verified: true,
      trustState: 'continuity_active',
      continuityScore: 93,
    ),
    session: LifeNestRefreshSession(
      id: 'session-1',
      userId: 'user-1',
      expiresAt: '2026-06-10T12:00:00.000Z',
      active: true,
      trusted: true,
      biometricEnabled: false,
      suspiciousScore: 0,
    ),
    nextActions: const <String>['continue'],
  );
}
