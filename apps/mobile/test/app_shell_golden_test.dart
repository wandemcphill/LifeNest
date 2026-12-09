import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/providers/lifenest_providers.dart';
import 'package:lifenest_mobile/features/notifications/data/notifications_repository.dart';
import 'package:lifenest_mobile/main.dart';

import 'support/tolerant_golden_comparator.dart';

void main() {
  installTolerantGoldenComparator();
  Future<_GoldenNotificationsRepository> pumpLifeNestAtSize(
    WidgetTester tester,
    Size size,
  ) async {
    final notifications = _GoldenNotificationsRepository(unread: 0);
    final providers = LifeNestProviders.local()
      ..notificationsRepository.overrideWith(notifications);

    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      LifeNestApp(
        onGenerateRoute:
            LifeNestRouteDispatcher.onGenerateRouteWithDependencies(
              LifeNestRouteDependencies.fromProviders(providers, startSignedIn: true),
            ),
      ),
    );
    await tester.pumpAndSettle();
    return notifications;
  }

  testWidgets('captures mobile shell at 360x800', (tester) async {
    final notifications = await pumpLifeNestAtSize(
      tester,
      const Size(360, 800),
    );
    expect(notifications.unreadCountCalls, greaterThan(0));

    await expectLater(
      find.byType(LifeNestApp),
      matchesGoldenFile('goldens/lifenest_shell_360x800.png'),
    );
  });

  testWidgets('captures tablet shell at 768x1024', (tester) async {
    await pumpLifeNestAtSize(tester, const Size(768, 1024));

    await expectLater(
      find.byType(LifeNestApp),
      matchesGoldenFile('goldens/lifenest_shell_768x1024.png'),
    );
  });

  testWidgets('captures desktop shell at 1280x900', (tester) async {
    await pumpLifeNestAtSize(tester, const Size(1280, 900));

    await expectLater(
      find.byType(LifeNestApp),
      matchesGoldenFile('goldens/lifenest_shell_1280x900.png'),
    );
  });
}

class _GoldenNotificationsRepository extends NotificationsRepository {
  _GoldenNotificationsRepository({required this.unread})
    : super(ApiClient(baseUri: Uri.parse('http://localhost/api')));

  final int unread;
  int unreadCountCalls = 0;

  @override
  Future<int> unreadCount(String userId) async {
    unreadCountCalls += 1;
    return unread;
  }
}
