import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';
import 'package:lifenest_mobile/features/auth/data/auth_session_controller.dart';
import 'package:lifenest_mobile/features/feed/ui/fyp_reels_shell.dart';
import 'package:lifenest_mobile/features/health_vault/health_vault.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/providers/lifenest_providers.dart';
import 'package:lifenest_mobile/features/landing/ui/signed_out_landing.dart';
import 'package:lifenest_mobile/features/profile/ui/profile_dashboard.dart';
import 'package:lifenest_mobile/features/rooms/ui/live_rooms_board.dart';
import 'package:lifenest_mobile/main.dart';
import 'package:lifenest_mobile/navigation/app_shell.dart';

void main() {
  LifeNestProviders memoryProviders() {
    final providers = LifeNestProviders.local();
    final store = MemoryLifeNestAuthSessionStore();
    final api = providers.read(providers.apiClient);
    providers.authSessionStore.overrideWith(store);
    providers.authSessionController.overrideWith(
      LifeNestAuthSessionController(
        repository: providers.read(providers.authRepository),
        sessionStore: store,
        apiClient: api,
      ),
    );
    return providers;
  }

  RouteFactory signedInRoutes() {
    return LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
      LifeNestRouteDependencies.fromProviders(
        memoryProviders(),
        startSignedIn: true,
      ),
    );
  }

  RouteFactory signedOutRoutes() {
    return LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
      LifeNestRouteDependencies.fromProviders(memoryProviders()),
    );
  }

  testWidgets('signed-out landing is the first screen', (tester) async {
    tester.view.physicalSize = const Size(800, 3600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedOutRoutes()));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));

    expect(find.byType(SignedOutLanding), findsOneWidget);
    expect(find.byKey(const ValueKey('hero-poster')), findsOneWidget);
    expect(find.byTooltip('Pause'), findsOneWidget);
    expect(find.text('buy carbimazole near me'), findsNothing);
    expect(find.text('What do you want care to feel like?'), findsOneWidget);
    expect(
      find.text('Sign in or create an account. Districts are chosen inside.'),
      findsOneWidget,
    );
    expect(find.text('Sign in'), findsOneWidget);
    expect(find.text('Create account'), findsOneWidget);
    expect(find.text('Vively'), findsNothing);
    expect(find.text('District you chose'), findsNothing);

    await tester.tap(find.text('Create account'));
    await tester.pump();

    expect(find.text('Recovery question'), findsOneWidget);
    expect(find.text('Second recovery question'), findsOneWidget);
    expect(find.text('Second recovery answer'), findsOneWidget);
  });

  testWidgets('a new session opens the district board before a home', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 1600);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        home: AppShell(
          providers: LifeNestProviders.local(),
          initialDistrict: null,
        ),
      ),
    );
    await tester.pump();

    for (final district in DistrictRegistry.districts) {
      expect(find.text(district.subtitle), findsOneWidget);
      expect(find.text(district.summary), findsOneWidget);
    }
    expect(find.text('Active'), findsNothing);
    expect(
      find.descendant(
        of: find.byKey(const ValueKey('district-start-nextgen')),
        matching: find.byIcon(Icons.lock_outline_rounded),
      ),
      findsOneWidget,
    );

    await tester.tap(find.byKey(const ValueKey('district-start-thrivemen')));
    await tester.pumpAndSettle();

    expect(find.text('ThriveMen could not be loaded.'), findsOneWidget);
    expect(find.text('Retry'), findsOneWidget);
    expect(find.textContaining('strength'), findsNothing);
    expect(find.byKey(const ValueKey('district-start-thrivemen')), findsNothing);
  });

  testWidgets('wide signed-in shell opens on the desktop rail', (tester) async {
    tester.view.physicalSize = const Size(1920, 1080);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedInRoutes()));
    await tester.pumpAndSettle();

    expect(find.text('Home'), findsWidgets);
    expect(find.text('Vively'), findsWidgets);
  });

  testWidgets('renders canonical shell destinations', (tester) async {
    await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedInRoutes()));
    await tester.pumpAndSettle();

    expect(find.text('Home'), findsWidgets);
    expect(find.text('Districts'), findsWidgets);
    expect(find.text('Feed'), findsOneWidget);
    expect(find.text('Rooms'), findsOneWidget);
    expect(find.text('Profile'), findsOneWidget);
  });

  testWidgets('opens global search from header', (tester) async {
    await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedInRoutes()));
    await tester.pumpAndSettle();

    await tester.tap(find.byTooltip('Search'));
    await tester.pumpAndSettle();

    // With a live SearchRepository the dispatcher opens NestSearchPanel.
    expect(find.text('Global Search'), findsOneWidget);
    expect(
      find.byKey(const ValueKey('global-search-nest-input')),
      findsOneWidget,
    );
  });

  testWidgets('opens health resources from the safety affordance', (
    tester,
  ) async {
    await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedInRoutes()));
    await tester.pumpAndSettle();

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
    await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedInRoutes()));
    await tester.pumpAndSettle();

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

    expect(find.text('HerbalNest'), findsWidgets);
  });

  testWidgets('opens the FYP shell from the feed destination', (tester) async {
    await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedInRoutes()));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Feed'));
    await tester.pumpAndSettle();

    expect(find.byType(FypReelsShell), findsOneWidget);
  });

  testWidgets('opens Wave 3 rooms and learning shell from rooms destination', (
    tester,
  ) async {
    await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedInRoutes()));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Rooms'));
    await tester.pumpAndSettle();

    expect(find.byType(LiveRoomsBoard), findsOneWidget);
    expect(find.text('Live rooms'), findsOneWidget);
  });

  testWidgets('opens Wave 4-6 preview hub from profile destination', (
    tester,
  ) async {
    await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedInRoutes()));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Profile'));
    await tester.pumpAndSettle();

    expect(find.byType(ProfileDashboard), findsOneWidget);
    expect(find.text('Profile'), findsWidgets);
    expect(find.text('Account'), findsOneWidget);
  });
}
