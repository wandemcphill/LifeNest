import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/thrivemen/thrivemen.dart';

class _LiveThriveMenRepository extends ThriveMenRepository {
  _LiveThriveMenRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<ThriveMenHomeSnapshot> fetchHome() async =>
      ThriveMenHomeSnapshot.demo().asLive();
}

class _FailingThriveMenRepository extends ThriveMenRepository {
  _FailingThriveMenRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<ThriveMenHomeSnapshot> fetchHome() async =>
      throw StateError('offline in test');
}

Future<void> _pump(WidgetTester tester, Widget child) {
  tester.view.physicalSize = const Size(1200, 4000);
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.reset);
  return tester.pumpWidget(MaterialApp(home: child));
}

void main() {
  group('ThriveMenHomeScreen', () {
    testWidgets('renders the bundled seed without a repository', (
      tester,
    ) async {
      await _pump(tester, const ThriveMenHomeScreen());

      expect(find.text('ThriveMen'), findsOneWidget);
      expect(find.text("Men's Wellness"), findsOneWidget);
      expect(find.text('A steady check-in for body and mind'), findsOneWidget);
      expect(find.text('Mental health & stress'), findsOneWidget);
      expect(find.text("Men's stress reset circle"), findsOneWidget);
      expect(find.text('Dr. Ibrahim Sani'), findsOneWidget);

      expect(find.text('Live'), findsNothing);
      expect(find.text('Offline'), findsNothing);
    });

    testWidgets('shows a live banner when the repository returns data', (
      tester,
    ) async {
      await _pump(
        tester,
        ThriveMenHomeScreen(repository: _LiveThriveMenRepository()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Live'), findsOneWidget);
      expect(find.text('A steady check-in for body and mind'), findsOneWidget);
    });

    testWidgets('falls back to offline seed when the repository fails', (
      tester,
    ) async {
      await _pump(
        tester,
        ThriveMenHomeScreen(repository: _FailingThriveMenRepository()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Offline'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
      expect(find.text('Mental health & stress'), findsOneWidget);
    });

    testWidgets('invokes interaction callbacks', (tester) async {
      ThriveMenCollection? openedCollection;
      ThriveMenCircle? joinedCircle;
      var checkIns = 0;

      await _pump(
        tester,
        ThriveMenHomeScreen(
          onOpenCollection: (collection) => openedCollection = collection,
          onJoinCircle: (circle) => joinedCircle = circle,
          onLogCheckIn: () => checkIns++,
        ),
      );

      await tester.tap(find.text('Log strength & mind check-in'));
      expect(checkIns, 1);

      await tester.ensureVisible(find.text('Mental health & stress'));
      await tester.tap(find.text('Mental health & stress'));
      expect(openedCollection?.id, 'col-mental-health-stress');

      await tester.ensureVisible(find.text('Join live circle'));
      await tester.tap(find.text('Join live circle'));
      expect(joinedCircle?.id, 'circle-stress-reset');
    });
  });
}
