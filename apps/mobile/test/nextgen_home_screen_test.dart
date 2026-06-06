import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/nextgen/nextgen.dart';

class _ConsentedNextGenRepository extends NextGenRepository {
  _ConsentedNextGenRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<NextGenHomeSnapshot> fetchHome() async =>
      NextGenHomeSnapshot.demo().copyWith(consentGranted: true).asLive();
}

class _FailingNextGenRepository extends NextGenRepository {
  _FailingNextGenRepository()
    : super(ApiClient(baseUri: Uri.parse('http://localhost')));

  @override
  Future<NextGenHomeSnapshot> fetchHome() async =>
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

Future<void> _pumpRepositoryResult(WidgetTester tester) async {
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 16));
}

void main() {
  group('NextGenHomeScreen', () {
    test('demo seed stays consent-gated and uses the local home path', () {
      expect(NextGenRepository.homePath, '/districts/nextgen/home');

      final demo = NextGenHomeSnapshot.demo();
      expect(demo.consentGranted, isFalse);
      expect(demo.reliability, NextGenDataReliability.offlineFallback);
      expect(demo.fallbackReason, 'demo_seed');

      final unlocked = demo.copyWith(consentGranted: true).asLive();
      final offline = unlocked.asOfflineFallback(
        reason: 'repository_unavailable',
      );
      expect(offline.consentGranted, isFalse);
      expect(offline.reliability, NextGenDataReliability.offlineFallback);
    });

    testWidgets('renders the safeguarding gate by default', (tester) async {
      await _pump(tester, const NextGenHomeScreen());

      expect(find.text('Consent-gated'), findsOneWidget);
      expect(
        find.text('Parent or guardian consent is required'),
        findsOneWidget,
      );
      expect(find.text('Request guardian consent'), findsOneWidget);
      expect(find.text('Safe preview'), findsOneWidget);
      expect(find.text('Locked'), findsOneWidget);
      expect(find.text('Guided learning'), findsOneWidget);
      expect(find.text('Family-supported access'), findsOneWidget);

      expect(find.text('Puberty education basics'), findsNothing);
      expect(find.text('Wellbeing and confidence'), findsNothing);
      expect(find.text('Study and stress support'), findsNothing);
    });

    testWidgets('guardian consent CTA invokes the supplied callback', (
      tester,
    ) async {
      var requests = 0;

      await _pump(
        tester,
        NextGenHomeScreen(
          onRequestGuardianConsent: () {
            requests += 1;
          },
        ),
      );

      await tester.tap(find.text('Request guardian consent'));
      expect(requests, 1);
    });

    testWidgets('shows education collections after consent is granted', (
      tester,
    ) async {
      await _pump(
        tester,
        NextGenHomeScreen(
          initialSnapshot: NextGenHomeSnapshot.demo().copyWith(
            consentGranted: true,
          ),
        ),
      );

      expect(find.text('Expert-guided collections'), findsOneWidget);
      expect(find.text('Puberty education basics'), findsOneWidget);
      expect(find.text('Wellbeing and confidence'), findsOneWidget);
      expect(find.text('Study and stress support'), findsOneWidget);
      expect(find.text('Trusted education guides'), findsOneWidget);
      expect(find.text('Request guardian consent'), findsNothing);
    });

    testWidgets('falls back offline to the locked seed', (tester) async {
      await _pump(
        tester,
        NextGenHomeScreen(repository: _FailingNextGenRepository()),
      );
      await _pumpRepositoryResult(tester);

      expect(find.text('Offline'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
      expect(
        find.text('Parent or guardian consent is required'),
        findsOneWidget,
      );
      expect(find.text('Request guardian consent'), findsOneWidget);
      expect(find.text('Puberty education basics'), findsNothing);
    });

    testWidgets('repository consent opens education collections', (
      tester,
    ) async {
      await _pump(
        tester,
        NextGenHomeScreen(repository: _ConsentedNextGenRepository()),
      );
      await _pumpRepositoryResult(tester);

      expect(find.text('Live'), findsOneWidget);
      expect(find.text('Expert-guided collections'), findsOneWidget);
      expect(find.text('Puberty education basics'), findsOneWidget);
      expect(find.text('Request guardian consent'), findsNothing);
    });
  });
}
