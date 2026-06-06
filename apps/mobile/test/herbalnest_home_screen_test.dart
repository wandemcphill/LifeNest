import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/herbalnest/herbalnest.dart';

class _LiveHerbalNestRepository extends HerbalNestRepository {
  _LiveHerbalNestRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<HerbalNestHomeSnapshot> fetchHome() async =>
      HerbalNestHomeSnapshot.demo().asLive();
}

class _FailingHerbalNestRepository extends HerbalNestRepository {
  _FailingHerbalNestRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<HerbalNestHomeSnapshot> fetchHome() async =>
      throw StateError('offline in test');
}

Future<void> _pump(WidgetTester tester, Widget child) {
  // Use a tall surface so the whole ListView builds (children below the
  // default 800x600 fold are otherwise lazily skipped and not findable).
  tester.view.physicalSize = const Size(1200, 4000);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);
  return tester.pumpWidget(MaterialApp(home: child));
}

void main() {
  group('HerbalNestHomeScreen', () {
    testWidgets('renders the bundled seed without a repository', (
      tester,
    ) async {
      await _pump(tester, const HerbalNestHomeScreen());

      expect(find.text('HerbalNest'), findsOneWidget);
      expect(find.text('Traditional Medicine'), findsOneWidget);
      expect(find.text('Learn about traditional wellness, safely'), findsOneWidget);
      expect(find.text('Traditional practices, respectfully explained'), findsOneWidget);
      expect(find.text('Herb safety orientation'), findsOneWidget);
      expect(find.text('Herbalist Amina Okafor'), findsOneWidget);
      expect(
        find.text(
          'Educational only — not medical advice. Some remedies interact '
          'with medication. Consult a qualified professional.',
        ),
        findsWidgets,
      );

      // No repository => no data-reliability banner.
      expect(find.text('Live'), findsNothing);
      expect(find.text('Offline'), findsNothing);
    });

    testWidgets('shows a live banner when the repository returns data', (
      tester,
    ) async {
      await _pump(
        tester,
        HerbalNestHomeScreen(repository: _LiveHerbalNestRepository()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Live'), findsOneWidget);
      expect(find.text('Learn about traditional wellness, safely'), findsOneWidget);
      expect(
        find.text(
          'Educational only — not medical advice. Some remedies interact '
          'with medication. Consult a qualified professional.',
        ),
        findsWidgets,
      );
    });

    testWidgets('falls back to offline seed when the repository fails', (
      tester,
    ) async {
      await _pump(
        tester,
        HerbalNestHomeScreen(repository: _FailingHerbalNestRepository()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Offline'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
      // Seed content is still visible so the screen is never empty.
      expect(find.text('Herb safety fundamentals'), findsOneWidget);
      expect(
        find.text(
          'Educational only — not medical advice. Some remedies interact '
          'with medication. Consult a qualified professional.',
        ),
        findsWidgets,
      );
    });

    testWidgets('invokes interaction callbacks', (tester) async {
      HerbalNestCollection? openedCollection;
      HerbalNestLearningCircle? joinedCircle;
      HerbalNestPractitioner? openedPractitioner;
      var safetyReviews = 0;

      await _pump(
        tester,
        HerbalNestHomeScreen(
          onOpenCollection: (collection) => openedCollection = collection,
          onJoinCircle: (circle) => joinedCircle = circle,
          onOpenPractitioner: (practitioner) =>
              openedPractitioner = practitioner,
          onReviewSafety: () => safetyReviews++,
        ),
      );

      await tester.tap(find.text('Review safety checklist'));
      expect(safetyReviews, 1);

      await tester.ensureVisible(
        find.text('Traditional practices, respectfully explained'),
      );
      await tester.tap(find.text('Traditional practices, respectfully explained'));
      expect(openedCollection?.id, 'col-traditional-practices');

      await tester.ensureVisible(find.text('Join learning circle'));
      await tester.tap(find.text('Join learning circle'));
      expect(joinedCircle?.id, 'circle-safety-orientation');

      await tester.ensureVisible(find.text('Herbalist Amina Okafor'));
      await tester.tap(find.text('Herbalist Amina Okafor'));
      expect(openedPractitioner?.id, 'practitioner-amina');
    });
  });
}
