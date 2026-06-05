import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/features/wave6/ui/operations_profile_shells.dart';

void main() {
  Finder mainScroll() {
    return find
        .byWidgetPredicate(
          (widget) =>
              widget is Scrollable &&
              (widget.axisDirection == AxisDirection.down ||
                  widget.axisDirection == AxisDirection.up),
        )
        .first;
  }

  testWidgets('Wave 6 shell renders operations and profile sections', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: Scaffold(body: Wave6OperationsProfileShell())),
    );

    expect(find.text('Wave 6 Operations'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Operations and Safety'),
      360,
      scrollable: mainScroll(),
    );

    expect(find.text('Operations and Safety'), findsOneWidget);
    expect(find.text('Moderation queue'), findsWidgets);
    expect(find.text('Safety review placeholder'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Profile and Messaging'),
      420,
      scrollable: mainScroll(),
    );

    expect(find.text('Notifications'), findsOneWidget);
    expect(find.text('Direct messages'), findsOneWidget);
    expect(find.text('Saved library'), findsWidgets);
  });

  testWidgets('Wave 6 shell keeps creator commerce and gated states visible', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: Wave6OperationsProfileShell(
            state: Wave6OperationsProfileShellState.reviewRequired,
          ),
        ),
      ),
    );

    expect(find.text('Review required'), findsWidgets);

    await tester.scrollUntilVisible(
      find.text('Parent account placeholder'),
      520,
      scrollable: mainScroll(),
    );

    expect(find.text('Parent account placeholder'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Creator and Commerce'),
      640,
      scrollable: mainScroll(),
    );

    expect(find.text('Creator application'), findsOneWidget);
    expect(find.text('Upload studio'), findsOneWidget);
    expect(find.text('Course builder'), findsOneWidget);
    expect(find.text('Storefront manager'), findsOneWidget);
    expect(find.text('Orders'), findsWidgets);
    expect(find.text('Reviews'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('State Coverage'),
      640,
      scrollable: mainScroll(),
    );

    expect(find.text('No saved items'), findsOneWidget);
    expect(find.text('You are offline'), findsOneWidget);
    expect(find.text('Role locked'), findsOneWidget);
  });
}
