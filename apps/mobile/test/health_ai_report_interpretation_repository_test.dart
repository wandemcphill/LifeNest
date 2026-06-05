import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/health_ai/health_ai.dart';

void main() {
  group('ReportInterpretationRepository', () {
    test(
      'posts metadata-only interpretation requests to the AI endpoint',
      () async {
        final apiClient = _FakeApiClient(
          postBody: _interpretationJson(
            id: 'interpretation-1',
            reportId: 'report-1',
          ),
        );
        final repository = ReportInterpretationRepository(apiClient);

        final interpretation = await repository.createReportInterpretation(
          const CreateReportInterpretationRequest(
            reportId: 'report-1',
            sourceLabel: 'CBC trend',
            sourceType: 'lab_result',
            observations: <String>['Fatigue noted by user'],
            questions: <String>['What should I ask a clinician?'],
            metadata: <String, Object?>{'collectionDate': '2026-05-27'},
          ),
        );

        expect(
          apiClient.lastPostPath,
          LifeNestApiEndpoints.aiReportInterpretations,
        );
        expect(apiClient.lastPostBody, isA<Map<String, Object?>>());
        expect(
          apiClient.lastPostBody,
          containsPair('consentScope', 'report_interpretation'),
        );
        expect(interpretation.id, 'interpretation-1');
        expect(interpretation.reportId, 'report-1');
        expect(
          interpretation.confidenceDisclosure.nonDiagnosticCopy,
          contains('not a diagnosis'),
        );
        expect(
          interpretation.escalationRouteHint,
          '/consultations/triage/specialist?source=report_interpretation&reportId=report-1',
        );
        expect(
          interpretation.providerDiscoveryRouteHint,
          '/medical/search-documents/search?source=report_interpretation&reportId=report-1&district=Lagos%20Mainland',
        );
        expect(
          interpretation.confidenceDisclosure.providerDiscoveryHint,
          contains('approved nearby doctors or hospitals'),
        );
      },
    );

    test('gets an existing interpretation by id', () async {
      final apiClient = _FakeApiClient(
        getBody: _interpretationJson(
          id: 'interpretation-2',
          reportId: 'report-2',
        ),
      );
      final repository = ReportInterpretationRepository(apiClient);

      final interpretation = await repository.fetchReportInterpretation(
        ' interpretation-2 ',
      );

      expect(
        apiClient.lastGetPath,
        LifeNestApiEndpoints.aiReportInterpretation('interpretation-2'),
      );
      expect(interpretation.id, 'interpretation-2');
    });

    test('rejects raw diagnostic or prescription payload language', () {
      expect(
        () => const CreateReportInterpretationRequest(
          metadata: <String, Object?>{'diagnosis': 'malaria'},
        ).toJson(),
        throwsA(isA<ReportInterpretationSafetyException>()),
      );

      expect(
        () => const CreateReportInterpretationRequest(
          observations: <String>['Prescription: start medication'],
        ).toJson(),
        throwsA(isA<ReportInterpretationSafetyException>()),
      );
    });

    test('builds metadata-only report interpretation requests from routes', () {
      final location =
          HealthAiReportInterpretationScreen.locationForReportMetadata(
            reportId: 'report one/2',
            displayName: 'Annual lab report metadata',
            reportKind: 'lab_result',
            fileName: 'annual-labs.pdf',
            issuerName: 'Mainland Diagnostics',
            documentDate: '2026-05-08T00:00:00.000Z',
            district: 'Lagos Mainland',
          );
      final request = HealthAiReportInterpretationScreen.requestFromLocation(
        '$location&extractedText=raw+report+body&diagnosis=malaria',
      );
      final json = request.toJson();

      expect(location, startsWith(healthAiReportInterpretationRoutePath));
      expect(json, containsPair('reportId', 'report one/2'));
      expect(json, containsPair('sourceLabel', 'Annual lab report metadata'));
      expect(json, containsPair('sourceType', 'lab_result'));
      expect(json, containsPair('professionalReviewRequested', true));
      expect(json, containsPair('consentScope', 'report_interpretation'));
      expect(json['observations'], isA<List<String>>());
      expect(json['questions'], isA<List<String>>());
      expect(json['metadata'], {
        'district': 'Lagos Mainland',
        'fileName': 'annual-labs.pdf',
        'metadataOnly': true,
      });
      expect(json.containsKey('extractedText'), isFalse);
      expect(json.containsKey('diagnosis'), isFalse);
    });

    test('sanitizes unsafe display helper text from API responses', () {
      final interpretation = ReportInterpretation.fromJson(
        _interpretationJson(
          summary: 'Diagnosis: anemia',
          observations: <String>['Treatment plan: start supplements'],
          nonDiagnosticCopy: 'You are healthy.',
          providerDiscoveryHint:
              'Provider discovery diagnosed this and says to start medicine.',
        ),
      );

      expect(interpretation.summary, 'Clinical note to review: anemia');
      expect(
        interpretation.observations.single,
        'Care-plan question to review: start supplements',
      );
      expect(
        interpretation.confidenceDisclosure.nonDiagnosticCopy,
        reportInterpretationNonDiagnosticCopy,
      );
      expect(
        interpretation.confidenceDisclosure.providerDiscoveryHint,
        reportInterpretationProviderDiscoveryCopy,
      );
    });

    test('low confidence marks professional review next steps appropriate', () {
      final interpretation = ReportInterpretation.fromJson(
        _interpretationJson(
          confidence: 0.31,
          level: 'low',
          professionalReviewRequested: false,
          professionalEscalationAvailable: false,
        ),
      );

      expect(interpretation.shouldOfferProfessionalReview, isTrue);
      expect(interpretation.confidenceDisclosure.confidence, 0.31);
      expect(
        interpretation.confidenceDisclosure.professionalEscalationAvailable,
        isFalse,
      );
    });
  });

  testWidgets(
    'result panel exposes confidence, safety copy, and prominent next steps',
    (tester) async {
      final interpretation = ReportInterpretation.fromJson(
        _interpretationJson(
          summary: 'Diagnosis: anemia',
          confidence: 0.42,
          level: 'low',
        ),
      );
      var escalated = false;
      String? openedProviderDiscoveryRoute;

      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: ReportInterpretationResultPanel(
                interpretation: interpretation,
                onEscalate: () {
                  escalated = true;
                },
                onOpenProviderDiscovery: (route) {
                  openedProviderDiscoveryRoute = route;
                },
              ),
            ),
          ),
        ),
      );

      expect(find.text('Clinical note to review: anemia'), findsOneWidget);
      expect(find.text('Safety 42%'), findsOneWidget);
      expect(
        find.textContaining('This support level is not certainty'),
        findsOneWidget,
      );
      expect(find.text(reportInterpretationNonDiagnosticCopy), findsOneWidget);
      expect(find.text('Recommended next steps'), findsOneWidget);
      expect(
        find.textContaining('professional review before acting'),
        findsOneWidget,
      );
      expect(
        find.text(
          'Escalation route: /consultations/triage/specialist?source=report_interpretation&reportId=report-1',
        ),
        findsOneWidget,
      );
      expect(
        find.textContaining('approved nearby doctors or hospitals'),
        findsOneWidget,
      );
      expect(
        find.text(
          'Provider discovery route: /medical/search-documents/search?source=report_interpretation&reportId=report-1&district=Lagos%20Mainland',
        ),
        findsOneWidget,
      );
      expect(find.text('Find approved providers'), findsOneWidget);
      expect(
        find.byWidgetPredicate(
          (widget) =>
              widget is Semantics &&
              (widget.properties.label ?? '').contains(
                'educational non-diagnostic report interpretation',
              ) &&
              (widget.properties.label ?? '').contains(
                'clinical safety support 42 percent and not certainty',
              ),
        ),
        findsOneWidget,
      );

      await tester.tap(
        find.widgetWithText(FilledButton, 'Review with professional'),
      );
      await tester.pump();

      expect(escalated, isTrue);

      final providerDiscoveryButton = find.widgetWithText(
        OutlinedButton,
        'Find approved providers',
      );
      await tester.ensureVisible(providerDiscoveryButton);
      await tester.pump();
      await tester.tap(providerDiscoveryButton);
      await tester.pump();

      expect(
        openedProviderDiscoveryRoute,
        '/medical/search-documents/search?source=report_interpretation&reportId=report-1&district=Lagos%20Mainland',
      );
    },
  );
}

