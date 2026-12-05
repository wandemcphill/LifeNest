import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/providers/lifenest_providers.dart';
import 'package:lifenest_mobile/features/auth/data/auth_repository.dart';
import 'package:lifenest_mobile/features/auth/data/auth_session_controller.dart';
import 'package:lifenest_mobile/features/auth/ui/auth_route_screens.dart';
import 'package:lifenest_mobile/features/landing/ui/signed_out_landing.dart';
import 'package:lifenest_mobile/features/medical/medical.dart';
import 'package:lifenest_mobile/features/wallet/data/wallet_repository.dart';

void main() {
  test('default route dependencies stay signed out without demo ids', () {
    const dependencies = LifeNestRouteDependencies();

    expect(dependencies.startSignedIn, isFalse);
    expect(dependencies.notificationUserId, isEmpty);
    expect(dependencies.healthcareProviderProfessionalId, isEmpty);
  });

  testWidgets('a gated route while signed out builds sign-in', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        initialRoute: '/wallet',
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );
    await tester.pump();

    expect(find.byType(SignInScreen), findsOneWidget);
    expect(find.text('preview-user'), findsNothing);
    expect(find.text('demo-user'), findsNothing);
    expect(find.textContaining('professional:demo'), findsNothing);
    expect(
      find.text('Wallet opens after an account id is present.'),
      findsNothing,
    );
  });

  testWidgets('preview and demo account ids do not unlock protected routes', (
    tester,
  ) async {
    for (final accountId in <String>['preview-user', 'demo-user']) {
      await tester.pumpWidget(
        MaterialApp(
          key: ValueKey(accountId),
          initialRoute: '/settings',
          onGenerateRoute:
              LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
                LifeNestRouteDependencies(notificationUserId: accountId),
              ),
        ),
      );
      await tester.pump();

      expect(find.byType(SignInScreen), findsOneWidget);
      expect(find.text(accountId), findsNothing);
    }
  });

  testWidgets('public auth and home routes stay reachable while signed out', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        initialRoute: '/auth/sign-in',
        onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
      ),
    );
    await tester.pump();

    expect(find.byType(SignInScreen), findsOneWidget);
    expect(find.text('Returning members use email and password.'), findsOneWidget);

    final providers = LifeNestProviders.local();
    final store = MemoryLifeNestAuthSessionStore();
    final api = providers.read(providers.apiClient);
    providers.authSessionStore.overrideWith(store);
    providers.authSessionController.overrideWith(
      LifeNestAuthSessionController(
        repository: _QuietAuth(api),
        sessionStore: store,
        apiClient: api,
      ),
    );

    await tester.pumpWidget(
      MaterialApp(
        key: const ValueKey('signed-out-home'),
        initialRoute: '/',
        onGenerateRoute:
            LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
              LifeNestRouteDependencies.fromProviders(providers),
            ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(SignedOutLanding), findsOneWidget);
    expect(find.byType(SignInScreen), findsNothing);
  });

  testWidgets('a real account id is forwarded into wallet routes', (
    tester,
  ) async {
    final providers = LifeNestProviders.local();
    final wallet = _RecordingWallet();
    providers.walletRepository.overrideWith(wallet);

    await tester.pumpWidget(
      MaterialApp(
        initialRoute: '/settings',
        onGenerateRoute:
            LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
              LifeNestRouteDependencies(
                providers: providers,
                notificationUserId: 'member-42',
              ),
            ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('member-42'), findsWidgets);
    expect(find.byType(SignInScreen), findsNothing);

    await tester.tap(find.text('Wallet'));
    await tester.pumpAndSettle();

    expect(find.byType(SignInScreen), findsNothing);
    expect(wallet.accountIds, contains('member-42'));
    expect(
      find.text('Wallet opens after an account id is present.'),
      findsNothing,
    );
    expect(find.text('Wallet could not be loaded.'), findsOneWidget);
  });

  testWidgets('a stored session keeps the member id without a route hint', (
    tester,
  ) async {
    final providers = LifeNestProviders.local();
    final store = MemoryLifeNestAuthSessionStore();
    await store.write(_session(id: 'member-9'));
    providers.authSessionStore.overrideWith(store);
    final wallet = _RecordingWallet();
    providers.walletRepository.overrideWith(wallet);

    await tester.pumpWidget(
      MaterialApp(
        initialRoute: '/wallet',
        onGenerateRoute:
            LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
              LifeNestRouteDependencies(providers: providers),
            ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(SignInScreen), findsNothing);
    expect(wallet.accountIds, contains('member-9'));
    expect(find.text('preview-user'), findsNothing);
    expect(find.text('demo-user'), findsNothing);
  });

  testWidgets('sign out clears the bearer and returns to the entry gate', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 1400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final providers = LifeNestProviders.local();
    final store = MemoryLifeNestAuthSessionStore();
    final api = providers.read(providers.apiClient);
    providers.authSessionStore.overrideWith(store);
    final controller = LifeNestAuthSessionController(
      repository: _QuietAuth(api),
      sessionStore: store,
      apiClient: api,
    );
    providers.authSessionController.overrideWith(controller);
    await controller.applySession(_session(id: 'member-42'));
    expect(api.bearerToken, 'access-token');

    await tester.pumpWidget(
      MaterialApp(
        initialRoute: '/settings',
        onGenerateRoute:
            LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
              LifeNestRouteDependencies(
                providers: providers,
                notificationUserId: 'member-42',
              ),
            ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('account-sign-out')));
    await tester.pump();
    await tester.pump();

    expect(controller.hasSession, isFalse);
    expect(api.bearerToken, isNull);
    expect(find.byType(SignedOutLanding), findsOneWidget);
    expect(find.text('preview-user'), findsNothing);
  });

  testWidgets('marketplace without a professional id does not load a demo workspace', (
    tester,
  ) async {
    final repository = _IdleMarketplace();

    await tester.pumpWidget(
      MaterialApp(
        initialRoute: '/medical/provider-marketplace',
        onGenerateRoute:
            LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
              LifeNestRouteDependencies(
                healthcareProviderMarketplaceRepository: repository,
                healthcareProviderProfessionalId: 'professional:demo',
                startSignedIn: true,
              ),
            ),
      ),
    );
    await tester.pumpAndSettle();

    expect(repository.loadedProfessionalIds, isEmpty);
    expect(find.text('Provider workspace unavailable'), findsOneWidget);
    expect(find.text('Healthcare provider profile'), findsNothing);
    expect(find.textContaining('professional:demo'), findsNothing);
  });
}

