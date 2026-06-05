import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/tipping/screens/tip_sheet.dart';

const _naira = '\u20A6';

void main() {
  test('appreciation idempotency key is UUID v4 for durable backend', () {
    final key = AppreciationIdempotency.createKey(source: 'nestreel');

    expect(
      RegExp(
        r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
      ).hasMatch(key),
      isTrue,
    );
  });

  test(
    'durable adapter posts appreciation to wallet-backed endpoint',
    () async {
      final apiClient = _FakeApiClient(
        body: const <String, Object?>{
          'accepted': true,
          'reference': 'appreciation-ref-1',
        },
      );
      final adapter = AppreciationContentRef(
        contentType: 'nestreel',
        contentId: 'reel-1',
        safety: const AppreciationContentSafetySnapshot(
          moderationState: 'approved',
          misinformationRisk: 0.1,
        ),
      ).adapter(apiClient: apiClient);

      final result = await adapter.send(
        const AppreciationSubmissionRequest(
          amount: 500,
          currency: 'NGN',
          idempotencyKey: '00000000-0000-4000-8000-000000000001',
          recipientId: 'creator-1',
          source: 'nestreel',
        ),
      );

      expect(result.status, AppreciationSubmissionStatus.sent);
      expect(result.receiptId, 'appreciation-ref-1');
      expect(apiClient.lastPostPath, LifeNestApiEndpoints.tippingAppreciations);
      expect(
        apiClient.lastPostHeaders,
        containsPair('Idempotency-Key', '00000000-0000-4000-8000-000000000001'),
      );
      expect(apiClient.lastPostBody, containsPair('recipientId', 'creator-1'));
      expect(apiClient.lastPostBody, containsPair('recipientType', 'creator'));
      expect(apiClient.lastPostBody, containsPair('amount', 500));
      expect(apiClient.lastPostBody, containsPair('currency', 'NGN'));
      expect(apiClient.lastPostBody, containsPair('contextType', 'nestreel'));
      expect(apiClient.lastPostBody, containsPair('contentType', 'nestreel'));
      expect(apiClient.lastPostBody, containsPair('contentId', 'reel-1'));
      expect(
        apiClient.lastPostBody,
        containsPair(
          'contentSafety',
          containsPair('moderationState', 'approved'),
        ),
      );
    },
  );

  test('durable adapter maps insufficient wallet response calmly', () async {
    final apiClient = _FakeApiClient(
      errorStatusCode: 422,
      errorBody: const <String, Object?>{
        'message': 'Insufficient wallet balance.',
      },
    );
    final adapter = DurableAppreciationAdapter(apiClient: apiClient);

    final result = await adapter.send(
      const AppreciationSubmissionRequest(
        amount: 500,
        currency: 'NGN',
        idempotencyKey: '00000000-0000-4000-8000-000000000001',
        recipientId: 'creator-1',
        source: 'nestreel',
      ),
    );

    expect(result.status, AppreciationSubmissionStatus.insufficientFunds);
  });

  testWidgets('amount sheet starts with no default amount selected', (
    tester,
  ) async {
    await _pumpSheet(tester, adapter: _RecordingAppreciationAdapter());

    final chips = tester.widgetList<ChoiceChip>(find.byType(ChoiceChip));
    expect(chips, isNotEmpty);
    expect(chips.every((chip) => !chip.selected), isTrue);
    expect(find.text('Select an amount to continue.'), findsOneWidget);

    final confirm = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Send appreciation'),
    );
    expect(confirm.onPressed, isNull);
  });

  testWidgets('confirm stays disabled until an amount is selected', (
    tester,
  ) async {
    await _pumpSheet(tester, adapter: _RecordingAppreciationAdapter());

    var confirm = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Send appreciation'),
    );
    expect(confirm.onPressed, isNull);

    await tester.tap(find.text('${_naira}500'));
    await tester.pump();

    confirm = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Send ${_naira}500 appreciation'),
    );
    expect(confirm.onPressed, isNotNull);
  });

  testWidgets('custom amount drives the calm confirmation label', (
    tester,
  ) async {
    await _pumpSheet(tester, adapter: _RecordingAppreciationAdapter());

    await tester.enterText(find.byType(TextField), '3250');
    await tester.pump();

    final confirm = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Send ${_naira}3,250 appreciation'),
    );
    expect(confirm.onPressed, isNotNull);
  });

  testWidgets('insufficient balance state disables submission', (tester) async {
    await _pumpSheet(
      tester,
      adapter: _RecordingAppreciationAdapter(),
      availableBalanceNgn: 100,
    );

    expect(find.text('Wallet balance is low'), findsOneWidget);

    await tester.tap(find.text('${_naira}500'));
    await tester.pump();

    expect(
      find.text(
        'Choose a smaller amount or add funds before sending appreciation.',
      ),
      findsOneWidget,
    );
    final confirm = tester.widget<FilledButton>(
      find.widgetWithText(FilledButton, 'Send ${_naira}500 appreciation'),
    );
    expect(confirm.onPressed, isNull);
  });

  testWidgets('retry preserves the original idempotency key', (tester) async {
    final adapter = _RecordingAppreciationAdapter(
      outcomes: <Object>[
        StateError('offline'),
        const AppreciationSubmissionResult.sent(receiptId: 'receipt-1'),
      ],
    );

    await _pumpSheet(
      tester,
      adapter: adapter,
      idempotencyKeyGenerator: () => 'attempt-1-appreciation',
    );

    await tester.tap(find.text('${_naira}500'));
    await tester.pump();
    await tester.tap(
      find.widgetWithText(FilledButton, 'Send ${_naira}500 appreciation'),
    );
    await tester.pump();
    await tester.pump();

    expect(
      find.text(
        "We couldn't send this appreciation because the connection dropped. Your wallet has not been charged.",
      ),
      findsOneWidget,
    );

    await tester.tap(find.widgetWithText(OutlinedButton, 'Retry appreciation'));
    await tester.pump();
    expect(
      find.text('Checking the previous attempt before retrying.'),
      findsOneWidget,
    );
    await tester.pump(const Duration(milliseconds: 1));
    await tester.pump();

    expect(adapter.requests, hasLength(2));
    expect(adapter.requests[0].idempotencyKey, 'attempt-1-appreciation');
    expect(adapter.requests[1].idempotencyKey, 'attempt-1-appreciation');
    expect(
      find.text('Appreciation sent. Receipt reference receipt-1.'),
      findsOneWidget,
    );
  });

  testWidgets('safety blocked copy hides backend reason code', (tester) async {
    final adapter = _RecordingAppreciationAdapter(
      outcomes: const <Object>[
        AppreciationSubmissionResult.safetyBlocked(
          reasonCode: 'MEDICAL_SAFETY_REVIEW_REQUIRED',
        ),
      ],
    );

    await _pumpSheet(tester, adapter: adapter);

    await tester.tap(find.text('${_naira}500'));
    await tester.pump();
    await tester.tap(
      find.widgetWithText(FilledButton, 'Send ${_naira}500 appreciation'),
    );
    await tester.pump();
    await tester.pump();

    expect(
      find.text("Appreciation isn't available right now."),
      findsOneWidget,
    );
    expect(find.textContaining('MEDICAL_SAFETY_REVIEW_REQUIRED'), findsNothing);
    expect(find.textContaining('reason'), findsNothing);
  });
}

