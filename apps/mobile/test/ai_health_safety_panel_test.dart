import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/features/feed/widgets/ai_confidence_notice.dart';
import 'package:lifenest_mobile/features/health_ai/widgets/ai_health_safety_panel.dart';

void main() {
  testWidgets('NestReel care context notice is non-diagnostic and actionable', (
    tester,
  ) async {
    var escalated = false;

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: NestReelAiConfidenceNotice(
            confidence: 0.84,
            signals: const ['Reviewed creator', 'Health claim gated'],
            onEscalate: () {
              escalated = true;
            },
          ),
        ),
      ),
    );

    expect(find.text('Care context'), findsOneWidget);
    expect(
      find.text(
        'Educational content only. A clinician can help review personal concerns.',
      ),
      findsOneWidget,
    );
    expect(find.text('Request professional review'), findsOneWidget);
    expect(find.text('Reviewed creator'), findsOneWidget);

    await tester.tap(
      find.widgetWithText(TextButton, 'Request professional review'),
    );
    await tester.pump();

    expect(escalated, isTrue);
  });

  testWidgets(
    'report interpretation panel shows safety copy and unavailable review state',
    (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: AiHealthSafetyPanel.reportInterpretation(
              confidence: 0.42,
              professionalEscalationAvailable: false,
              supportingText: 'Possible pattern summary for discussion only.',
            ),
          ),
        ),
      );

      expect(find.text('Report interpretation safety'), findsWidgets);
      expect(find.text('Safety 42%'), findsOneWidget);
      expect(
        find.text(
          'Limited context support based on available context. This support level is not certainty.',
        ),
        findsOneWidget,
      );
      expect(
        find.text(
          'Use this to prepare questions for a professional. It is not a diagnosis, treatment plan, or urgent-care decision.',
        ),
        findsOneWidget,
      );
      expect(find.text('Professional review unavailable'), findsOneWidget);
      expect(find.byType(AnimatedContainer), findsNothing);
    },
  );
}
