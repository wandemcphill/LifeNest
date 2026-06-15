import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/theme.dart';
import 'package:lifenest_mobile/features/wave5/ui/healthcare_shells.dart';

void main() {
  Future<void> pumpHealthcareShell(WidgetTester tester) async {
    tester.view.physicalSize = const Size(390, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(() {
      tester.view.resetPhysicalSize();
      tester.view.resetDevicePixelRatio();
    });

    await tester.pumpWidget(
      MaterialApp(
        theme: LifeNestTheme.light(),
        home: const Wave5HealthcareShell(),
      ),
    );
    await tester.pump();
  }

  testWidgets('renders Wave 5 healthcare preview sections', (tester) async {
    await pumpHealthcareShell(tester);

    expect(find.byType(Wave5HealthcareShell), findsOneWidget);
    expect(find.text('Wave 5 Healthcare'), findsOneWidget);
    expect(find.text('Healthcare Search'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Practitioner Profiles'),
      500,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Practitioner Profiles'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Consultation Booking'),
      500,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Consultation Booking'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Prescription Lifecycle'),
      500,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Consultation Room'), findsOneWidget);
    expect(find.text('Clinician review required'), findsOneWidget);

    await tester.scrollUntilVisible(
      find.text('Operational States'),
      700,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Tests and Labs'), findsOneWidget);
    expect(find.text('Hospitals and Pharmacies'), findsOneWidget);
    expect(find.text('Minor-care guardian access'), findsOneWidget);
    expect(find.text('Urgent safety copy'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
  });
}
