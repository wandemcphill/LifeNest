import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/consultations/consultations.dart';

void main() {
  testWidgets('loads professional review triage with safety copy', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(900, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final repository = _FakeProfessionalReviewTriageRepository(
      result: const ProfessionalReviewTriageResult(
        symptom: 'professional review',
        suggestedSpecialist: 'General Practitioner',
      ),
    );

    await tester.pumpWidget(
      MaterialApp(
        home: ProfessionalReviewTriageScreen(
          query: ProfessionalReviewTriageQuery.fromLocation(
            '/consultations/triage/specialist?source=report_interpretation'
            '&reportId=report-1',
          ),
          repository: repository,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(repository.lastQuery?.source, 'report_interpretation');
    expect(repository.lastQuery?.reportId, 'report-1');
    expect(find.text('Professional review triage'), findsWidgets);
    expect(find.textContaining('does not diagnose'), findsOneWidget);
    expect(find.text('Suggested review type'), findsOneWidget);
    expect(find.text('General Practitioner'), findsOneWidget);
    expect(find.text('Find approved providers'), findsOneWidget);
  });

  testWidgets('provider action opens approved provider discovery route', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(900, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        home: ProfessionalReviewTriageScreen(
          query: ProfessionalReviewTriageQuery.fromLocation(
            '/consultations/triage/specialist?source=report_interpretation'
            '&reportId=report-1'
            '&district=Lagos%20Mainland',
          ),
          initialResult: const ProfessionalReviewTriageResult(
            symptom: 'pregnancy review',
            suggestedSpecialist: 'Gynecologist',
          ),
        ),
        onGenerateRoute: (settings) {
          return MaterialPageRoute<void>(
            settings: settings,
            builder: (_) =>
                Scaffold(body: Text(settings.name ?? 'missing route')),
          );
        },
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Find approved providers'));
    await tester.pumpAndSettle();

    expect(
      find.text(
        '/medical/search-documents/search?q=Gynecologist&source=report_interpretation&reportId=report-1&district=Lagos+Mainland&type=professional',
      ),
      findsOneWidget,
    );
  });

  testWidgets('shows retryable error state', (tester) async {
    final repository = _FakeProfessionalReviewTriageRepository(error: true);

    await tester.pumpWidget(
      MaterialApp(
        home: ProfessionalReviewTriageScreen(
          query: ProfessionalReviewTriageQuery.fromLocation(
            '/consultations/triage/specialist?symptom=review',
          ),
          repository: repository,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Unable to prepare review triage'), findsOneWidget);
    expect(find.text('Retry'), findsOneWidget);
  });
}

class _FakeProfessionalReviewTriageRepository
    extends ProfessionalReviewTriageRepository {
  _FakeProfessionalReviewTriageRepository({this.result, this.error = false})
    : super(ApiClient(baseUri: Uri.parse('https://api.lifenest.test')));

  final ProfessionalReviewTriageResult? result;
  final bool error;
  ProfessionalReviewTriageQuery? lastQuery;

  @override
  Future<ProfessionalReviewTriageResult> suggestSpecialist(
    ProfessionalReviewTriageQuery query,
  ) async {
    lastQuery = query;
    if (error) {
      throw StateError('network offline');
    }

    return result ??
        const ProfessionalReviewTriageResult(
          symptom: 'professional review',
          suggestedSpecialist: 'General Practitioner',
        );
  }
}
