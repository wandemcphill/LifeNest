import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/lifenest_design_system.dart';

import 'package:lifenest_mobile/core/theme.dart';
import 'package:lifenest_mobile/features/home/home_screen.dart';

void main() {
  group('LifeNestHomeScreen', () {
    testWidgets('renders with Spark greeting, districts, and highlights', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(540, 1200);
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);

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
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);

      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.light(),
          home: const LifeNestHomeScreen(),
        ),
      );

      // Tap first district card
      await tester.tap(find.byType(LifeNestSurfaceCard).first);
      await tester.pumpAndSettle();

      expect(find.byType(SnackBar), findsOneWidget);
    });

    testWidgets('respects reduce-motion', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(540, 1200);
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);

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
