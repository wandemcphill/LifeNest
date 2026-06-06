import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/fitcircle/fitcircle.dart';

class _LiveFitCircleRepository extends FitCircleRepository {
  _LiveFitCircleRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<FitCircleHomeSnapshot> fetchHome() async =>
      FitCircleHomeSnapshot.demo().asLive();
}

class _FailingFitCircleRepository extends FitCircleRepository {
  _FailingFitCircleRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<FitCircleHomeSnapshot> fetchHome() async =>
      throw StateError('offline in test');
}

Future<void> _pump(WidgetTester tester, Widget child) {
  tester.view.physicalSize = const Size(1200, 4000);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);
  return tester.pumpWidget(MaterialApp(home: child));
}

void main() {
  group('FitCircleHomeScreen', () {
    testWidgets('renders the bundled seed without a repository', (
      tester,
    ) async {
      await _pump(tester, const FitCircleHomeScreen());

      expect(find.text('FitCircle'), findsOneWidget);
      expect(find.text('Fitness & Wellness'), findsOneWidget);
      expect(find.text('Strength streak: day 4'), findsOneWidget);
      expect(find.text('Live classes'), findsNWidgets(2));
      expect(find.text('Morning mobility live class'), findsOneWidget);
      expect(find.text('Coach Sade Okafor'), findsOneWidget);

      expect(find.text('Live'), findsNothing);
      expect(find.text('Offline'), findsNothing);
    });

    testWidgets('shows a live banner when the repository returns data', (
      tester,
    ) async {
      await _pump(
        tester,
        FitCircleHomeScreen(repository: _LiveFitCircleRepository()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Live'), findsOneWidget);
      expect(find.text('Strength streak: day 4'), findsOneWidget);
    });

    testWidgets('falls back to offline seed when the repository fails', (
      tester,
    ) async {
      await _pump(
        tester,
        FitCircleHomeScreen(repository: _FailingFitCircleRepository()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Offline'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
      expect(find.text('Programs: strength, mobility, cardio'), findsOneWidget);
    });

    testWidgets('invokes interaction callbacks', (tester) async {
      FitCircleCollection? openedCollection;
      FitCircleClass? joinedClass;
      var starts = 0;

      await _pump(
        tester,
        FitCircleHomeScreen(
          onOpenCollection: (collection) => openedCollection = collection,
          onJoinClass: (fitClass) => joinedClass = fitClass,
          onStartSession: () => starts++,
        ),
      );

      await tester.tap(find.text('Start today\'s session'));
      expect(starts, 1);

      await tester.ensureVisible(find.text('Live classes').first);
      await tester.tap(find.text('Live classes').first);
      expect(openedCollection?.id, 'col-live-classes');

      await tester.ensureVisible(find.text('Join live class').first);
      await tester.tap(find.text('Join live class').first);
      expect(joinedClass?.id, 'class-morning-mobility');
    });
  });
}
