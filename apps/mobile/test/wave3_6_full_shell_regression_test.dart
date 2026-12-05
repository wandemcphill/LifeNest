import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/theme.dart';
import 'package:lifenest_mobile/features/wave3/ui/community_learning_shells.dart';
import 'package:lifenest_mobile/features/wave4/ui/commerce_creator_shells.dart';
import 'package:lifenest_mobile/features/wave5/ui/healthcare_shells.dart';
import 'package:lifenest_mobile/features/wave6/ui/operations_profile_shells.dart';

void main() {
  Future<void> pumpRegressionShell(
    WidgetTester tester,
    Widget child, {
    Size size = const Size(1200, 1400),
    bool wrapInScaffold = false,
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.build(),
        home: wrapInScaffold ? Scaffold(body: child) : child,
      ),
    );
    await tester.pump();
  }

  Finder mainVerticalScroll() {
    return find
        .byWidgetPredicate(
          (widget) =>
              widget is Scrollable &&
              widget.axisDirection == AxisDirection.down,
        )
        .first;
  }

  Future<void> scrollUntilText(
    WidgetTester tester,
    String text, {
    double delta = 720,
  }) async {
    await tester.scrollUntilVisible(
      find.text(text),
      delta,
      scrollable: mainVerticalScroll(),
    );
    await tester.pump();
  }

  testWidgets(
    'Wave 3 full shell keeps loaded sections and shared state variants',
    (tester) async {
      await pumpRegressionShell(
        tester,
        const Wave3CommunityLearningShell(showOfflineBanner: true),
        size: const Size(1100, 1500),
      );

      expect(find.byType(Wave3CommunityLearningShell), findsOneWidget);
      expect(find.text('Community learning shells'), findsOneWidget);
      expect(
        find.text('Offline preview - community learning actions are paused.'),
        findsOneWidget,
      );

      await scrollUntilText(tester, 'Room player');
      expect(find.text('Rooms discovery'), findsOneWidget);
      expect(find.text('Room player'), findsOneWidget);

      await scrollUntilText(tester, 'Support post detail');
      expect(find.text('Support group discovery'), findsOneWidget);
      expect(find.text('Support post detail'), findsOneWidget);

      await scrollUntilText(tester, 'Course completion');
      expect(find.text('Course discovery'), findsOneWidget);
      expect(find.text('Course completion'), findsOneWidget);

      await scrollUntilText(tester, 'Shared states');
      expect(find.text('Could not load courses'), findsOneWidget);
      expect(find.text('Offline mode'), findsOneWidget);
      expect(find.text('Review-gated placeholder'), findsWidgets);
    },
  );

  testWidgets(
    'Wave 4 full shell keeps commerce loaded content and gated states',
    (tester) async {
      await pumpRegressionShell(
        tester,
        const Wave4CommerceCreatorShell(),
        size: const Size(1180, 1300),
      );

      expect(find.byType(Wave4CommerceCreatorShell), findsOneWidget);
      expect(find.text('Wave 4 Creator Commerce'), findsOneWidget);
      expect(find.text('Creator Dashboard'), findsOneWidget);
      expect(
        find.text('Offline preview state - payment actions are paused.'),
        findsOneWidget,
      );

      await scrollUntilText(tester, 'Wallet And Payment States');
      expect(find.text('Korapay'), findsWidgets);
      expect(find.text('Paystack'), findsWidgets);

      await scrollUntilText(tester, 'Explicit Preview States', delta: 900);
      expect(find.text('Payment sync error'), findsOneWidget);
      expect(find.text('Offline payment state'), findsOneWidget);
      expect(find.text('Creator tools locked'), findsOneWidget);
      expect(find.text('KYC review pending'), findsOneWidget);
    },
  );

  testWidgets(
    'Wave 5 full shell keeps healthcare loaded content and review states',
    (tester) async {
      await pumpRegressionShell(
        tester,
        const Wave5HealthcareShell(),
        size: const Size(430, 1100),
      );

      expect(find.byType(Wave5HealthcareShell), findsOneWidget);
      expect(find.text('Wave 5 Healthcare'), findsOneWidget);
      expect(find.text('Healthcare Search'), findsOneWidget);
      expect(find.text('Regulatory and clinical review gate'), findsOneWidget);

      await scrollUntilText(tester, 'Prescriptions Placeholder');
      expect(find.text('Prescription workflow locked'), findsOneWidget);

      await scrollUntilText(tester, 'Preview States', delta: 820);
      expect(find.text('Directory unavailable'), findsOneWidget);
      expect(find.text('Offline preview'), findsOneWidget);
      expect(find.text('Minor-care intake locked'), findsOneWidget);

      await scrollUntilText(tester, 'Urgent safety copy', delta: 540);
      expect(find.text('Urgent safety copy'), findsOneWidget);
    },
  );

  testWidgets('Wave 6 full shell keeps loaded operations profile content', (
    tester,
  ) async {
    await pumpRegressionShell(
      tester,
      const Wave6OperationsProfileShell(),
      size: const Size(1180, 1400),
      wrapInScaffold: true,
    );

    expect(find.byType(Wave6OperationsProfileShell), findsOneWidget);
    expect(find.text('Wave 6 Operations'), findsOneWidget);
    expect(find.text('Preview shell ready'), findsOneWidget);
    expect(find.text('Loaded'), findsOneWidget);

    await scrollUntilText(tester, 'Operations and Safety');
    expect(find.text('Moderation queue'), findsWidgets);
    expect(find.text('Safety review placeholder'), findsOneWidget);

    await scrollUntilText(tester, 'Creator and Commerce', delta: 860);
    expect(find.text('Creator application'), findsOneWidget);
    expect(find.text('Storefront manager'), findsOneWidget);

    await scrollUntilText(tester, 'State Coverage', delta: 860);
    expect(find.text('No saved items'), findsOneWidget);
    expect(find.text('Role locked'), findsOneWidget);
  });

  testWidgets('Wave 6 full shell preserves review-required variant', (
    tester,
  ) async {
    await pumpRegressionShell(
      tester,
      const Wave6OperationsProfileShell(
        state: Wave6OperationsProfileShellState.reviewRequired,
        showStateCoverage: false,
      ),
      size: const Size(1180, 1400),
      wrapInScaffold: true,
    );

    expect(find.text('Review required'), findsWidgets);
    expect(
      find.text(
        'Sensitive safety tools stay on their own review path. Parent or guardian review is optional and does not close NextGen.',
      ),
      findsOneWidget,
    );

    await scrollUntilText(tester, 'Parent account placeholder', delta: 760);
    expect(find.text('Parent account placeholder'), findsOneWidget);

    await scrollUntilText(tester, 'Profile and Messaging', delta: 760);
    expect(find.text('Notifications'), findsWidgets);
    expect(find.text('Direct messages'), findsOneWidget);
  });
}
