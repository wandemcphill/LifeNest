import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';
import 'package:lifenest_mobile/features/home/ui/home_feed_shell.dart';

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

  Finder semanticsLabel(String label) {
    return find.byWidgetPredicate(
      (widget) => widget is Semantics && widget.properties.label == label,
    );
  }

  testWidgets('home feed renders Wave 2 content sections', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: HomeFeedShell(activeDistrict: DistrictRegistry.vively),
        ),
      ),
    );

    expect(find.text('LifeNest Home'), findsOneWidget);
    expect(find.text('Vively start here'), findsOneWidget);
    expect(find.text('For You'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Upcoming Live Rooms'),
      420,
      scrollable: mainScroll(),
    );

    expect(find.text('Upcoming Live Rooms'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Support Groups'),
      420,
      scrollable: mainScroll(),
    );

    expect(find.text('Support Groups'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Recommended Courses'),
      520,
      scrollable: mainScroll(),
    );

    expect(find.text('Recommended Courses'), findsOneWidget);
    expect(find.text('Creators to Follow'), findsOneWidget);
  });

  testWidgets('home feed keeps review-gated states visible', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: HomeFeedShell(activeDistrict: DistrictRegistry.medSphere),
        ),
      ),
    );

    expect(find.text('MedSphere start here'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Ask a practitioner: hydration basics'),
      360,
      scrollable: mainScroll(),
    );

    expect(find.text('Review required'), findsWidgets);

    await tester.scrollUntilVisible(
      find.text('State Coverage'),
      640,
      scrollable: mainScroll(),
    );

    expect(find.text('NextGen placeholder'), findsOneWidget);
    expect(find.text('You are offline'), findsOneWidget);
  });

  testWidgets('home feed exposes feed accessibility states', (tester) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: HomeFeedShell(activeDistrict: DistrictRegistry.vively),
        ),
      ),
    );

    expect(
      semanticsLabel(
        'Morning check-in with LifeNest, video, muted by default, captions ready',
      ),
      findsOneWidget,
    );
    expect(find.text('Muted'), findsOneWidget);
    expect(find.text('Captions'), findsOneWidget);
    expect(
      semanticsLabel(
        'FitCircle form reset, course, reduced-motion static preview',
      ),
      findsOneWidget,
    );

    await tester.scrollUntilVisible(
      find.text('Upcoming Live Rooms'),
      420,
      scrollable: mainScroll(),
    );

    expect(
      semanticsLabel(
        'Trainer warm-up room, live, live room, captions available',
      ),
      findsOneWidget,
    );

    await tester.scrollUntilVisible(
      find.text('Support Groups'),
      420,
      scrollable: mainScroll(),
    );

    expect(
      semanticsLabel('Study and sleep, locked, locked guest preview'),
      findsOneWidget,
    );

    await tester.scrollUntilVisible(
      find.text('Recommended Courses'),
      520,
      scrollable: mainScroll(),
    );

    expect(
      semanticsLabel(
        'Creator room hosting, saved, commerce appreciation setup',
      ),
      findsOneWidget,
    );

    await tester.scrollUntilVisible(
      find.text('State Coverage'),
      640,
      scrollable: mainScroll(),
    );

    expect(
      semanticsLabel(
        'Home state previews: loading, empty, error, offline, locked',
      ),
      findsOneWidget,
    );
    expect(semanticsLabel('Home loading preview'), findsOneWidget);
  });
}
