import 'package:flutter_test/flutter_test.dart';
import 'package:lifenest_mobile/core/network/api_client.dart';
import 'package:lifenest_mobile/core/network/lifenest_api_contracts.dart';
import 'package:lifenest_mobile/features/payments/data/payment_repository.dart';

void main() {
  test('createIntent posts to the intents endpoint and parses the checkout URL', () async {
    final api = _FakeApiClient(
      postBody: {
        'reference': 'pay_ref_1',
        'status': 'pending',
        'provider': 'paystack',
        'amount': 5000,
        'currency': 'NGN',
        'authorizationUrl': 'https://checkout.paystack.com/pay_ref_1',
      },
    );
    final repo = PaymentRepository(api);

    final result = await repo.createIntent({
      'amount': 5000,
      'currency': 'NGN',
      'purpose': 'wallet_topup',
    });

    expect(api.lastPostPath, LifeNestApiEndpoints.paymentIntents);
    expect(result.reference, 'pay_ref_1');
    expect(result.provider, PaymentProviderChoice.paystack);
    expect(result.checkoutUrl, 'https://checkout.paystack.com/pay_ref_1');
  });

  test('getTransaction fetches by reference and parses the transaction detail', () async {
    final api = _FakeApiClient(
      getBody: {
        'id': 'txn_1',
        'reference': 'pay_ref_1',
        'provider': 'korapay',
        'amount': 2500,
        'currency': 'NGN',
        'status': 'success',
        'purpose': 'wallet_topup',
        'createdAt': '2026-01-01T00:00:00Z',
        'updatedAt': '2026-01-01T00:05:00Z',
      },
    );
    final repo = PaymentRepository(api);

    final transaction = await repo.getTransaction('pay_ref_1');

    expect(api.lastGetPath, LifeNestApiEndpoints.paymentTransaction('pay_ref_1'));
    expect(transaction.status, 'success');
    expect(transaction.provider, PaymentProviderChoice.korapay);
    expect(transaction.amount, 2500);
  });

  test('getProviderStatus parses the provider health snapshot', () async {
    final api = _FakeApiClient(
      getBody: {
        'defaultProvider': 'paystack',
        'providers': [
          {'provider': 'paystack', 'enabled': true, 'healthy': true},
          {'provider': 'korapay', 'enabled': true, 'healthy': false},
        ],
      },
    );
    final repo = PaymentRepository(api);

    final snapshot = await repo.getProviderStatus();

    expect(api.lastGetPath, LifeNestApiEndpoints.paymentProviderStatus);
    expect(snapshot.defaultProvider, PaymentProviderChoice.paystack);
    expect(snapshot.providers.length, 2);
    expect(snapshot.providers.first.isUsable, isTrue);
    expect(snapshot.providers.last.isUsable, isFalse);
  });
}

class _FakeApiClient extends ApiClient {
  _FakeApiClient({this.getBody, this.postBody})
    : super(baseUri: Uri.parse('https://api.lifenest.test'));

  final Object? getBody;
  final Object? postBody;
  String? lastGetPath;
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
