import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/core/network/security_pin_header.dart';
import 'package:lifenest_mobile/features/auth/ui/security_pin_prompt.dart';
import 'package:lifenest_mobile/features/consultations/data/consultation_repository.dart';

void main() {
  test('security pin header accepts only four digits', () {
    expect(securityPinHeaders(null), isNull);
    expect(securityPinHeaders(''), isNull);
    expect(securityPinHeaders(' 1234 '), {securityPinHeaderName: '1234'});
    expect(() => securityPinHeaders('12345'), throwsFormatException);
    expect(() => securityPinHeaders('12ab'), throwsFormatException);
  });

  test('starting a visit sends the account PIN header', () async {
    final client = _RecordingClient();
    final repository = ConsultationRepository(client);

    final visit = await repository.start('visit-1', pin: '2468');

    expect(visit.id, 'visit-1');
    expect(client.path, LifeNestApiEndpoints.consultationAction('visit-1', 'start'));
    expect(client.headers, {securityPinHeaderName: '2468'});
  });

  testWidgets('security PIN prompt returns four digits or nothing', (tester) async {
    String? result;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) {
            return FilledButton(
              onPressed: () async {
                result = await askSecurityPin(
                  context,
                  purpose: 'Enter your security PIN to start this visit.',
                );
              },
              child: const Text('Ask'),
            );
          },
        ),
      ),
    );

    await tester.tap(find.text('Ask'));
    await tester.pumpAndSettle();
    expect(
      find.text('Enter your security PIN to start this visit.'),
      findsOneWidget,
    );

    await tester.enterText(find.byKey(const ValueKey('security-pin-field')), '12');
    await tester.tap(find.byKey(const ValueKey('security-pin-confirm')));
    await tester.pumpAndSettle();
    expect(find.text('Enter the 4-digit security PIN.'), findsOneWidget);
    expect(result, isNull);

    await tester.enterText(find.byKey(const ValueKey('security-pin-field')), '1357');
    await tester.tap(find.byKey(const ValueKey('security-pin-confirm')));
    await tester.pumpAndSettle();
    expect(result, '1357');
  });
}

class _RecordingClient extends ApiClient {
  _RecordingClient() : super(baseUri: Uri.parse('https://api.lifenest.test'));

  String? path;
  Map<String, String>? headers;

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    this.path = path;
    this.headers = headers;
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const {},
      body: const {
        'id': 'visit-1',
        'professionalId': 'professional-1',
        'status': 'live',
      },
      rawBody: '',
    );
  }
}
