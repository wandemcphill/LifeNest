import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/core/network/security_pin_header.dart';
import 'package:lifenest_mobile/features/account/ui/account_route_screens.dart';
import 'package:lifenest_mobile/features/auth/data/auth_repository.dart';

void main() {
  test('recovery credential update sends the PIN header and not a body PIN', () async {
    final client = _RecordingClient();
    final repository = LifeNestAuthRepository(client);

    final count = await repository.updateRecoveryCredentials(
      pin: '2468',
      recoveryQuestions: const [
        LifeNestRecoveryQuestionSetup(
          question: 'First school name',
          answer: 'harbor',
        ),
        LifeNestRecoveryQuestionSetup(
          question: 'Childhood street',
          answer: 'maple',
        ),
      ],
    );

    expect(count, 2);
    expect(client.path, LifeNestApiEndpoints.authRecoveryCredentials);
    expect(client.headers, {securityPinHeaderName: '2468'});
    final body = client.body as Map<String, Object?>;
    expect(body.containsKey('securityPin'), isFalse);
    expect(body['recoveryQuestions'], [
      {'question': 'First school name', 'answer': 'harbor'},
      {'question': 'Childhood street', 'answer': 'maple'},
    ]);
  });

  testWidgets('account security replaces two recovery questions after a PIN', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final auth = _RecoveryAuth();
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: AccountSettingsScreen(
            accountId: 'user-1',
            authRepository: auth,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final save = find.byKey(const ValueKey('recovery-save'));
    await tester.ensureVisible(save);
    await tester.pumpAndSettle();
    await tester.tap(save);
    await tester.pumpAndSettle();
    expect(find.text('Enter both recovery questions and answers.'), findsOneWidget);
    expect(auth.calls, 0);

    await tester.enterText(
      find.byKey(const ValueKey('recovery-question-1')),
      'First school name',
    );
    await tester.enterText(
      find.byKey(const ValueKey('recovery-answer-1')),
      'harbor',
    );
    await tester.enterText(
      find.byKey(const ValueKey('recovery-question-2')),
      'Childhood street',
    );
    await tester.enterText(
      find.byKey(const ValueKey('recovery-answer-2')),
      'maple',
    );
    await tester.ensureVisible(save);
    await tester.pumpAndSettle();
    await tester.tap(save);
    await tester.pumpAndSettle();

    await tester.enterText(find.byKey(const ValueKey('security-pin-field')), '2468');
    await tester.tap(find.byKey(const ValueKey('security-pin-confirm')));
    await tester.pumpAndSettle();

    expect(auth.calls, 1);
    expect(auth.pin, '2468');
    expect(auth.questions, hasLength(2));
    expect(find.text('Saved 2 recovery questions. Answers are not shown.'), findsOneWidget);
    expect(find.text('harbor'), findsNothing);
    expect(find.text('maple'), findsNothing);
  });
}

class _RecordingClient extends ApiClient {
  _RecordingClient() : super(baseUri: Uri.parse('https://api.lifenest.test'));

  String? path;
  Object? body;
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
    this.body = body;
    this.headers = headers;
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const {},
      body: const {'updated': true, 'questionCount': 2},
      rawBody: '',
    );
  }
}

class _RecoveryAuth extends LifeNestAuthRepository {
  _RecoveryAuth() : super(ApiClient(baseUri: Uri.parse('https://api.lifenest.test')));

  int calls = 0;
  String? pin;
  List<LifeNestRecoveryQuestionSetup>? questions;

  @override
  Future<List<LifeNestTrustedDevice>> listTrustedDevices() async => const [];

  @override
  Future<List<LifeNestDeviceSession>> listDeviceSessions(String userId) async =>
      const [];

  @override
  Future<int> updateRecoveryCredentials({
    required List<LifeNestRecoveryQuestionSetup> recoveryQuestions,
    required String pin,
  }) async {
    calls += 1;
    this.pin = pin;
    questions = recoveryQuestions;
    return recoveryQuestions.length;
  }
}
