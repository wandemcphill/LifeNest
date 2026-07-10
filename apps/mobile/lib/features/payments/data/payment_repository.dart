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

  /// Fetches a single transaction by its payment reference. The backend
  /// scopes access to the transaction's own creator (via metadata.userId,
  /// set automatically from the signed-in caller at intent-creation time) or
  /// a security/moderation operator -- anyone else gets a 403.
  Future<PaymentTransactionDetail> getTransaction(String reference) async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.paymentTransaction(reference),
    );
    return PaymentTransactionDetail.fromJson(ApiJson.map(response.body));
  }

  /// Public, unauthenticated snapshot of each payment provider's health --
  /// lets a user pick a provider that's actually up before checkout.
  Future<PaymentProviderStatusSnapshot> getProviderStatus() async {
    final response = await _apiClient.get(
      LifeNestApiEndpoints.paymentProviderStatus,
    );
    return PaymentProviderStatusSnapshot.fromJson(ApiJson.map(response.body));
  }
}

class PaymentTransactionDetail {
  const PaymentTransactionDetail({
    required this.id,
    required this.reference,
    required this.provider,
    required this.amount,
    required this.currency,
    required this.status,
    required this.purpose,
    required this.createdAt,
    required this.updatedAt,
  });

  final String id;
  final String reference;
  final PaymentProviderChoice provider;
  final double amount;
  final String currency;
  final String status;
  final String purpose;
  final String createdAt;
  final String updatedAt;

  factory PaymentTransactionDetail.fromJson(Map<String, Object?> json) {
    final envelope = ApiJson.optionalMap(json['data']) ?? json;
    return PaymentTransactionDetail(
      id: ApiJson.stringValue(envelope['id']),
      reference: ApiJson.stringValue(envelope['reference']),
      provider: PaymentProviderChoice.fromJson(envelope['provider']),
      amount: ApiJson.doubleValue(envelope['amount']),
      currency: ApiJson.stringValue(envelope['currency'], 'NGN'),
      status: ApiJson.stringValue(envelope['status'], 'pending'),
      purpose: ApiJson.stringValue(envelope['purpose']),
      createdAt: ApiJson.stringValue(envelope['createdAt']),
      updatedAt: ApiJson.stringValue(envelope['updatedAt']),
    );
  }
}

class PaymentProviderHealth {
  const PaymentProviderHealth({
    required this.provider,
    required this.enabled,
    required this.healthy,
  });

  final PaymentProviderChoice provider;
  final bool enabled;
  final bool healthy;

  factory PaymentProviderHealth.fromJson(Map<String, Object?> json) {
    return PaymentProviderHealth(
      provider: PaymentProviderChoice.fromJson(json['provider']),
      enabled: ApiJson.boolValue(json['enabled'], true),
      healthy: ApiJson.boolValue(json['healthy'], true),
    );
  }

  bool get isUsable => enabled && healthy;
}

class PaymentProviderStatusSnapshot {
  const PaymentProviderStatusSnapshot({
    required this.defaultProvider,
    required this.providers,
  });

  final PaymentProviderChoice defaultProvider;
  final List<PaymentProviderHealth> providers;

  factory PaymentProviderStatusSnapshot.fromJson(Map<String, Object?> json) {
    final envelope = ApiJson.optionalMap(json['data']) ?? json;
    return PaymentProviderStatusSnapshot(
      defaultProvider: PaymentProviderChoice.fromJson(
        envelope['defaultProvider'],
      ),
      providers: ApiJson.mapList(envelope['providers'])
          .map(PaymentProviderHealth.fromJson)
          .toList(growable: false),
    );
  }
}
