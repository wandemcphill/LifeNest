import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_design_system/lifenest_design_system.dart' hide LifeNestTheme;

import 'package:lifenest_mobile/core/theme.dart';
import 'package:lifenest_mobile/core/widgets/lifenest_primitives.dart';
import 'package:lifenest_mobile/features/consultations/consultation_booking_screen.dart';
import 'package:lifenest_mobile/features/pharmacy/prescription_screen.dart';

void main() {
  group('Consultation Booking Flow', () {
    testWidgets('renders provider selection step', (WidgetTester tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.light(),
          home: const ConsultationBookingScreen(),
        ),
      );

      expect(find.text('Book consultation'), findsOneWidget);
      expect(find.text('Select a provider'), findsOneWidget);
      expect(find.text('Dr. Funke Okafor'), findsOneWidget);
    });

    testWidgets('progresses through steps', (WidgetTester tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.light(),
          home: const ConsultationBookingScreen(),
        ),
      );

      // Step 0: Select provider
      expect(find.text('Select a provider'), findsOneWidget);

      // Tap first provider
      await tester.tap(find.byType(LifeNestSurfaceCard).first);
      await tester.pumpAndSettle();

      // Step 1: Select mode
      expect(find.text('Choose consultation mode'), findsOneWidget);

      // Tap video call
      await tester.tap(find.byIcon(Icons.videocam_rounded).first);
      await tester.pumpAndSettle();

      // Step 2: Confirm — "Confirm booking" appears as both the step heading
      // and the action button label, so assert presence rather than a single hit.
      expect(find.text('Confirm booking'), findsWidgets);
      expect(find.text('₦5,000'), findsOneWidget);
    });
  });

  group('Prescription & Pharmacy Flow', () {
    testWidgets('displays prescription medications', (WidgetTester tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.light(),
          home: const PrescriptionScreen(),
        ),
      );

      expect(find.text('Your prescription'), findsOneWidget);
      expect(find.text('Metformin'), findsOneWidget);
      expect(find.text('Vitamin D3'), findsOneWidget);
      expect(find.text('500mg'), findsOneWidget);
    });

    testWidgets('progresses to pharmacy finder', (WidgetTester tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.light(),
          home: const PrescriptionScreen(),
        ),
      );

      expect(find.text('Prescribed medications'), findsOneWidget);

      // Tap "Find pharmacies"
      await tester.tap(find.byIcon(Icons.location_on_rounded));
      await tester.pumpAndSettle();

      // Now showing pharmacies
      expect(find.text('Pharmacies near you'), findsOneWidget);
      expect(find.text('MediCare Pharmacy'), findsOneWidget);
    });

    testWidgets('shows escrow security on order', (WidgetTester tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: LifeNestTheme.light(),
          home: const PrescriptionScreen(),
        ),
      );

      // Progress to order placement
      await tester.tap(find.byIcon(Icons.location_on_rounded));
      await tester.pumpAndSettle();

      await tester.tap(find.byType(LifeNestSurfaceCard).first);
      await tester.pumpAndSettle();

      // Verify escrow message
      expect(find.text('Payment secured with escrow'), findsOneWidget);
      expect(find.text('Delivery: 2-4 hours'), findsOneWidget);
    });
  });
}
