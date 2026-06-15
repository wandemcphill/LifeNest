import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/districts/district_registry.dart';
import 'package:lifenest_mobile/core/navigation/lifenest_route_registry.dart';
import 'package:lifenest_mobile/features/onboarding/ui/account_onboarding_shell.dart';

void main() {
  Future<void> pumpWave1Shell(
    WidgetTester tester,
    Widget child, {
    Size size = const Size(1400, 3600),
  }) async {
    tester.view.physicalSize = size;
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(MaterialApp(home: child));
    await tester.pump();
  }

  testWidgets('renders the Wave 1 account and onboarding surfaces', (
    tester,
  ) async {
    await pumpWave1Shell(tester, const Wave1AccountOnboardingShell());

    expect(find.text('Account and onboarding shell'), findsOneWidget);
    expect(find.text('Launch And Auth'), findsOneWidget);
    expect(find.text('Identity And Access'), findsOneWidget);
    expect(find.text('District And Profile Setup'), findsOneWidget);
    expect(find.text('Parental Consent Placeholder'), findsWidgets);

    expect(find.text('Splash / Launch'), findsOneWidget);
    expect(find.text('Auth Welcome'), findsOneWidget);
    expect(find.text('Sign In'), findsOneWidget);
    expect(find.text('Sign-Up Identity'), findsOneWidget);
    expect(find.text('DOB, Gender, Age Gate'), findsOneWidget);
    expect(find.text('District Selection'), findsOneWidget);
    expect(find.text('Profile Setup'), findsOneWidget);
    expect(find.text('Optional Contact Verification'), findsOneWidget);
    expect(find.text('Password Reset'), findsOneWidget);

    for (final district in DistrictRegistry.districts) {
      expect(find.text(district.label), findsWidgets);
    }
    expect(
      find.text('District Picker is reviewGatedPlaceholder'),
      findsOneWidget,
    );
    expect(find.text('Review gates: NextGen'), findsOneWidget);
  });

  testWidgets(
    'renders account loading, error, offline, locked, and gate states',
    (tester) async {
      await pumpWave1Shell(
        tester,
        const Wave1AccountOnboardingShell.states(showOfflineBanner: true),
        size: const Size(900, 1800),
      );

      expect(
        find.text('Offline preview - account actions are paused.'),
        findsOneWidget,
      );
      expect(find.text('Account State Gallery'), findsOneWidget);
      expect(find.text('Loading state'), findsOneWidget);
      expect(find.text('Sign-in error state'), findsOneWidget);
      expect(find.text('Offline account state'), findsOneWidget);
      expect(find.text('Account locked'), findsOneWidget);
      expect(find.text('Review-gated placeholder'), findsOneWidget);

      expect(find.text('Splash / Launch'), findsNothing);
      expect(find.text('District Selection'), findsNothing);
    },
  );

  test('preserves registry review gates for guarded account routes', () {
    final districtPicker = LifeNestUiRouteRegistry.resolve('/districts/picker');
    expect(districtPicker.isReviewGated, isTrue);
    expect(
      districtPicker.route.effectiveStatus,
      LifeNestUiRouteStatus.reviewGatedPlaceholder,
    );
    expect(
      districtPicker.placeholder!.reviewGates,
      contains(LifeNestRouteReviewGate.nextGen),
    );

    // The NextGen home is the canonical parent+nextGen guarded route in the
    // current registry.
    final parentConsent = LifeNestUiRouteRegistry.resolve('/districts/nextgen');
    expect(parentConsent.isReviewGated, isTrue);
    expect(
      parentConsent.placeholder!.reviewGates,
      containsAll(<LifeNestRouteReviewGate>[
        LifeNestRouteReviewGate.nextGen,
        LifeNestRouteReviewGate.parent,
      ]),
    );
  });
}