Map<String, Object?> _interpretationJson({
  String id = 'interpretation-1',
  String reportId = 'report-1',
  String summary =
      'Educational interpretation for CBC trend based on metadata notes.',
  List<String> observations = const <String>['Fatigue noted by user'],
  List<String> questions = const <String>['What should I ask a clinician?'],
  double confidence = 0.67,
  String level = 'moderate',
  bool professionalReviewRequested = true,
  bool professionalEscalationAvailable = true,
  String nonDiagnosticCopy = reportInterpretationNonDiagnosticCopy,
  String providerDiscoveryHint =
      'Use provider discovery with your district to find approved nearby doctors or hospitals for professional review. This does not diagnose, prescribe, or decide urgency.',
}) {
  return <String, Object?>{
    'id': id,
    'reportId': reportId,
    'generatedAt': '2026-05-27T10:30:00.000Z',
    'sourceLabel': 'CBC trend',
    'sourceType': 'lab_result',
    'summary': summary,
    'observations': observations,
    'suggestedQuestions': questions,
    'safetyNotes': const <String>['review_with_professional'],
    'professionalReviewRequested': professionalReviewRequested,
    'confidenceDisclosure': <String, Object?>{
      'context': 'report_interpretation',
      'confidence': confidence,
      'level': level,
      'label':
          '${level[0].toUpperCase()}${level.substring(1)} educational confidence',
      'nonDiagnosticCopy': nonDiagnosticCopy,
      'professionalEscalationAvailable': professionalEscalationAvailable,
      'escalationLabel': 'Review with professional',
      'escalationRoute':
          '/consultations/triage/specialist?source=report_interpretation&reportId=$reportId',
      'providerDiscoveryHint': providerDiscoveryHint,
      'providerDiscoveryRoute':
          '/medical/search-documents/search?source=report_interpretation&reportId=$reportId&district=Lagos%20Mainland',
      'generatedAt': '2026-05-27T10:30:00.000Z',
      'reasons': const <String>['metadata_complete'],
    },
  };
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.postBody, this.getBody})
    : super(baseUri: Uri.parse('http://localhost/api'));

  final Object? postBody;
  final Object? getBody;
  String? lastPostPath;
  Object? lastPostBody;
  String? lastGetPath;

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastPostPath = path;
    lastPostBody = body;

    return ApiResponse(
      uri: Uri.parse('http://localhost/api$path'),
      statusCode: 201,
      headers: const <String, List<String>>{},
      body: postBody,
      rawBody: '',
    );
  }

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastGetPath = path;

    return ApiResponse(
      uri: Uri.parse('http://localhost/api$path'),
      statusCode: 200,
      headers: const <String, List<String>>{},
      body: getBody,
      rawBody: '',
    );
  }
}
