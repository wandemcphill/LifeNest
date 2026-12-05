import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/auth/data/auth_repository.dart';
import 'package:lifenest_mobile/features/auth/data/auth_session_controller.dart';
import 'package:lifenest_mobile/features/care_circle/data/care_circle_repository.dart';
import 'package:lifenest_mobile/features/care_circle/ui/care_circle_screen.dart';

void main() {
  Future<void> _setLargeSurface(WidgetTester tester) async {
    tester.view.physicalSize = const Size(1200, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
  }

  testWidgets('care coordination permission exposes practical tasks and status updates', (tester) async {
    await _setLargeSurface(tester);
    final client = _CareCircleApiClient(includeCoordination: true, status: 'active');
    final repository = CareCircleRepository(client);

    await tester.pumpWidget(
      MaterialApp(
        home: CareCircleScreen(
          apiClient: ApiClient(baseUri: Uri.parse('https://api.lifenest.test')),
          sessionStore: _EmptySessionStore(),
          repository: repository,
          currentUserId: 'caregiver-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Care coordination'), findsAtLeastNWidgets(1));
    expect(find.text('Arrange transport'), findsOneWidget);
    expect(find.text('Confirm pickup time'), findsOneWidget);

    final openStatus = find.text('Open').last;
    await tester.ensureVisible(openStatus);
    await tester.tap(openStatus);
    await tester.pumpAndSettle();
    final completedStatus = find.text('Completed').last;
    await tester.ensureVisible(completedStatus);
    await tester.tap(completedStatus);
    await tester.pumpAndSettle();

    expect(client.patchPaths, contains('/care-circle/tasks/task-1/status'));
    expect(client.taskStatus, 'completed');
    expect(find.text('Completed'), findsOneWidget);
    expect(
      find.textContaining('do not add medical records or clinical details.'),
      findsAtLeastNWidgets(1),
    );
  });

  testWidgets('guardian selects a server-authorized dependent when inviting a caregiver', (tester) async {
    await _setLargeSurface(tester);
    final client = _CareCircleApiClient(
      dependentChoices: [
        {
          'id': 'minor-1',
          'displayName': 'Maya Dependent',
          'relationship': 'dependent',
        },
      ],
    );
    final repository = CareCircleRepository(client);

    await tester.pumpWidget(
      MaterialApp(
        home: CareCircleScreen(
          apiClient: ApiClient(baseUri: Uri.parse('https://api.lifenest.test')),
          sessionStore: _EmptySessionStore(),
          repository: repository,
          currentUserId: 'guardian-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Invite on behalf of a dependent'), findsOneWidget);
    final dependentField = find.byType(DropdownButtonFormField<String>);
    await tester.ensureVisible(dependentField);
    await tester.tap(dependentField);
    await tester.pumpAndSettle();
    final dependentOption = find.text('Maya Dependent').last;
    await tester.ensureVisible(dependentOption);
    await tester.tap(dependentOption);
    await tester.pumpAndSettle();

    await tester.enterText(find.byType(TextField).first, 'helper@example.com');
    await tester.tap(find.text('Create invitation'));
    await tester.pumpAndSettle();

    expect(client.postPaths, contains('/care-circle/invitations'));
    final inviteBody = Map<String, Object?>.from(
      client.lastPostBody as Map,
    );
    expect(inviteBody['caregiverEmail'], 'helper@example.com');
    expect(inviteBody['permissions'], ['appointments']);
    expect(inviteBody['patientId'], 'minor-1');
    expect(inviteBody['expiresAt'], isA<String>());
    expect(DateTime.tryParse('${inviteBody['expiresAt']}'), isNotNull);
  });

  testWidgets('caregiver accepts an invitation and views schedule-only details', (tester) async {
    await _setLargeSurface(tester);
    final client = _CareCircleApiClient();
    final repository = CareCircleRepository(client);

    await tester.pumpWidget(
      MaterialApp(
        home: CareCircleScreen(
          apiClient: ApiClient(baseUri: Uri.parse('https://api.lifenest.test')),
          sessionStore: _EmptySessionStore(),
          repository: repository,
          currentUserId: 'caregiver-1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Pending'), findsOneWidget);
    expect(find.text('Accept'), findsOneWidget);
    expect(find.textContaining('Clinical records and Health Vault'), findsOneWidget);

    await tester.tap(find.text('Accept'));
    await tester.pumpAndSettle();

    expect(client.postPaths, contains('/care-circle/invitations/grant-1/accept'));
    expect(find.text('Active'), findsOneWidget);
    expect(find.text('View appointments'), findsOneWidget);

    await tester.tap(find.text('View appointments'));
    await tester.pumpAndSettle();

    expect(find.text('Appointment schedule'), findsOneWidget);
    expect(find.textContaining('home visit'), findsOneWidget);
    expect(find.textContaining('Clinical notes and records remain private.'), findsOneWidget);
  });
}

class _EmptySessionStore implements LifeNestAuthSessionStore {
  @override
  Future<LifeNestAuthSession?> read() async => null;

  @override
  Future<void> write(LifeNestAuthSession session) async {}

  @override
  Future<void> clear() async {}
}

class _CareCircleApiClient extends ApiClient {
  _CareCircleApiClient({this.includeCoordination = false, this.status = 'pending', this.dependentChoices = const []})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final bool includeCoordination;
  final List<Map<String, Object?>> dependentChoices;
  String status;
  String taskStatus = 'open';
  final postPaths = <String>[];
  final patchPaths = <String>[];
  Object? lastPostBody;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    if (path == '/care-circle/appointment-patients') return _response(path, dependentChoices);
    if (path == '/care-circle') {
      return _response(path, [_grant(status, includeCoordination: includeCoordination)]);
    }
    if (path == '/care-circle/tasks') {
      if (queryParameters?['patientId'] == 'patient-1') {
        return _response(path, [_task(taskStatus)]);
      }
      return _response(path, []);
    }
    if (path == '/consultations') {
      return _response(path, [
        {
          'id': 'appointment-1',
          'professionalId': 'professional-1',
          'scheduledFor': '2026-12-06T10:00:00.000Z',
          'status': 'confirmed',
          'mode': 'in_person',
          'deliveryType': 'home_visit',
        },
      ]);
    }
    return _response(path, []);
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
    lastPostBody = body;
    if (path.endsWith('/accept')) status = 'active';
    if (path.endsWith('/revoke')) status = 'revoked';
    return _response(path, _grant(status, includeCoordination: includeCoordination));
  }

  @override
  Future<ApiResponse> patch(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    patchPaths.add(path);
    taskStatus = (body as Map)['status'].toString();
    return _response(path, _task(taskStatus));
  }

  ApiResponse _response(String path, Object? body) => ApiResponse(
    uri: Uri.parse('https://api.lifenest.test$path'),
    statusCode: 200,
    headers: const {},
    body: body,
    rawBody: '',
  );
}

Map<String, Object?> _grant(String status, {bool includeCoordination = false}) => {
  'id': 'grant-1',
  'patientId': 'patient-1',
  'caregiverId': 'caregiver-1',
  'invitedById': 'patient-1',
  'status': status,
  'permissions': ['appointments', if (includeCoordination) 'care_coordination'],
  'patient': {'id': 'patient-1', 'fullName': 'Ada Patient', 'displayName': 'Ada Patient'},
  'caregiver': {'id': 'caregiver-1', 'fullName': 'Caregiver Member', 'displayName': 'Caregiver Member'},
};

Map<String, Object?> _task(String status) => {
  'id': 'task-1',
  'patientId': 'patient-1',
  'createdById': 'patient-1',
  'title': 'Arrange transport',
  'description': 'Confirm pickup time',
  'status': status,
  'dueAt': '2026-12-10T09:00:00.000Z',
};
