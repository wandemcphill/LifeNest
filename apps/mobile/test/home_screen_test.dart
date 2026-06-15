import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/lifenest_design_system.dart' hide LifeNestTheme;

import 'package:lifenest_mobile/core/theme.dart';
import 'package:lifenest_mobile/core/widgets/lifenest_primitives.dart';
import 'package:lifenest_mobile/features/home/home_screen.dart';

void main() {
  group('LifeNestHomeScreen', () {
    testWidgets('renders with Spark greeting, districts, and highlights', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(540, 1200);
      tester.binding.window.devicePixelRatioTestValue = 1.0;
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);
      addTearDown(tester.binding.window.clearDevicePixelRatioTestValue);

      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.light(),
          home: const LifeNestHomeScreen(),
        ),
      );

      expect(find.text('Your districts'), findsOneWidget);
      expect(find.text('Today across LifeNest'), findsOneWidget);
      expect(find.byType(LifeNestSpark), findsWidgets);
      expect(find.byType(LifeNestSurfaceCard), findsWidgets);
    });

    testWidgets('district cards are tappable', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(540, 1200);
      tester.binding.window.devicePixelRatioTestValue = 1.0;
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);
      addTearDown(tester.binding.window.clearDevicePixelRatioTestValue);

      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.light(),
          home: const LifeNestHomeScreen(),
        ),
      );

      // Tap the Vively district card specifically — the first surface card on
      // the screen is the greeting card, not a district, so target the district
      // by its rendered label.
      final districtCard = find.ancestor(
        of: find.text('Vively'),
        matching: find.byType(LifeNestSurfaceCard),
      );
      expect(districtCard, findsOneWidget);
      await tester.ensureVisible(districtCard);
      await tester.tap(districtCard);
      // The home screen hosts an infinitely-repeating LifeNestSpark, so
      // pumpAndSettle would never settle. Pump a bounded amount to let the
      // SnackBar animate in.
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));

      expect(find.byType(SnackBar), findsOneWidget);
    });

    testWidgets('respects reduce-motion', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(540, 1200);
      tester.binding.window.devicePixelRatioTestValue = 1.0;
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);
      addTearDown(tester.binding.window.clearDevicePixelRatioTestValue);

      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.light(),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(disableAnimations: true),
            child: child!,
          ),
          home: const LifeNestHomeScreen(),
        ),
      );

      await tester.pump();
      expect(find.byType(LifeNestHomeScreen), findsOneWidget);
    });
  });
}
