import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/auth/auth.dart';
import 'package:lifenest_mobile/features/settings/settings.dart';

void main() {
  testWidgets('loads trusted devices and persists biometric preference', (
    tester,
  ) async {
    final store = MemoryLifeNestAuthSessionStore();
    await store.write(_session());
    final repository = _FakeAuthRepository();
    final controller = LifeNestAuthSessionController(
      repository: repository,
      sessionStore: store,
      biometricUnlock: const _FakeBiometricUnlock(available: true),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: LifeNestSettingsScreen(
          controller: controller,
          mode: LifeNestSettingsMode.home,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Account summary'), findsOneWidget);
    await tester.ensureVisible(
      find.byKey(const ValueKey('settings-biometric-quick-unlock')),
    );
    await tester.tap(find.byKey(const ValueKey('settings-biometric-quick-unlock')));
    await tester.pumpAndSettle();

    expect(repository.biometricPreferenceUpdates, [true]);

    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('trusted-devices-card')),
      240,
      scrollable: find.descendant(
        of: find.byKey(const ValueKey('settings-scroll-view')),
        matching: find.byType(Scrollable),
      ),
    );
    expect(find.text('Trusted devices'), findsOneWidget);
    expect(find.text('pixel-8'), findsOneWidget);
    expect(find.textContaining('trusted-device-1'), findsWidgets);
    expect(find.text('Install ID: trusted-device-1'), findsOneWidget);
    expect(find.text('Device ID: pixel-8'), findsOneWidget);
  });

  testWidgets('can revoke a trusted device from the privacy screen', (
    tester,
  ) async {
    final store = MemoryLifeNestAuthSessionStore();
    await store.write(_session());
    final repository = _FakeAuthRepository();
    final controller = LifeNestAuthSessionController(
      repository: repository,
      sessionStore: store,
      biometricUnlock: const _FakeBiometricUnlock(available: true),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: LifeNestSettingsScreen(
          controller: controller,
          mode: LifeNestSettingsMode.privacyConsent,
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('revoke-device-device-record-1')),
      240,
      scrollable: find.descendant(
        of: find.byKey(const ValueKey('settings-scroll-view')),
        matching: find.byType(Scrollable),
      ),
    );
    final revokeButton = tester.widget<TextButton>(
      find.byKey(const ValueKey('revoke-device-device-record-1')),
    );
    expect(revokeButton.onPressed, isNotNull);
    revokeButton.onPressed!.call();
    await tester.pumpAndSettle();

    expect(repository.revokedDeviceIds, ['device-record-1']);
  });
}

class _FakeAuthRepository extends LifeNestAuthRepository {
  _FakeAuthRepository() : super(_FakeApiClient());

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
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient() : super(baseUri: Uri.parse('http://localhost/api'));
}

class _FakeBiometricUnlock implements LifeNestBiometricUnlock {
  const _FakeBiometricUnlock({required this.available});

  final bool available;

  @override
  Future<bool> get isAvailable async => available;

  @override
  Future<bool> unlock({required String reason}) async => available;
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
