import '../network/api_client.dart';
import '../network/api_json.dart';
import '../network/lifenest_api_contracts.dart';

class PaymentProviderChoice {
  static const paystack = 'paystack';
  static const korapay = 'korapay';
  const PaymentProviderChoice._();
}

class PaymentPurpose {
  static const walletTopUp = 'wallet_topup';
  static const consultation = 'consultation_payment';
  const PaymentPurpose._();
}

class PaymentIntentRequest {
  const PaymentIntentRequest({
    required this.amount,
    required this.provider,
    required this.purpose,
    this.currency = 'NGN',
    this.accountId,
    this.email,
    this.idempotencyKey,
    this.metadata = const <String, Object?>{},
  });

  final double amount;
  final String provider;
  final String purpose;
  final String currency;
  final String? accountId;
  final String? email;
  final String? idempotencyKey;
  final Map<String, Object?> metadata;

  Map<String, Object?> toJson() {
    return {
      'amount': amount,
      'provider': provider,
      'purpose': purpose,
      'currency': currency,
      if (accountId != null) 'accountId': accountId,
      if (email != null) 'email': email,
      if (idempotencyKey != null) 'idempotencyKey': idempotencyKey,
      if (metadata.isNotEmpty) 'metadata': metadata,
    };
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
  final String provider;
  final double amount;
  final String currency;
  final String? authorizationUrl;

  factory PaymentIntentResult.fromJson(Map<String, Object?> json) {
    final source = _payload(json);
    final providerPayload =
        ApiJson.optionalMap(source['providerPayload']) ??
        ApiJson.optionalMap(source['providerResponse']) ??
        const <String, Object?>{};
    return PaymentIntentResult(
      reference:
          _string(source, const ['reference', 'paymentReference', 'id']) ?? '',
      status: _string(source, const ['status', 'state']) ?? 'pending',
      provider: _string(source, const ['provider', 'paymentProvider']) ?? '',
      amount: ApiJson.doubleValue(source['amount']),
      currency: ApiJson.stringValue(source['currency'], 'NGN'),
      authorizationUrl:
          _string(source, const ['authorizationUrl', 'authorization_url']) ??
          _string(providerPayload, const [
            'authorizationUrl',
            'authorization_url',
            'checkoutUrl',
            'paymentUrl',
          ]),
    );
  }
}

class PaymentTransactionStatus {
  const PaymentTransactionStatus({
    required this.reference,
    required this.status,
    required this.provider,
  });

  final String reference;
  final String status;
  final String provider;

  factory PaymentTransactionStatus.fromJson(Map<String, Object?> json) {
    final source = _payload(json);
    return PaymentTransactionStatus(
      reference:
          _string(source, const ['reference', 'paymentReference', 'id']) ?? '',
      status: _string(source, const ['status', 'state']) ?? 'pending',
      provider: _string(source, const ['provider', 'paymentProvider']) ?? '',
    );
  }
}

class PaymentRepository {
  const PaymentRepository(this._apiClient);

  final ApiClient _apiClient;

  Future<PaymentIntentResult> createIntent(PaymentIntentRequest request) async {
    final response = await _apiClient.post(
      LifeNestApiEndpoints.paymentIntents,
      body: request.toJson(),
      headers: request.idempotencyKey == null
          ? null
          : {'Idempotency-Key': request.idempotencyKey!},
    );
    return PaymentIntentResult.fromJson(ApiJson.map(response.body));
  }

  Future<PaymentTransactionStatus> getTransaction(String reference) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.paymentTransaction(reference),
    );
    return PaymentTransactionStatus.fromJson(ApiJson.map(response.body));
  }
}

Map<String, Object?> _payload(Map<String, Object?> json) {
  for (final key in const ['paymentIntent', 'transaction', 'payment', 'data']) {
    final value = ApiJson.optionalMap(json[key]);
    if (value != null && value.isNotEmpty) {
      return value;
    }
  }
  return json;
}

String? _string(Map<String, Object?> json, Iterable<String> keys) {
  for (final key in keys) {
    final value = ApiJson.optionalString(json[key]);
    if (value != null) {
      return value;
    }
  }
  return null;
}
