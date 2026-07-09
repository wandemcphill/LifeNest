import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/consultations/data/clinical_data_governance_repository.dart';

void main() {
  test('requestExport posts to the export-requests endpoint', () async {
    final api = _FakeApiClient(
      postBody: {
        'id': 'gov_1',
        'requestType': 'export',
        'status': 'pending_review',
        'reason': 'personal records',
        'createdAt': '2026-01-01T00:00:00Z',
      },
    );
    final repo = ClinicalDataGovernanceRepository(api);

    final request = await repo.requestExport('patient_1', reason: 'personal records');

    expect(
      api.lastPostPath,
      LifeNestApiEndpoints.consultationPatientExportRequests('patient_1'),
    );
    expect(api.lastPostBody?['reason'], 'personal records');
    expect(request.requestType, 'export');
    expect(request.status, 'pending_review');
  });

  test('requestDeletion posts to the deletion-requests endpoint', () async {
    final api = _FakeApiClient(
      postBody: {
        'id': 'gov_2',
        'requestType': 'delete',
        'status': 'pending_review',
        'reason': '',
        'createdAt': '2026-01-01T00:00:00Z',
      },
    );
    final repo = ClinicalDataGovernanceRepository(api);

    final request = await repo.requestDeletion('patient_1');

    expect(
      api.lastPostPath,
      LifeNestApiEndpoints.consultationPatientDeletionRequests('patient_1'),
    );
    expect(api.lastPostBody?.containsKey('reason'), isFalse);
    expect(request.requestType, 'delete');
  });

  test('listRequests parses a bare array response', () async {
    final api = _FakeApiClient(
      getBody: [
        {
          'id': 'gov_1',
          'requestType': 'export',
          'status': 'pending_review',
          'reason': '',
          'createdAt': '2026-01-01T00:00:00Z',
        },
        {
          'id': 'gov_2',
          'requestType': 'delete',
          'status': 'completed',
          'reason': '',
          'createdAt': '2026-01-02T00:00:00Z',
        },
      ],
    );
    final repo = ClinicalDataGovernanceRepository(api);

    final requests = await repo.listRequests('patient_1');

    expect(
      api.lastGetPath,
      LifeNestApiEndpoints.consultationPatientGovernanceRequests('patient_1'),
    );
    expect(requests.length, 2);
    expect(requests[1].status, 'completed');
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBody, this.postBody})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? getBody;
  final Object? postBody;
  String? lastGetPath;
  String? lastPostPath;
  Map<String, Object?>? lastPostBody;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    lastGetPath = path;
    return _ok(path, getBody);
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
