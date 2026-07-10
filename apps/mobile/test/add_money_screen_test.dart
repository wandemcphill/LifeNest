import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/payments/data/payment_repository.dart';
import 'package:lifenest_mobile/features/payments/ui/add_money_screen.dart';

void main() {
  testWidgets('entering an amount and submitting creates an intent and shows the reference',
      (WidgetTester tester) async {
    final api = _FakeApiClient(
      postBody: {
        'reference': 'pay_ref_1',
        'status': 'pending',
        'provider': 'paystack',
        'amount': 1000,
        'currency': 'NGN',
        'authorizationUrl': 'https://checkout.paystack.com/pay_ref_1',
      },
    );
    final repo = PaymentRepository(api);

    await tester.pumpWidget(
      MaterialApp(
        home: AddMoneyScreen(repository: repo),
      ),
    );

    await tester.enterText(find.byType(TextField), '1000');
    await tester.tap(find.widgetWithText(FilledButton, 'Continue'));
    await tester.pumpAndSettle();

    expect(api.lastPostBody?['amount'], 1000.0);
    expect(api.lastPostBody?['purpose'], 'wallet_topup');
    expect(find.text('Payment started'), findsOneWidget);
    expect(find.text('Reference: pay_ref_1'), findsOneWidget);
    expect(find.textContaining('checkout.paystack.com'), findsOneWidget);
  });

  testWidgets('rejects a submission with no amount', (WidgetTester tester) async {
    final api = _FakeApiClient(postBody: const {});
    final repo = PaymentRepository(api);

    await tester.pumpWidget(
      MaterialApp(
        home: AddMoneyScreen(repository: repo),
      ),
    );

    await tester.tap(find.widgetWithText(FilledButton, 'Continue'));
    await tester.pump();

    expect(find.text('Enter a valid amount.'), findsOneWidget);
    expect(api.lastPostPath, isNull);
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.postBody})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? postBody;
  String? lastPostPath;
  Map<String, Object?>? lastPostBody;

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
    return ApiResponse(
      uri: Uri.parse('https://api.lifenest.test$path'),
      statusCode: 200,
      headers: const {},
      body: postBody,
      rawBody: '',
    );
  }
}
