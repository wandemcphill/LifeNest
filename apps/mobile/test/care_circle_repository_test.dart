import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/care_circle/data/care_circle_repository.dart';

void main() {
  test('loads Care Circle grants and their scoped permissions', () async {
    final client = _FakeApiClient(
      getBodies: {
        LifeNestApiEndpoints.careCircle: [
          _grantJson(),
        ],
      },
    );
    final repository = CareCircleRepository(client);

    final grants = await repository.listGrants();

    expect(client.getPaths, [LifeNestApiEndpoints.careCircle]);
    expect(grants, hasLength(1));
    expect(grants.single.id, 'grant-1');
    expect(grants.single.patientName, 'Ada Patient');
    expect(grants.single.caregiverName, 'Tunde Caregiver');
    expect(grants.single.permissions, ['appointments', 'care_plan']);
    expect(grants.single.hasAppointmentAccess, isTrue);
  });

  test('invites by registered email and sends only selected permissions', () async {
    final client = _FakeApiClient(
      postBodies: {
        LifeNestApiEndpoints.careCircleInvitations: _grantJson(),
      },
    );
    final repository = CareCircleRepository(client);

    final grant = await repository.invite(
      caregiverEmail: '  CAREGIVER@example.com ',
      permissions: ['appointments', 'care_plan'],
    );

    expect(client.postPaths, [LifeNestApiEndpoints.careCircleInvitations]);
    expect(client.lastBody, {
      'caregiverEmail': 'caregiver@example.com',
      'permissions': ['appointments', 'care_plan'],
    });
    expect(grant.id, 'grant-1');
  });

  test('accepts and revokes the selected grant through their canonical routes', () async {
    final client = _FakeApiClient(
      postBodies: {
        LifeNestApiEndpoints.careCircleAccept('grant-1'): _grantJson(status: 'active'),
        LifeNestApiEndpoints.careCircleRevoke('grant-1'): _grantJson(status: 'revoked'),
      },
    );
    final repository = CareCircleRepository(client);

    final accepted = await repository.accept('grant-1');
    final revoked = await repository.revoke('grant-1');

    expect(client.postPaths, [
      LifeNestApiEndpoints.careCircleAccept('grant-1'),
      LifeNestApiEndpoints.careCircleRevoke('grant-1'),
    ]);
    expect(accepted.status, 'active');
    expect(revoked.status, 'revoked');
  });

  test('loads only appointment summaries for an authorized patient id', () async {
    final client = _FakeApiClient(
      getBodies: {
        LifeNestApiEndpoints.consultations: [
          {
            'id': 'appointment-1',
            'professionalId': 'professional-1',
            'scheduledFor': '2026-12-06T10:00:00.000Z',
            'status': 'confirmed',
            'mode': 'in_person',
            'deliveryType': 'home_visit',
          },
        ],
      },
    );
    final repository = CareCircleRepository(client);

    final appointments = await repository.listAppointments('patient-1');

    expect(client.getPaths, [LifeNestApiEndpoints.consultations]);
    expect(client.lastQueryParameters, {'patientId': 'patient-1'});
    expect(appointments.single.id, 'appointment-1');
    expect(appointments.single.status, 'confirmed');
    expect(appointments.single.deliveryType, 'home_visit');
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBodies = const {}, this.postBodies = const {}})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Map<String, Object?> getBodies;
  final Map<String, Object?> postBodies;
  final getPaths = <String>[];
  final postPaths = <String>[];
  Map<String, Object?>? lastQueryParameters;
  Object? lastBody;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    getPaths.add(path);
    lastQueryParameters = queryParameters;
    return _response(path, getBodies[path]);
  }

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    postPaths.add(path);
    lastBody = body;
    return _response(path, postBodies[path]);
  }

  ApiResponse _response(String path, Object? body) => ApiResponse(
    uri: Uri.parse('https://api.lifenest.test$path'),
    statusCode: 200,
    headers: const {},
    body: body,
    rawBody: '',
  );
}

Map<String, Object?> _grantJson({String status = 'pending'}) => {
  'id': 'grant-1',
  'patientId': 'patient-1',
  'caregiverId': 'caregiver-1',
  'invitedById': 'patient-1',
  'status': status,
  'permissions': ['appointments', 'care_plan'],
  'acceptedAt': status == 'active' ? '2026-12-05T11:00:00.000Z' : null,
  'patient': {
    'id': 'patient-1',
    'fullName': 'Ada Patient',
    'displayName': 'Ada Patient',
  },
  'caregiver': {
    'id': 'caregiver-1',
    'fullName': 'Tunde Caregiver',
    'displayName': 'Tunde Caregiver',
  },
};
