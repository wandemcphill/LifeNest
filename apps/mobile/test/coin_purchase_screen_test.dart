import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/features/coins/data/coin_repository.dart';
import 'package:lifenest_mobile/features/coins/screens/coin_purchase_screen.dart';

void main() {
  testWidgets('renders packages and launches checkout on purchase', (tester) async {
    final api = _ScriptedApiClient(
      packages: [
        {'id': 'coins_100', 'coins': 100, 'priceNgn': 100.0},
        {'id': 'coins_500', 'coins': 500, 'priceNgn': 500.0},
      ],
      purchase: {
        'coinPurchase': {
          'reference': 'coinpay:abc',
          'status': 'pending',
          'coins': 100,
          'amount': 100.0,
          'provider': 'paystack',
        },
        'payment': {'authorizationUrl': 'https://checkout.paystack.com/abc'},
      },
    );
    final launched = <String>[];

    await tester.pumpWidget(
      MaterialApp(
        home: CoinPurchaseScreen(
          repository: CoinRepository(api),
          checkoutLauncher: (url) async {
            launched.add(url);
            return true;
          },
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('100 coins'), findsOneWidget);
    expect(find.text('500 coins'), findsOneWidget);

    await tester.tap(find.widgetWithText(FilledButton, 'Buy coins'));
    await tester.pumpAndSettle();

    expect(launched, ['https://checkout.paystack.com/abc']);
    expect(
      find.textContaining('Complete your payment'),
      findsOneWidget,
    );
  });

  testWidgets('shows a retry panel when packages fail to load', (tester) async {
    final api = _ScriptedApiClient(packages: null, purchase: null, failGet: true);

    await tester.pumpWidget(
      MaterialApp(home: CoinPurchaseScreen(repository: CoinRepository(api))),
    );
    await tester.pumpAndSettle();

    expect(find.text('Retry'), findsOneWidget);
  });
}

class _ScriptedApiClient extends ApiClient {
  _ScriptedApiClient({
    required this.packages,
    required this.purchase,
    this.failGet = false,
  }) : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? packages;
  final Object? purchase;
  final bool failGet;

  @override
  Future<ApiResponse> get(
    String path, {
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    if (failGet) {
      throw ApiRequestException(
        ApiResponse(
          uri: Uri.parse('https://api.lifenest.test$path'),
          statusCode: 500,
          headers: const {},
          body: null,
          rawBody: '',
        ),
      );
    }
    return _ok(path, packages);
  }

  @override
  Future<ApiResponse> post(
    String path, {
    Object? body,
    Map<String, Object?>? queryParameters,
    Map<String, String>? headers,
    Duration? timeout,
  }) async {
    return _ok(path, purchase);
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
