import '../../../core/network/api_client.dart';
import '../../../core/network/api_json.dart';
import '../../../core/network/lifenest_api_contracts.dart';

enum PaymentProviderChoice {
  paystack,
  korapay,
  unknown;

  static PaymentProviderChoice fromJson(Object? value) {
    switch (value?.toString().toLowerCase()) {
      case 'paystack':
        return PaymentProviderChoice.paystack;
      case 'korapay':
        return PaymentProviderChoice.korapay;
      default:
        return PaymentProviderChoice.unknown;
    }
  }
}

class PaymentIntentResult {
  const PaymentIntentResult({
    required this.reference,
    required this.status,
    required this.provider,
    required this.amount,
    required this.currency,
    this.authorizationUrl,
  });

  final String reference;
  final String status;
  final PaymentProviderChoice provider;
  final double amount;
  final String currency;
  final String? authorizationUrl;

  String? get checkoutUrl => authorizationUrl;

  factory PaymentIntentResult.fromJson(Map<String, Object?> json) {
    final envelope = ApiJson.optionalMap(json['data']) ?? json;
    final intent =
        ApiJson.optionalMap(envelope['paymentIntent']) ??
        ApiJson.optionalMap(envelope['intent']) ??
        envelope;
    final providerPayload = ApiJson.optionalMap(intent['providerPayload']);
    final authorizationUrl =
        ApiJson.optionalString(intent['authorizationUrl']) ??
        ApiJson.optionalString(intent['authorization_url']) ??
        ApiJson.optionalString(providerPayload?['authorizationUrl']) ??
        ApiJson.optionalString(providerPayload?['authorization_url']) ??
        ApiJson.optionalString(providerPayload?['checkoutUrl']) ??
        ApiJson.optionalString(providerPayload?['checkout_url']);

    return PaymentIntentResult(
      reference: ApiJson.stringValue(
        intent['reference'] ?? intent['paymentReference'],
      ),
      status: ApiJson.stringValue(intent['status'], 'pending'),
      provider: PaymentProviderChoice.fromJson(intent['provider']),
      amount: ApiJson.doubleValue(intent['amount']),
      currency: ApiJson.stringValue(intent['currency'], 'NGN'),
      authorizationUrl: authorizationUrl,
    );
  }
}

class PaymentRepository {
  const PaymentRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<PaymentIntentResult> createIntent(Map<String, Object?> input) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.paymentIntents,
      body: input,
    );
    return PaymentIntentResult.fromJson(ApiJson.map(response.body));
  }
}
