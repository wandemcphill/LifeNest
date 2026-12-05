import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_navigation_shell.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/providers/lifenest_providers.dart';
import 'package:lifenest_mobile/core/widgets/lifenest_primitives.dart';
import 'package:lifenest_mobile/features/notifications/data/notifications_repository.dart';
import 'package:lifenest_mobile/main.dart';
import 'package:lifenest_mobile/navigation/app_shell.dart';

void main() {
  RouteFactory signedInRoutes() {
    return LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
      LifeNestRouteDependencies.fromProviders(
        LifeNestProviders.local(),
        startSignedIn: true,
      ),
    );
  }

  group('App shell header affordances', () {
    testWidgets('exposes search, notifications, cart, and safety resources', (
      tester,
    ) async {
      await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedInRoutes()));
      await tester.pump();

      expect(find.byTooltip('Search'), findsOneWidget);
      expect(find.byTooltip('Notifications'), findsOneWidget);
      expect(find.byTooltip('Cart'), findsOneWidget);
      expect(find.byTooltip('Safety resources'), findsOneWidget);
    });

    testWidgets('loads notification badge from unread count API', (
      tester,
    ) async {
      final providers = LifeNestProviders.local();
      final notifications = _FakeNotificationsRepository(unread: 7);
      providers.notificationsRepository.overrideWith(notifications);

      await tester.pumpWidget(
        MaterialApp(
          home: AppShell(providers: providers, notificationUserId: 'creator-1'),
        ),
      );
      await tester.pump();
      await tester.pump();

      expect(notifications.lastUnreadUserId, 'creator-1');
      expect(find.byTooltip('Notifications'), findsOneWidget);
      expect(find.text('7'), findsOneWidget);
    });

    testWidgets('hides cart when NextGen is selected and locked', (
      tester,
    ) async {
      const activeDistrict = DistrictRegistry.nextGen;

      await tester.pumpWidget(
        MaterialApp(
          home: LifeNestNavigationShell(
            activeDistrict: activeDistrict,
            selectedDestination: LifeNestHandrailDestination.districts,
            unreadNotifications: 3,
            cartItemCount: 2,
            showCart: activeDistrict.id != DistrictRegistry.nextGen.id,
            child: const SizedBox.shrink(),
          ),
        ),
      );
      await tester.pump();

      expect(find.byTooltip('Search'), findsOneWidget);
      expect(find.byTooltip('Notifications'), findsOneWidget);
      expect(find.byTooltip('Safety resources'), findsOneWidget);
      expect(find.byTooltip('Cart'), findsNothing);

      final nextGenChip = tester.widget<LifeNestDistrictChip>(
        find.byWidgetPredicate(
          (widget) =>
              widget is LifeNestDistrictChip &&
              widget.district.id == DistrictRegistry.nextGen.id,
        ),
      );
      expect(nextGenChip.selected, isTrue);
      expect(nextGenChip.locked, isTrue);
    });

    testWidgets('does not duplicate safety affordance on desktop rail layout', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(1280, 900);
      tester.view.devicePixelRatio = 1;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      await tester.pumpWidget(LifeNestApp(onGenerateRoute: signedInRoutes()));
      await tester.pump();

      expect(find.text('Safety'), findsOneWidget);
      expect(find.byTooltip('Safety resources'), findsNothing);
    });
  });
}

class _FakeNotificationsRepository extends NotificationsRepository {
  _FakeNotificationsRepository({required this.unread})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final int unread;
  String? lastUnreadUserId;

  @override
  Future<int> unreadCount(String userId) async {
    lastUnreadUserId = userId;
    return unread;
  }
}
