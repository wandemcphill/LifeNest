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
    test('demo seed is unrestricted and uses the local home path', () {
      expect(NextGenRepository.homePath, '/districts/nextgen/home');

      final demo = NextGenHomeSnapshot.demo();
      expect(demo.consentGranted, isFalse);
      expect(demo.reliability, NextGenDataReliability.offlineFallback);
      expect(demo.fallbackReason, 'demo_seed');
      expect(
        demo.resilienceDescription.toLowerCase(),
        isNot(contains('locked')),
      );
      expect(
        demo.asLive().resilienceDescription.toLowerCase(),
        isNot(contains('consent-only')),
      );
      expect(
        demo.asLive().resilienceDescription.toLowerCase(),
        isNot(contains('consent-aware')),
      );

      final offline = demo.asOfflineFallback(reason: 'repository_unavailable');
      expect(offline.consentGranted, isFalse);
      expect(offline.reliability, NextGenDataReliability.offlineFallback);
    });

    testWidgets('renders collections and guides without a consent gate', (
      tester,
    ) async {
      await _pump(tester, const NextGenHomeScreen());

      expect(find.text('Youth education'), findsOneWidget);
      expect(find.text('Expert-guided collections'), findsOneWidget);
      expect(find.text('Puberty education basics'), findsOneWidget);
      expect(find.text('Wellbeing and confidence'), findsOneWidget);
      expect(find.text('Study and stress support'), findsOneWidget);
      expect(find.text('Trusted education guides'), findsOneWidget);
      expect(find.text('Youth wellbeing educator'), findsOneWidget);
      expect(find.textContaining('does not diagnose'), findsOneWidget);
      expect(find.text('Parent settings'), findsOneWidget);

      expect(find.text('Consent-gated'), findsNothing);
      expect(find.text('Request guardian consent'), findsNothing);
      expect(find.text('Safe preview'), findsNothing);
      expect(find.text('Locked'), findsNothing);
    });

    testWidgets('parent settings link invokes the supplied callback', (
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

      await tester.tap(find.text('Parent settings'));
      expect(requests, 1);
    });

    testWidgets('keeps education open when consent is explicitly false', (
      tester,
    ) async {
      await _pump(
        tester,
        NextGenHomeScreen(
          initialSnapshot: NextGenHomeSnapshot.demo().copyWith(
            consentGranted: false,
          ),
        ),
      );

      expect(find.text('Expert-guided collections'), findsOneWidget);
      expect(find.text('Puberty education basics'), findsOneWidget);
      expect(find.text('Trusted education guides'), findsOneWidget);
      expect(find.text('Request guardian consent'), findsNothing);
      expect(find.text('Consent-gated'), findsNothing);
    });

    testWidgets('falls back offline without locking education', (tester) async {
      await _pump(
        tester,
        NextGenHomeScreen(repository: _FailingNextGenRepository()),
      );
      await _pumpRepositoryResult(tester);

      expect(find.text('Offline fallback'), findsOneWidget);
      expect(find.text('Retry'), findsOneWidget);
      expect(find.text('Puberty education basics'), findsOneWidget);
      expect(find.text('Request guardian consent'), findsNothing);
      expect(find.text('Consent-gated'), findsNothing);
    });

    testWidgets('repository snapshot keeps education collections open', (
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
