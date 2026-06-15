import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/components/lifenest_spark.dart';
import 'package:lifenest_design_system/tokens/lifenest_color_tokens.dart';

void main() {
  group('LifeNestSpark', () {
    testWidgets('renders idle state', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(1200, 4000);
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Center(
              child: LifeNestSpark(
                state: LifeNestSparkState.idle,
                size: 48,
              ),
            ),
          ),
        ),
      );

      expect(find.byType(LifeNestSpark), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(LifeNestSpark),
          matching: find.byType(CustomPaint),
        ),
        findsOneWidget,
      );
    });

    testWidgets('renders thinking state', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(1200, 4000);
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Center(
              child: LifeNestSpark(
                state: LifeNestSparkState.thinking,
                size: 48,
              ),
            ),
          ),
        ),
      );

      expect(find.byType(LifeNestSpark), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(LifeNestSpark),
          matching: find.byType(CustomPaint),
        ),
        findsOneWidget,
      );

      // Thinking state repeats indefinitely, so pumpAndSettle would never
      // settle. Advance a bounded amount to exercise the animation instead.
      await tester.pump(const Duration(milliseconds: 100));
    });

    testWidgets('renders celebrate state', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(1200, 4000);
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Center(
              child: LifeNestSpark(
                state: LifeNestSparkState.celebrate,
                size: 48,
              ),
            ),
          ),
        ),
      );

      expect(find.byType(LifeNestSpark), findsOneWidget);

      // Pump for celebrate animation
      await tester.pumpAndSettle();
    });

    testWidgets('renders rest state', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(1200, 4000);
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Center(
              child: LifeNestSpark(
                state: LifeNestSparkState.rest,
                size: 48,
              ),
            ),
          ),
        ),
      );

      expect(find.byType(LifeNestSpark), findsOneWidget);
      expect(
        find.descendant(
          of: find.byType(LifeNestSpark),
          matching: find.byType(CustomPaint),
        ),
        findsOneWidget,
      );
    });

    testWidgets('respects reduce-motion', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(1200, 4000);
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);

      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) {
            return MediaQuery(
              data: MediaQuery.of(context).copyWith(disableAnimations: true),
              child: child!,
            );
          },
          home: Scaffold(
            body: Center(
              child: LifeNestSpark(
                state: LifeNestSparkState.thinking,
                size: 48,
              ),
            ),
          ),
        ),
      );

      expect(find.byType(LifeNestSpark), findsOneWidget);

      // Pump once and verify no pending timers
      await tester.pump();
      expect(tester.binding.transientCallbackCount, 0);
    });

    testWidgets('supports custom color', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(1200, 4000);
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Center(
              child: LifeNestSpark(
                state: LifeNestSparkState.idle,
                size: 48,
                color: LifeNestColors.verified,
              ),
            ),
          ),
        ),
      );

      expect(find.byType(LifeNestSpark), findsOneWidget);
    });

    testWidgets('supports custom size', (WidgetTester tester) async {
      tester.binding.window.physicalSizeTestValue = const Size(1200, 4000);
      addTearDown(tester.binding.window.clearPhysicalSizeTestValue);

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Center(
              child: LifeNestSpark(
                state: LifeNestSparkState.idle,
                size: 96,
              ),
            ),
          ),
        ),
      );

      expect(find.byType(LifeNestSpark), findsOneWidget);
      final renderObject = find.byType(SizedBox).evaluate().first.renderObject;
      expect(renderObject, isNotNull);
    });
  });
}
