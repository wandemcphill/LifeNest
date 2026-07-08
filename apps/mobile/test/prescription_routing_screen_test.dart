import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/consultations/data/prescription_routing_repository.dart';
import 'package:lifenest_mobile/features/consultations/ui/prescription_routing_screen.dart';

void main() {
  testWidgets('lists routable prescriptions and routes one to a pharmacy',
      (WidgetTester tester) async {
    final api = _FakeApiClient(
      getBody: [
        {
          'id': 'rx_1',
          'status': 'issued',
          'patientId': 'patient_12345678',
          'items': [
            {'medicineName': 'Amoxicillin'},
          ],
        },
        {
          'id': 'rx_2',
          'status': 'pending_review',
          'patientId': 'patient_12345678',
          'items': [
            {'medicineName': 'Ibuprofen'},
          ],
        },
      ],
      postBody: {
        'id': 'rx_1',
        'status': 'sent_to_pharmacy',
        'patientId': 'patient_12345678',
        'pharmacyId': 'org_pharmacy_1',
        'items': [
          {'medicineName': 'Amoxicillin'},
        ],
      },
    );
    final repo = PrescriptionRoutingRepository(api);

    await tester.pumpWidget(
      MaterialApp(
        home: PrescriptionRoutingScreen(
          repository: repo,
          consultationId: 'consult_1',
        ),
      ),
    );
    await tester.pumpAndSettle();

    // Routable (issued) prescription is shown with a send action; the
    // in-review one is under "other".
    expect(find.text('Amoxicillin'), findsOneWidget);
    expect(find.text('Send to pharmacy'), findsWidgets);
    expect(find.text('Ibuprofen'), findsOneWidget);
    expect(find.text('In review'), findsOneWidget);

    // Entering a pharmacy id and tapping send posts to the endpoint.
    await tester.enterText(find.byType(TextField).first, 'org_pharmacy_1');
    await tester.tap(find.widgetWithText(FilledButton, 'Send to pharmacy'));
    await tester.pumpAndSettle();

    expect(api.lastPostPath, contains('/prescriptions/rx_1/send-to-pharmacy'));
    expect(api.lastPostBody?['pharmacyId'], 'org_pharmacy_1');
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBody, this.postBody})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? getBody;
  final Object? postBody;
  String? lastPostPath;
  Map<String, Object?>? lastPostBody;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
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
