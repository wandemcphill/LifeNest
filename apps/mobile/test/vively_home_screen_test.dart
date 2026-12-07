import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/Vively/vively.dart';

class _LiveVivelyRepository extends VivelyRepository {
  _LiveVivelyRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<VivelyHomeSnapshot> fetchHome() async =>
      VivelyHomeSnapshot.demo().asLive();
}

class _FailingVivelyRepository extends VivelyRepository {
  _FailingVivelyRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<VivelyHomeSnapshot> fetchHome() async =>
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
  group('VivelyHomeScreen', () {
    testWidgets('renders the bundled seed without a repository', (tester) async {
      await _pump(tester, const VivelyHomeScreen());

      expect(find.text('Vively'), findsOneWidget);
      expect(find.text("Women's Wellness"), findsOneWidget);
      expect(find.text('A calm window to plan and move'), findsOneWidget);
      expect(find.text('Fertility, simply explained'), findsOneWidget);
      expect(find.text('First-time mothers circle'), findsOneWidget);
      expect(find.text('Dr. Amara Nwosu'), findsOneWidget);

      // No repository => no data-reliability banner.
      expect(find.text('Live'), findsNothing);
      expect(find.text('Offline'), findsNothing);
    });

    testWidgets('shows a live banner when the repository returns data', (
      tester,
    ) async {
      await _pump(
        tester,
        VivelyHomeScreen(repository: _LiveVivelyRepository()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Live'), findsOneWidget);
      expect(find.text('A calm window to plan and move'), findsOneWidget);
    });

    testWidgets('shows an error instead of the demo seed when the repository fails', (
      tester,
    ) async {
      await _pump(
        tester,
        VivelyHomeScreen(repository: _FailingVivelyRepository()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Vively could not be loaded'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
      expect(find.text('Dr. Amara Nwosu'), findsNothing);
      expect(find.text('Fertility, simply explained'), findsNothing);
    });

    testWidgets('invokes interaction callbacks', (tester) async {
      VivelyCollection? openedCollection;
      VivelyCircle? joinedCircle;
      var checkIns = 0;

      await _pump(
        tester,
        VivelyHomeScreen(
          onOpenCollection: (collection) => openedCollection = collection,
          onJoinCircle: (circle) => joinedCircle = circle,
          onLogCheckIn: () => checkIns++,
        ),
      );

      await tester.tap(find.text("Log today's check-in"));
      expect(checkIns, 1);

      await tester.ensureVisible(find.text('Fertility, simply explained'));
      await tester.tap(find.text('Fertility, simply explained'));
      expect(openedCollection?.id, 'col-fertility-basics');

      await tester.ensureVisible(find.text('Join live circle'));
      await tester.tap(find.text('Join live circle'));
      expect(joinedCircle?.id, 'circle-firsttime-mothers');
    });
  });
}