Future<void> _pumpSheet(
  WidgetTester tester, {
  required AppreciationSubmissionAdapter adapter,
  int availableBalanceNgn = 10000,
  AppreciationIdempotencyKeyGenerator? idempotencyKeyGenerator,
}) async {
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: TipSheet(
          adapter: adapter,
          availableBalanceNgn: availableBalanceNgn,
          recipientId: 'creator-1',
          recipientLabel: 'Adaeze Wellness',
          idempotencyKeyGenerator: idempotencyKeyGenerator,
        ),
      ),
    ),
  );
}

class _RecordingAppreciationAdapter implements AppreciationSubmissionAdapter {
  _RecordingAppreciationAdapter({List<Object>? outcomes})
    : _outcomes = outcomes ?? const <Object>[];

  final List<Object> _outcomes;
  final List<AppreciationSubmissionRequest> requests =
      <AppreciationSubmissionRequest>[];
  int _attempt = 0;

  @override
  Future<AppreciationSubmissionResult> send(
    AppreciationSubmissionRequest request,
  ) async {
    requests.add(request);
    final outcome = _attempt < _outcomes.length
        ? _outcomes[_attempt]
        : const AppreciationSubmissionResult.sent(receiptId: 'receipt-ok');
    _attempt += 1;

    if (outcome is AppreciationSubmissionResult) {
      return outcome;
    }

    throw outcome;
  }
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.body, this.errorStatusCode, this.errorBody})
    : super(baseUri: Uri.parse('http://localhost/api'));

  final Object? body;
  final int? errorStatusCode;
  final Object? errorBody;
  String? lastPostPath;
  Object? lastPostBody;
  Map<String, String>? lastPostHeaders;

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
    lastPostHeaders = headers;

    final statusCode = errorStatusCode;
    if (statusCode != null) {
      throw ApiRequestException(
        ApiResponse(
          uri: Uri.parse('http://localhost/api$path'),
          statusCode: statusCode,
          headers: const <String, List<String>>{},
          body: errorBody,
          rawBody: '$errorBody',
        ),
      );
    }

    return ApiResponse(
      uri: Uri.parse('http://localhost/api$path'),
      statusCode: 200,
      headers: const <String, List<String>>{},
      body: this.body,
      rawBody: '',
    );
  }
}