LifeNestAuthSession _session({required String id}) {
  return LifeNestAuthSession(
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    user: LifeNestAuthUser(
      id: id,
      email: 'ada@example.com',
      fullName: 'Ada Member',
      role: 'user',
      verified: true,
      trustState: 'continuity_active',
      continuityScore: 1,
    ),
    session: LifeNestRefreshSession(
      id: 'session-1',
      userId: id,
      expiresAt: '2099-01-01T00:00:00.000Z',
      active: true,
    ),
  );
}

class _QuietAuth extends LifeNestAuthRepository {
  _QuietAuth(super.client);

  @override
  Future<void> logout(String refreshToken) async {}
}

class _RecordingWallet extends WalletRepository {
  _RecordingWallet()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final accountIds = <String>[];

  @override
  Future<WalletBalance> getWallet(
    String accountId, {
    String accountType = WalletAccountTypes.customer,
  }) async {
    accountIds.add(accountId);
    throw StateError('offline');
  }

  @override
  Future<List<WalletLedgerEntry>> getLedger(String accountId) async {
    accountIds.add('ledger:$accountId');
    throw StateError('offline');
  }
}

class _IdleMarketplace extends HealthcareProviderMarketplaceRepository {
  _IdleMarketplace()
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final loadedProfessionalIds = <String>[];

  @override
  Future<HealthcareProviderMarketplaceSnapshot> loadWorkspace(
    String professionalId, {
    HealthcareProviderAvailabilitySlotQuery slotQuery =
        const HealthcareProviderAvailabilitySlotQuery(),
  }) async {
    loadedProfessionalIds.add(professionalId);
    throw StateError('demo workspace must not load');
  }
}
