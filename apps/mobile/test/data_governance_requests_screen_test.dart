import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/consultations/data/clinical_data_governance_repository.dart';
import 'package:lifenest_mobile/features/consultations/ui/data_governance_requests_screen.dart';

void main() {
  testWidgets('files an export request and shows it in history',
      (WidgetTester tester) async {
    final api = _FakeApiClient(
      getBody: const [],
      postBody: {
        'id': 'gov_1',
        'requestType': 'export',
        'status': 'pending_review',
        'reason': 'testing',
        'createdAt': '2026-01-01T00:00:00Z',
      },
    );
    final repo = ClinicalDataGovernanceRepository(api);

    await tester.pumpWidget(
      MaterialApp(
        home: DataGovernanceRequestsScreen(
          repository: repo,
          patientId: 'patient_1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('No requests filed yet.'), findsOneWidget);

    await tester.tap(find.text('Request a copy of my data'));
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField), 'testing');
    await tester.tap(find.widgetWithText(FilledButton, 'Request export'));
    await tester.pumpAndSettle();

    expect(
      api.lastPostPath,
      contains('/patients/patient_1/export-requests'),
    );
    expect(api.lastPostBody?['reason'], 'testing');
    expect(find.text('Export request'), findsOneWidget);
    expect(find.text('Pending review\ntesting'), findsOneWidget);
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBody, this.postBody})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? getBody;
  Object? postBody;
  String? lastPostPath;
  Map<String, Object?>? lastPostBody;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    return _ok(path, postBody != null && lastPostPath != null ? [postBody] : getBody);
  }

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastPostPath = path;
    lastPostBody = body as Map<String, Object?>?;
    return _ok(path, postBody);
  }

  ApiResponse _ok(String path, Object? body) {
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const {},
      body: body,
      rawBody: '',
    );
  }
}
