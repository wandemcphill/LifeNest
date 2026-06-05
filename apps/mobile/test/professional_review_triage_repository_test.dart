import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/consultations/consultations.dart';

void main() {
  test('preserves safe route context while sending only symptom to the API', () {
    final query = ProfessionalReviewTriageQuery.fromLocation(
      '/consultations/triage/specialist?source=report_interpretation'
      '&reportId=report%20one%2F2'
      '&symptom=pregnancy%20review'
      '&district=Lagos%20Mainland'
      '&diagnosis=ignored'
      '&treatment=ignored'
      '&extractedText=ignored',
    );

    expect(query.source, 'report_interpretation');
    expect(query.reportId, 'report one/2');
    expect(query.symptom, 'pregnancy review');
    expect(query.district, 'Lagos Mainland');
    expect(query.toApiBody(), {'symptom': 'pregnancy review'});
    expect(query.toApiQueryParameters(), {
      'source': 'report_interpretation',
      'reportId': 'report one/2',
    });
    expect(query.toApiBody().containsKey('diagnosis'), isFalse);
    expect(query.toApiBody().containsKey('treatment'), isFalse);
    expect(query.toApiBody().containsKey('extractedText'), isFalse);
    expect(
      query.providerDiscoveryRoute,
      '/medical/search-documents/search?source=report_interpretation&reportId=report+one%2F2&district=Lagos+Mainland&type=professional',
    );
  });

  test('falls back to report interpretation review reason', () {
    final query = ProfessionalReviewTriageQuery.fromLocation(
      '/consultations/triage/specialist?source=report_interpretation'
      '&reportId=report-1',
    );

    expect(query.triageSymptom, 'report interpretation professional review');
    expect(query.toApiBody(), {
      'symptom': 'report interpretation professional review',
    });
  });

  test(
    'posts to consultation triage endpoint and parses safety result',
    () async {
      final apiClient = _FakeApiClient(
        body: {
          'symptom': 'pregnancy review',
          'suggestedSpecialist': 'Gynecologist',
          'escalation': {
            'mode': 'professional_review',
            'source': 'report_interpretation',
            'reportId': 'report-1',
            'nonDiagnosticCopy': 'Route only, not diagnosis.',
          },
        },
      );
      final repository = ProfessionalReviewTriageRepository(apiClient);

      final result = await repository.suggestSpecialist(
        ProfessionalReviewTriageQuery.fromLocation(
          '/consultations/triage/specialist?source=report_interpretation'
          '&reportId=report-1'
          '&symptom=pregnancy%20review'
          '&diagnosis=ignored',
        ),
      );

      expect(
        apiClient.lastPath,
        LifeNestApiEndpoints.consultationTriageSpecialist,
      );
      expect(apiClient.lastBody, {'symptom': 'pregnancy review'});
      expect(apiClient.lastQueryParameters, {
        'source': 'report_interpretation',
        'reportId': 'report-1',
      });
      expect(result.symptom, 'pregnancy review');
      expect(result.suggestedSpecialist, 'Gynecologist');
      expect(result.escalation?.mode, 'professional_review');
      expect(result.escalation?.source, 'report_interpretation');
      expect(result.escalation?.reportId, 'report-1');
      expect(result.safetyCopy, 'Route only, not diagnosis.');
    },
  );
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({required this.body})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? body;
  String? lastPath;
  Object? lastBody;
  Map<String, Object?>? lastQueryParameters;

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastPath = path;
    lastBody = body;
    lastQueryParameters = queryParameters;
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const {},
      body: this.body,
      rawBody: '',
    );
  }
}
