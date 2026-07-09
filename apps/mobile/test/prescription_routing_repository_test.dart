import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/consultations/data/prescription_routing_repository.dart';

void main() {
  test('listForConsultation parses prescriptions and flags routable ones', () async {
    final api = _FakeApiClient(
      getBody: [
        {
          'id': 'rx_1',
          'status': 'issued',
          'patientId': 'patient_1',
          'items': [
            {'medicineName': 'Amoxicillin', 'dosage': '500mg'},
          ],
        },
        {
          'id': 'rx_2',
          'status': 'pending_review',
          'patientId': 'patient_1',
          'items': [
            {'medicineName': 'Ibuprofen'},
          ],
        },
        {
          'id': 'rx_3',
          'status': 'issued',
          'patientId': 'patient_1',
          'pharmacyId': 'org_pharmacy_1',
          'items': [
            {'medicineName': 'Metformin'},
          ],
        },
      ],
    );
    final repo = PrescriptionRoutingRepository(api);

    final prescriptions = await repo.listForConsultation('consult_1');

    expect(api.lastGetPath, LifeNestApiEndpoints.consultationPrescriptions('consult_1'));
    expect(prescriptions.length, 3);
    // issued + no pharmacy → routable.
    expect(prescriptions[0].isRoutable, isTrue);
    expect(prescriptions[0].medicines, ['Amoxicillin']);
    // still in review → not routable yet.
    expect(prescriptions[1].isRoutable, isFalse);
    // already routed to a pharmacy → not routable again.
    expect(prescriptions[2].isRoutable, isFalse);
  });

  test('sendToPharmacy posts the pharmacy id to the send-to-pharmacy endpoint', () async {
    final api = _FakeApiClient(
      postBody: {
        'id': 'rx_1',
        'status': 'sent_to_pharmacy',
        'patientId': 'patient_1',
        'pharmacyId': 'org_pharmacy_1',
        'items': [
          {'medicineName': 'Amoxicillin'},
        ],
      },
    );
    final repo = PrescriptionRoutingRepository(api);

    final routed = await repo.sendToPharmacy(
      'rx_1',
      pharmacyId: 'org_pharmacy_1',
      reason: 'patient preferred pharmacy',
    );

    expect(
      api.lastPostPath,
      LifeNestApiEndpoints.consultationPrescriptionSendToPharmacy('rx_1'),
    );
    expect(api.lastPostBody?['pharmacyId'], 'org_pharmacy_1');
    expect(api.lastPostBody?['reason'], 'patient preferred pharmacy');
    expect(routed.status, 'sent_to_pharmacy');
    expect(routed.pharmacyId, 'org_pharmacy_1');
    expect(routed.isRoutable, isFalse);
  });

  test('canRequestRevision is true only while under review', () {
    final routable = RoutablePrescription.fromJson({
      'id': 'rx_1',
      'status': 'issued',
      'patientId': 'patient_1',
    });
    final inReview = RoutablePrescription.fromJson({
      'id': 'rx_2',
      'status': 'review_requested',
      'patientId': 'patient_1',
    });
    final clinicianReview = RoutablePrescription.fromJson({
      'id': 'rx_3',
      'status': 'clinician_review',
      'patientId': 'patient_1',
    });

    expect(routable.canRequestRevision, isFalse);
    expect(inReview.canRequestRevision, isTrue);
    expect(clinicianReview.canRequestRevision, isTrue);
  });

  test('requestRevision posts to the request-revision endpoint', () async {
    final api = _FakeApiClient(
      postBody: {
        'id': 'rx_2',
        'status': 'revision_requested',
        'patientId': 'patient_1',
        'items': [
          {'medicineName': 'Amoxicillin'},
        ],
      },
    );
    final repo = PrescriptionRoutingRepository(api);

    final updated = await repo.requestRevision('rx_2', reason: 'wrong dosage');

    expect(
      api.lastPostPath,
      LifeNestApiEndpoints.consultationPrescriptionRequestRevision('rx_2'),
    );
    expect(api.lastPostBody?['reason'], 'wrong dosage');
    expect(updated.status, 'revision_requested');
    expect(updated.canRequestRevision, isFalse);
  });

  test('listForConsultation accepts an enveloped { data: [...] } response', () async {
    final api = _FakeApiClient(
      getBody: {
        'data': [
          {
            'id': 'rx_9',
            'status': 'approved',
            'patientId': 'patient_2',
            'items': [
              {'medicineName': 'Lisinopril'},
            ],
          },
        ],
      },
    );
    final repo = PrescriptionRoutingRepository(api);

    final prescriptions = await repo.listForConsultation('consult_2');

    expect(prescriptions.length, 1);
    expect(prescriptions.first.id, 'rx_9');
    expect(prescriptions.first.isRoutable, isTrue);
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBody, this.postBody})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? getBody;
  final Object? postBody;
  String? lastGetPath;
  Map<String, Object?>? lastGetQuery;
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
    lastGetQuery = queryParameters;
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
