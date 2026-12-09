import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/providers/lifenest_providers.dart';
import 'package:lifenest_mobile/features/auth/data/auth_session_controller.dart';
import 'package:lifenest_mobile/main.dart';

void main() {
  testWidgets('desktop rail Settings tile opens the settings route', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1440, 960);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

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

    await tester.pumpWidget(
      LifeNestApp(
        onGenerateRoute:
            LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
              LifeNestRouteDependencies.fromProviders(
                providers,
                startSignedIn: true,
              ),
            ),
      ),
    );
    await tester.pumpAndSettle();

    final settingsTile = find.text('Settings');
    expect(settingsTile, findsOneWidget);

    await tester.tap(settingsTile);
    await tester.pumpAndSettle();

    expect(find.text('Settings'), findsWidgets);
    expect(find.byIcon(Icons.arrow_back), findsWidgets);
  });
}
