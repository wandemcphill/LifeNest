import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/coins/data/coin_repository.dart';

void main() {
  test('listPackages parses the coin catalogue', () async {
    final api = _FakeApiClient(
      getBody: [
        {'id': 'coins_100', 'coins': 100, 'priceNgn': 100.0},
        {'id': 'coins_500', 'coins': 500, 'priceNgn': 500.0},
      ],
    );
    final repo = CoinRepository(api);

    final packages = await repo.listPackages();

    expect(api.lastGetPath, LifeNestApiEndpoints.coinPackages);
    expect(packages.length, 2);
    expect(packages.first.coins, 100);
    expect(packages.first.priceNgn, 100.0);
  });

  test('purchaseCoins posts coins + provider and exposes the checkout URL', () async {
    final api = _FakeApiClient(
      postBody: {
        'coinPurchase': {
          'reference': 'coinpay:abc',
          'status': 'pending',
          'coins': 500,
          'amount': 500.0,
          'provider': 'korapay',
        },
        'payment': {'authorizationUrl': 'https://checkout.korapay.com/pay/abc'},
        'package': {'id': 'coins_500', 'coins': 500, 'priceNgn': 500.0},
      },
    );
    final repo = CoinRepository(api);

    final result = await repo.purchaseCoins(coins: 500, provider: 'korapay');

    expect(api.lastPostPath, LifeNestApiEndpoints.coinPurchases);
    expect(api.lastPostBody?['coins'], 500);
    expect(api.lastPostBody?['provider'], 'korapay');
    expect(result.requiresCheckout, isTrue);
    expect(result.checkoutUrl, 'https://checkout.korapay.com/pay/abc');
    expect(result.coins, 500);
  });

  test('quoteConversion sends coins as a query parameter', () async {
    final api = _FakeApiClient(
      getBody: {
        'coins': 1000,
        'rate': 0.8,
        'feePercent': 10,
        'grossAmount': 800,
        'feeAmount': 80,
        'netAmount': 720,
        'currency': 'NGN',
      },
    );
    final repo = CoinRepository(api);

    final quote = await repo.quoteConversion(1000);

    expect(api.lastGetPath, LifeNestApiEndpoints.coinConversionQuote);
    expect(api.lastGetQuery?['coins'], 1000);
    expect(quote.netAmount, 720);
    expect(quote.feeAmount, 80);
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
