import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_dispatcher.dart';
import 'package:lifenest_mobile/core/theme.dart';

import 'support/tolerant_golden_comparator.dart';

void main() {
  installTolerantGoldenComparator();
  Future<void> pumpRouteCatalogAtSize(WidgetTester tester, Size size) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(const _RouteCatalogGoldenApp());
    await tester.pumpAndSettle();
  }

  testWidgets('captures route catalogue at 360x800', (tester) async {
    await pumpRouteCatalogAtSize(tester, const Size(360, 800));

    await expectLater(
      find.byType(_RouteCatalogGoldenApp),
      matchesGoldenFile('goldens/lifenest_route_map_360x800.png'),
    );
  });

  testWidgets('captures route catalogue at 768x1024', (tester) async {
    await pumpRouteCatalogAtSize(tester, const Size(768, 1024));

    await expectLater(
      find.byType(_RouteCatalogGoldenApp),
      matchesGoldenFile('goldens/lifenest_route_map_768x1024.png'),
    );
  });

  testWidgets('captures route catalogue at 1280x900', (tester) async {
    await pumpRouteCatalogAtSize(tester, const Size(1280, 900));

    await expectLater(
      find.byType(_RouteCatalogGoldenApp),
      matchesGoldenFile('goldens/lifenest_route_map_1280x900.png'),
    );
  });
}

class _RouteCatalogGoldenApp extends StatelessWidget {
  const _RouteCatalogGoldenApp();

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'LifeNest Route Map Golden',
      debugShowCheckedModeBanner: false,
      theme: LifeNestTheme.build(),
      initialRoute: LifeNestRouteDispatcher.routeCatalogPath,
      onGenerateRoute: LifeNestRouteDispatcher.onGenerateRoute,
    );
  }
}
